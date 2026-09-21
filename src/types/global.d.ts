declare module 'json2csv';

declare module '@hachther/mesomb' {
  export interface Transaction {
    [key: string]: unknown;
  }
  export interface TransactionResponse {
    success: boolean;
    message?: string | null;
    redirect?: string | null;
    reference?: string | null;
    status?: 'SUCCESS' | 'FAILED' | 'PENDING' | string;
    transaction?: Transaction | null;
    isOperationSuccess(): boolean;
    isTransactionSuccess(): boolean;
  }
  export class PaymentOperation {
    constructor(options: { applicationKey: string; accessKey: string; secretKey: string });
    makeCollect(options: Record<string, unknown>): Promise<TransactionResponse>;
    makeDeposit(options: Record<string, unknown>): Promise<TransactionResponse>;
    checkTransactions(references: string[]): Promise<Transaction[]>;
  }
  export class RandomGenerator {
    static nonce(): string;
  }
}
