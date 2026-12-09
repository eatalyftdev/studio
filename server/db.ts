/** Server database compatibility facade — MariaDB only. */
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery, dbExecute, getMysqlPool } from '@/lib/db/mysql';

export { getMysqlPool };

export async function query<T extends RowDataPacket[] = RowDataPacket[]>(
  sql: string,
  params: unknown[] = [],
): Promise<T> {
  if (/\$\d+/.test(sql)) {
    throw new Error('POSTGRES_PLACEHOLDERS_NOT_SUPPORTED: use MariaDB ? placeholders.');
  }
  return dbQuery<T>(sql,params);
}

export const pool = {
  query: async (sql:string,params:unknown[] = []) => {
    const rows=await dbQuery(sql,params);
    return {rows,rowCount:rows.length};
  },
  execute: dbExecute,
};
