import { createHash } from 'node:crypto';
import { loadEnvConfig } from '@next/env';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import mysql from 'mysql2/promise';

// Load .env.local/.env before reading DB settings in this standalone tsx script.
loadEnvConfig(process.cwd());

const database = process.env.DB_DATABASE;
if (!database) throw new Error('DB_DATABASE is required');
if (!database.endsWith('_staging') && process.env.ALLOW_NON_STAGING_MIGRATIONS !== 'true') {
  throw new Error('SAFETY_STOP: migrations are restricted to *_staging databases. Set ALLOW_NON_STAGING_MIGRATIONS=true only after explicit production authorization.');
}

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database,
  connectionLimit: 1,
  charset: 'utf8mb4',
  timezone: 'Z',
  multipleStatements: false,
});

/**
 * Split migration SQL while honoring mysql-client DELIMITER directives.
 * This is required for CREATE TRIGGER bodies, which contain internal
 * semicolons and must be sent to MariaDB as one statement.
 */
export function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let delimiter = ';';
  let buffer = '';

  const emitDelimitedStatements = () => {
    const pieces = buffer.split(delimiter);
    buffer = pieces.pop() ?? '';
    for (const piece of pieces) {
      const statement = piece.trim();
      if (statement) statements.push(statement);
    }
  };

  for (const line of sql.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const directive = line.trim().match(/^DELIMITER\s+(\S+)\s*$/i);
    if (directive) {
      if (delimiter === ';') emitDelimitedStatements();
      if (buffer.trim()) {
        throw new Error('SQL_PARSE_ERROR: DELIMITER changed before the previous statement was terminated.');
      }
      delimiter = directive[1];
      continue;
    }

    buffer += line + '\n';
    if (delimiter === ';') {
      emitDelimitedStatements();
    } else {
      let delimiterIndex = buffer.indexOf(delimiter);
      while (delimiterIndex !== -1) {
        const statement = buffer.slice(0, delimiterIndex).trim();
        if (statement) statements.push(statement);
        buffer = buffer.slice(delimiterIndex + delimiter.length);
        delimiterIndex = buffer.indexOf(delimiter);
      }
    }
  }

  if (buffer.trim()) {
    throw new Error(`SQL_PARSE_ERROR: migration ended with an unterminated statement using delimiter "${delimiter}".`);
  }
  if (delimiter !== ';') {
    throw new Error(`SQL_PARSE_ERROR: migration did not restore the default delimiter (currently "${delimiter}").`);
  }
  return statements;
}

async function main() {
  const directory = join(process.cwd(), 'database', 'migrations');
  const files = (await readdir(directory)).filter((file) => /^\\d+_[a-z0-9_-]+\\.sql$/i.test(file)).sort();

  // Parse-only validation: does not open a DB connection or execute SQL.
  if (process.argv.includes('--dry-run')) {
    for (const file of files) {
      const source = await readFile(join(directory, file), 'utf8');
      const statements = splitStatements(source);
      console.log(`DRY_RUN ${file}: ${statements.length} SQL statements parsed`);
    }
    console.log('Dry run complete. No database connection was opened and no SQL was executed.');
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(190) NOT NULL PRIMARY KEY,
      checksum CHAR(64) NOT NULL,
      applied_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    for (const file of files) {
      const source = await readFile(join(directory, file), 'utf8');
      const checksum = createHash('sha256').update(source).digest('hex');
      const [rows] = await connection.execute<any[]>(
        'SELECT checksum FROM schema_migrations WHERE version = ? LIMIT 1',
        [file],
      );

      if (rows[0]) {
        if (rows[0].checksum !== checksum) {
          throw new Error(`CHECKSUM_MISMATCH: applied migration ${file} was edited; create a new forward migration instead.`);
        }
        console.log(`SKIP ${file}`);
        continue;
      }

      console.log(`APPLY ${file}`);
      for (const statement of splitStatements(source)) {
        try {
          await connection.query(statement);
        } catch (error) {
          console.error(`FAILED ${file}: ${statement.slice(0, 180)}`);
          throw error;
        }
      }
      await connection.execute(
        'INSERT INTO schema_migrations(version, checksum) VALUES (?, ?)',
        [file, checksum],
      );
      console.log(`APPLIED ${file}`);
    }
    console.log('MariaDB migrations completed.');
  } finally {
    connection.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('[migrate-mariadb]', error);
  process.exitCode = 1;
});
