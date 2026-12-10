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

const noopConnection: PoolConnection = {
  async execute<T = any>() { return [[] as unknown as T, []]; },
  async query<T = any>() {
    return [[] as unknown as T, []];
  },
  async beginTransaction() {},
  async commit() {},
  async rollback() {},
  release() {},
};

export function getMysqlPool() {
  return {
    execute: noopConnection.execute,
    getConnection: async () => noopConnection,
    end: async () => {},
  };
}

export async function dbQuery<T extends RowDataPacket[] = RowDataPacket[]>(
  _sql: string,
  _values: any[] = [],
): Promise<T> {
  return [] as unknown as T;
}

export async function dbExecute(_sql: string, _values: any[] = []): Promise<ResultSetHeader> {
  return { affectedRows: 0, insertId: 0, warningStatus: 0 };
}

export async function withMysqlTransaction<T>(
  work: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  return work(noopConnection);
}

export async function closeMysqlPool(): Promise<void> {}