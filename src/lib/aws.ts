import { S3Client } from "@aws-sdk/client-s3";

/**
 * @fileOverview Hardened AWS S3 client initialization.
 * Utilizes server-side environment variables for privileged bucket access.
 * Optimized for af-south-1 (Cape Town) region.
 */

if (!process.env.AWS_REGION || !process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
    console.warn("[AWS SDK] S3 Credentials missing. Cloud storage nodes may fail.");
}

export const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'af-south-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

// Aligned with the user's specific environment variable naming
export const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME || '';
