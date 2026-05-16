/**
 * storage-transfer.ts
 * Migrates files from Firebase Storage → Supabase Storage.
 *
 * Bucket mapping:
 *   profile-photos / avatars  → supabase bucket: avatars        (public)
 *   documents / ids / licenses → supabase bucket: documents     (private)
 *   property-photos            → supabase bucket: property-photos (public)
 *   bus-tickets                → supabase bucket: bus-tickets    (private)
 *   receipts                   → supabase bucket: receipts       (private)
 *   everything else            → supabase bucket: migrated-files (private)
 */
import { getStorage } from "./firebase-export";
import { getSupabase } from "./supabase-import";

export interface TransferResult {
  transferred: number;
  skipped: number;
  failed: number;
  errors: Array<{ path: string; error: string }>;
}

const BUCKET_MAP: Record<string, string> = {
  "profile-photos": "avatars",
  avatars:           "avatars",
  documents:         "documents",
  ids:               "documents",
  licenses:          "documents",
  "property-photos": "property-photos",
  "bus-tickets":     "bus-tickets",
  receipts:          "receipts",
};

const PUBLIC_BUCKETS = new Set(["avatars", "property-photos"]);

function mapBucket(firebasePath: string): string {
  const firstSegment = firebasePath.split("/")[0] ?? "";
  return BUCKET_MAP[firstSegment] ?? "migrated-files";
}

async function ensureBucket(bucketName: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.storage.createBucket(bucketName, {
    public: PUBLIC_BUCKETS.has(bucketName),
  });
  if (error && !error.message.includes("already exists")) {
    throw new Error(`createBucket(${bucketName}): ${error.message}`);
  }
}

async function supabaseFileExists(bucket: string, path: string): Promise<boolean> {
  const sb = getSupabase();
  const { data } = await sb.storage.from(bucket).list(
    path.includes("/") ? path.substring(0, path.lastIndexOf("/")) : "",
    { search: path.split("/").pop() }
  );
  return (data?.length ?? 0) > 0;
}

export async function transferAllFiles(
  dryRun: boolean = false,
  log: (msg: string) => void = console.log
): Promise<TransferResult> {
  const result: TransferResult = { transferred: 0, skipped: 0, failed: 0, errors: [] };

  const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!storageBucket) {
    log("⚠️  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET not set — skipping storage transfer");
    return result;
  }

  const storage = getStorage();
  const bucket = storage.bucket(storageBucket);
  log("Listing Firebase Storage files…");

  // Pre-create all Supabase buckets
  if (!dryRun) {
    for (const b of ["avatars", "documents", "property-photos", "bus-tickets", "receipts", "migrated-files"]) {
      try { await ensureBucket(b); } catch (e) { log(`  ⚠ Bucket setup: ${e}`); }
    }
  }

  let pageToken: string | undefined;
  do {
    const [files, nextQuery] = await bucket.getFiles({ maxResults: 500, pageToken });
    pageToken = (nextQuery as { pageToken?: string })?.pageToken;

    for (const file of files) {
      const firebasePath = file.name;
      const targetBucket = mapBucket(firebasePath);
      const targetPath   = `migrated/${firebasePath}`;

      if (dryRun) {
        log(`  [DRY] ${firebasePath} → supabase://${targetBucket}/${targetPath}`);
        result.transferred++;
        continue;
      }

      try {
        const exists = await supabaseFileExists(targetBucket, targetPath);
        if (exists) { result.skipped++; continue; }

        const [buffer] = await file.download();
        const [metadata] = await file.getMetadata();
        const contentType = (metadata.contentType as string | undefined) ?? "application/octet-stream";

        const { error } = await getSupabase()
          .storage.from(targetBucket)
          .upload(targetPath, buffer, { contentType, upsert: false });

        if (error) throw new Error(error.message);

        result.transferred++;
        if (result.transferred % 25 === 0) log(`  Transferred ${result.transferred} files…`);
      } catch (err) {
        result.failed++;
        result.errors.push({ path: firebasePath, error: String(err) });
        log(`  ✗ Failed: ${firebasePath} — ${err}`);
      }
    }
  } while (pageToken);

  return result;
}
