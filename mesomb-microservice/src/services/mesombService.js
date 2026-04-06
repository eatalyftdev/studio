import { PaymentOperation, RandomGenerator } from '@hachther/mesomb';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Step 8: VERIFY MESOMB SDK USAGE
 * Ensure environment variables match production expectations.
 */
const CONFIG = {
  applicationKey: process.env.MESOMB_APPLICATION_KEY,
  accessKey: process.env.MESOMB_ACCESS_KEY,
  secretKey: process.env.MESOMB_SECRET_KEY,
};

if (!CONFIG.applicationKey || !CONFIG.accessKey || !CONFIG.secretKey) {
  console.error("❌ MeSomb Credentials Missing. Payment operations will fail.");
}

/**
 * Initiates a collection (customer charge) via MeSomb.
 * Synchronous by default.
 */
export async function collect(input) {
  const { phone, amount, service, type, userId, mode = 'synchronous' } = input;

  try {
    const payment = new PaymentOperation({
      applicationKey: CONFIG.applicationKey,
      accessKey: CONFIG.accessKey,
      secretKey: CONFIG.secretKey,
    });

    // Generate unique nonce using SDK provided utility
    const nonce = RandomGenerator.nonce();

    const response = await payment.makeCollect({
      amount,
      service,
      phoneNumber: phone,
      nonce,
      country: 'CM',
      currency: 'XAF',
      source: `EataLyft:${type}`,
    });

    return {
      success: response.isOperationSuccess(),
      transactionId: response.getTransactionId(),
      reference: response.getReference(),
      status: response.getStatus(),
      message: response.getMessage(),
      raw: response.getData()
    };

  } catch (error) {
    console.error("MeSombsdk: Collection failed:", error.message);
    throw error;
  }
}

/**
 * Payout/Deposit to a handset.
 */
export async function deposit(input) {
  const { phone, amount, service } = input;

  try {
    const payment = new PaymentOperation({
      applicationKey: CONFIG.applicationKey,
      accessKey: CONFIG.accessKey,
      secretKey: CONFIG.secretKey,
    });

    const nonce = RandomGenerator.nonce();

    const response = await payment.makeDeposit({
      amount,
      service,
      phoneNumber: phone,
      nonce,
      country: 'CM',
      currency: 'XAF',
    });

    return {
      success: response.isOperationSuccess(),
      transactionId: response.getTransactionId(),
      reference: response.getReference(),
      status: response.getStatus(),
      message: response.getMessage(),
      raw: response.getData()
    };
  } catch (error) {
    console.error("MeSombsdk: Deposit failed:", error.message);
    throw error;
  }
}
