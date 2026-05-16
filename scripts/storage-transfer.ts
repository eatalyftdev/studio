/**
 * storage-transfer.ts
 * Migrates files from Firebase Storage → AWS S3.
 * Bucket mapping mirrors Supabase Storage layout from the spec.
 */
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getStorage } from "./firebase-export";

export interface TransferResult {
  transferred: number;
  skipped: number;
  failed: number;
  errors: Array<{ path: string; error: string }>;
}

const BUCKET_MAP: Record<string, string> = {
  "profile-photos": "avatars",
  avatars: "avatars",
  "documents": "documents",
  "ids": "documents",
  "licenses": "documents",
  "property-photos": "property-photos",
  "bus-tickets": "bus-tickets",
  "receipts": "receipts",
};

function mapBucket(firebasePath: string): string {
  const firstSegment = firebasePath.split("/")[0] ?? "";
  return BUCKET_MAP[firstSegment] ?? "migrated-files";
}

function getS3Client(): S3Client {
  return new S3Client({
    region: process.env.AWS_REGION ?? "us-east-1",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
  });
}

async function s3ObjectExists(
  s3: S3Client,
  bucket: string,
  key: string
): Promise<boolean> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

export async function transferAllFiles(
  dryRun: boolean = false,
  log: (msg: string) => void = console.log
): Promise<TransferResult> {
  const result: TransferResult = {
    transferred: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };

  const awsBucket = process.env.AWS_S3_BUCKET;
  if (!awsBucket) {
    log("⚠️  AWS_S3_BUCKET not set — skipping storage transfer");
    return result;
  }

  const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!storageBucket) {
    log("⚠️  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET not set — skipping");
    return result;
  }

  const storage = getStorage();
  const bucket = storage.bucket(storageBucket);
  const s3 = getS3Client();

  log("Listing Firebase Storage files…");

  let pageToken: string | undefined;
  do {
    const [files, nextQuery] = await bucket.getFiles({
      maxResults: 1000,
      pageToken,
    });
    pageToken = nextQuery?.pageToken;

    for (const file of files) {
      const firebasePath = file.name;
      const s3Key = `migrated/${firebasePath}`;
      const s3BucketTarget = mapBucket(firebasePath);

      if (dryRun) {
        log(`  [DRY] ${firebasePath} → s3://${awsBucket}/${s3Key} (bucket hint: ${s3BucketTarget})`);
        result.transferred++;
        continue;
      }

      try {
        const exists = await s3ObjectExists(s3, awsBucket, s3Key);
        if (exists) {
          result.skipped++;
          continue;
        }

        const [buffer] = await file.download();
        const [metadata] = await file.getMetadata();
        const contentType = metadata.contentType ?? "application/octet-stream";

        await s3.send(
          new PutObjectCommand({
            Bucket: awsBucket,
            Key: s3Key,
            Body: buffer,
            ContentType: contentType,
            Metadata: {
              firebase_path: firebasePath,
              original_bucket: storageBucket,
            },
          })
        );

        result.transferred++;
        if (result.transferred % 50 === 0) {
          log(`  Transferred ${result.transferred} files…`);
        }
      } catch (err) {
        result.failed++;
        result.errors.push({ path: firebasePath, error: String(err) });
        log(`  ✗ Failed: ${firebasePath} — ${err}`);
      }
    }
  } while (pageToken);

  return result;
}
