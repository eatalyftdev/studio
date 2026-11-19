export type EmailEvent =
  // PayCore Payments
  | 'PAYMENT_CREATED'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_SUCCESSFUL'
  | 'PAYMENT_FAILED'
  // Deposits
  | 'DEPOSIT_SUCCESSFUL'
  | 'DEPOSIT_FAILED'
  // Withdrawals / Payouts
  | 'PAYOUT_CREATED'
  | 'PAYOUT_PENDING'
  | 'PAYOUT_SUCCESSFUL'
  | 'PAYOUT_FAILED'
  // Refunds
  | 'REFUND_CREATED'
  | 'REFUND_SUCCESSFUL'
  | 'REFUND_FAILED'
  // KYC
  | 'KYC_STARTED'
  | 'KYC_IN_REVIEW'
  | 'KYC_VERIFIED'
  | 'KYC_REJECTED'
  | 'KYC_FAILED'
  | 'KYC_EXPIRED'
  // Boxo Super-App
  | 'BOXO_ORDER_CREATED'
  | 'BOXO_PAYMENT_SUCCESSFUL'
  | 'BOXO_PAYMENT_FAILED'
  | 'BOXO_FULFILLMENT_SUCCESSFUL'
  | 'BOXO_FULFILLMENT_FAILED'
  // Boxo admin alerts (dead-letter / refund failures)
  | 'BOXO_ADMIN_ALERT';

  export interface BoxoAdminEmailVariables extends BaseTemplateVariables {
  code: string;
  orderPaymentId?: string;
  paymentStatus?: string;
  message: string;
  details?: string;
}

export interface BaseTemplateVariables {
  recipientName?: string;
  supportEmail?: string;
  supportUrl?: string;
}

export interface PaymentEmailVariables extends BaseTemplateVariables {
  amount: number | string;
  currency?: string;
  reference: string;
  fee?: number | string;
  totalPaid?: number | string;
  date?: string;
  service?: string;
  paymentMethod?: string;
  failureReason?: string;
  updatedBalance?: number | string;
}

export interface DepositEmailVariables extends BaseTemplateVariables {
  amount: number | string;
  currency?: string;
  fee?: number | string;
  totalPaid?: number | string;
  reference: string;
  date?: string;
  paymentMethod?: string;
  updatedBalance?: number | string;
  failureReason?: string;
}

export interface PayoutEmailVariables extends BaseTemplateVariables {
  amount: number | string;
  currency?: string;
  fee?: number | string;
  destination: string; // Must be masked, e.g. ****1234
  reference: string;
  date?: string;
  status?: string;
  failureReason?: string;
}

export interface RefundEmailVariables extends BaseTemplateVariables {
  amount: number | string;
  currency?: string;
  reference: string;
  originalReference?: string;
  reason?: string;
  date?: string;
}

export interface KycEmailVariables extends BaseTemplateVariables {
  tier?: number;
  reason?: string;
  verificationUrl?: string;
  submittedAt?: string;
}

export interface BoxoEmailVariables extends BaseTemplateVariables {
  orderId: string;
  miniAppName?: string;
  serviceType?: string;
  amount: number | string;
  currency?: string;
  reference: string;
  itemsCount?: number;
  fulfillmentDetails?: string;
  failureReason?: string;
  date?: string;
}

export type EventVariablesMap = {
  PAYMENT_CREATED: PaymentEmailVariables;
  PAYMENT_PENDING: PaymentEmailVariables;
  PAYMENT_SUCCESSFUL: PaymentEmailVariables;
  PAYMENT_FAILED: PaymentEmailVariables;
  DEPOSIT_SUCCESSFUL: DepositEmailVariables;
  DEPOSIT_FAILED: DepositEmailVariables;
  PAYOUT_CREATED: PayoutEmailVariables;
  PAYOUT_PENDING: PayoutEmailVariables;
  PAYOUT_SUCCESSFUL: PayoutEmailVariables;
  PAYOUT_FAILED: PayoutEmailVariables;
  REFUND_CREATED: RefundEmailVariables;
  REFUND_SUCCESSFUL: RefundEmailVariables;
  REFUND_FAILED: RefundEmailVariables;
  KYC_STARTED: KycEmailVariables;
  KYC_IN_REVIEW: KycEmailVariables;
  KYC_VERIFIED: KycEmailVariables;
  KYC_REJECTED: KycEmailVariables;
  KYC_FAILED: KycEmailVariables;
  KYC_EXPIRED: KycEmailVariables;
  BOXO_ORDER_CREATED: BoxoEmailVariables;
  BOXO_PAYMENT_SUCCESSFUL: BoxoEmailVariables;
  BOXO_PAYMENT_FAILED: BoxoEmailVariables;
  BOXO_FULFILLMENT_SUCCESSFUL: BoxoEmailVariables;
  BOXO_FULFILLMENT_FAILED: BoxoEmailVariables;
  BOXO_ADMIN_ALERT: BoxoAdminEmailVariables;
};

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}
