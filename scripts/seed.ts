/**
 * seed.ts — Superadmin seed for Replit PostgreSQL.
 * Run: npx ts-node scripts/seed.ts
 */
import { config } from "dotenv";
config();

import { seedSuperAdmin, closePool } from "./supabase-import";

async function main() {
  console.log("EataLyft — Superadmin Seed");
  console.log("══════════════════════════\n");

  try {
    await seedSuperAdmin();
    console.log("✓ Seed complete.\n");
  } catch (err) {
    console.error("✗ Seed failed:", err);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

main();
