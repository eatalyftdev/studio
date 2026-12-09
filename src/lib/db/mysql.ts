import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';

let pool: Pool | undefined;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`[MariaDB] Missing required environment variable: ${name}`);
  return value;
}

export function getMysqlPool(): Pool {
  if (pool) return pool;
  pool = mysql.createPool({
    host: required('DB_HOST'),
    port: Number(process.env.DB_PORT || 3306),
    user: required('DB_USERNAME'),
    password: required('DB_PASSWORD'),
    database: required('DB_DATABASE'),
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL_LIMIT || 8),
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    charset: 'utf8mb4',
    timezone: 'Z',
    supportBigNumbers: true,
    bigNumberStrings: true,
    decimalNumbers: false,
    namedPlaceholders: false,
  });
  return pool;
}

export async function dbQuery<T extends RowDataPacket[] = RowDataPacket[]>(
  sql: string,
  values: unknown[] = [],
): Promise<T> {
  const [rows] = await getMysqlPool().execute<T>(sql, values);
  return rows;
}

export async function dbExecute(sql: string, values: unknown[] = []): Promise<ResultSetHeader> {
  const [result] = await getMysqlPool().execute<ResultSetHeader>(sql, values);
  return result;
}

export async function withMysqlTransaction<T>(
  work: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  const connection = await getMysqlPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function closeMysqlPool(): Promise<void> {
  if (!pool) return;
  const current = pool;
  pool = undefined;
  await current.end();
}
