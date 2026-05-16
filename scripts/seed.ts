/**
 * seed.ts — Superadmin seed for Supabase Auth.
 * Run: npx ts-node --project scripts/tsconfig.json scripts/seed.ts
 */
import { config } from "dotenv";
config();

import { seedSuperAdmin } from "./supabase-import";

async function main() {
  console.log("EataLyft — Supabase Superadmin Seed");
  console.log("══════════════════════════════════\n");
  try {
    await seedSuperAdmin();
    console.log("✓ Seed complete.\n");
  } catch (err) {
    console.error("✗ Seed failed:", err);
    process.exitCode = 1;
  }
}

main();
