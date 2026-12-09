import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import mysql from 'mysql2/promise';

const database=process.env.DB_DATABASE;
if(!database)throw new Error('DB_DATABASE is required');
if(!database.endsWith('_staging') && process.env.ALLOW_NON_STAGING_MIGRATIONS!=='true') {
  throw new Error('SAFETY_STOP: migrations are restricted to *_staging databases. Set ALLOW_NON_STAGING_MIGRATIONS=true only after explicit production authorization.');
}
const pool=mysql.createPool({
  host:process.env.DB_HOST || '127.0.0.1',
  port:Number(process.env.DB_PORT || 3306),
  user:process.env.DB_USERNAME,
  password:process.env.DB_PASSWORD,
  database,
  connectionLimit:1,
  charset:'utf8mb4',
  timezone:'Z',
  multipleStatements:false,
});
function splitStatements(sql:string):string[] {
  return sql.replace(/^\uFEFF/,'').split(';').map(s=>s.trim()).filter(Boolean);
}
async function main(){
  const connection=await pool.getConnection();
  try{
    await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(190) NOT NULL PRIMARY KEY,
      checksum CHAR(64) NOT NULL,
      applied_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    const directory=join(process.cwd(),'database','migrations');
    const files=(await readdir(directory)).filter(f=>/^\d+_[a-z0-9_-]+\.sql$/i.test(f)).sort();
    for(const file of files){
      const source=await readFile(join(directory,file),'utf8');
      const checksum=createHash('sha256').update(source).digest('hex');
      const [rows]=await connection.execute<any[]>('SELECT checksum FROM schema_migrations WHERE version=? LIMIT 1',[file]);
      if(rows[0]){
        if(rows[0].checksum!==checksum)throw new Error(`CHECKSUM_MISMATCH: applied migration ${file} was edited; create a new forward migration instead.`);
        console.log(`SKIP ${file}`);
        continue;
      }
      console.log(`APPLY ${file}`);
      for(const statement of splitStatements(source)){
        try{await connection.query(statement);}
        catch(error){
          console.error(`FAILED ${file}: ${statement.slice(0,180)}`);
          throw error;
        }
      }
      await connection.execute('INSERT INTO schema_migrations(version,checksum) VALUES (?,?)',[file,checksum]);
      console.log(`APPLIED ${file}`);
    }
    console.log('MariaDB migrations completed.');
  }finally{
    connection.release();
    await pool.end();
  }
}
main().catch(error=>{console.error('[migrate-mariadb]',error);process.exitCode=1;});
