declare module 'mysql2/promise' {
  export interface ResultSetHeader {
    affectedRows: number;
    insertId: number;
    warningStatus: number;
  }
  export type RowDataPacket = Record<string, any>;
  export interface PoolConnection {
    execute<T = any>(sql: string, values?: any[]): Promise<[T, any]>;
    query<T = any>(sql: string, values?: any[]): Promise<[T, any]>;
    beginTransaction(): Promise<void>;
    commit(): Promise<void>;
    rollback(): Promise<void>;
    release(): void;
  }
  export interface Pool {
    execute<T = any>(sql: string, values?: any[]): Promise<[T, any]>;
    query<T = any>(sql: string, values?: any[]): Promise<[T, any]>;
    getConnection(): Promise<PoolConnection>;
    end(): Promise<void>;
  }
  export function createPool(config: any): Pool;
}

declare module '@supabase/supabase-js' {
  export type SupabaseClient<Database = any, SchemaName = any, Schema = any> = any;
  export function createClient<Database = any>(url?: string, key?: string, options?: any): SupabaseClient<Database>;
}