'use client';

/**
 * Defines the context for a database operation that failed due to permissions.
 */
export type SecurityRuleContext = {
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete' | 'write';
  requestResourceData?: any;
};

interface AuthObject {
  uid: string;
  token: {
    name: string | null;
    email: string | null;
    email_verified: boolean;
    phone_number: string | null;
    sub: string;
  };
}

interface SecurityRuleRequest {
  auth: AuthObject | null;
  method: string;
  path: string;
  resource?: { data: any };
}

function buildRequestObject(context: SecurityRuleContext): SecurityRuleRequest {
  return {
    auth: null,
    method: context.operation,
    path: `/databases/(default)/documents/${context.path}`,
    resource: context.requestResourceData ? { data: context.requestResourceData } : undefined,
  };
}

function buildErrorMessage(requestObject: SecurityRuleRequest): string {
  return `Missing or insufficient permissions: The following request was denied:\n${JSON.stringify(requestObject, null, 2)}`;
}

export class FirestorePermissionError extends Error {
  public readonly request: SecurityRuleRequest;

  constructor(context: SecurityRuleContext) {
    const requestObject = buildRequestObject(context);
    super(buildErrorMessage(requestObject));
    this.name = 'PermissionError';
    this.request = requestObject;
  }
}
