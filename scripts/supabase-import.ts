/**
 * Supabase-import.ts
 * All PostgreSQL write helpers for the migration engine.
 * Adapted for Replit PostgreSQL (no Supabase client — uses pg Pool directly).
 */
import { Pool } from "pg";
import { v4 as uuidv4 } from "uuid";
import bcrypt from "bcryptjs";

let _pool: Pool | null = null;

export function getPool(): Pool {
  if (_pool) return _pool;
  _pool = new Pool({ connectionString: process.env.DATABASE_URL });
  return _pool;
}

export async function closePool(): Promise<void> {
  if (_pool) {
    await _pool.end();
    _pool = null;
  }
}

export async function dbQuery<T = Record<string, unknown>>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const pool = getPool();
  const res = await pool.query(text, params);
  return res.rows as T[];
}

export function newId(): string {
  return uuidv4();
}

export async function upsertBatch<T extends Record<string, unknown>>(
  table: string,
  rows: T[],
  conflictCol: string = "id",
  batchSize: number = 100
): Promise<{ inserted: number; errors: Array<{ row: T; error: string }> }> {
  if (rows.length === 0) return { inserted: 0, errors: [] };
  const pool = getPool();
  let inserted = 0;
  const errors: Array<{ row: T; error: string }> = [];

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    for (const row of batch) {
      const keys = Object.keys(row).filter((k) => row[k] !== undefined);
      if (keys.length === 0) continue;
      const cols = keys.map((k) => `"${k}"`).join(", ");
      const placeholders = keys.map((_, idx) => `$${idx + 1}`).join(", ");
      const values = keys.map((k) => row[k]);
      const sql = `
        INSERT INTO public."${table}" (${cols})
        VALUES (${placeholders})
        ON CONFLICT ("${conflictCol}") DO NOTHING
      `;
      try {
        await pool.query(sql, values);
        inserted++;
      } catch (err) {
        errors.push({ row, error: String(err) });
      }
    }
  }
  return { inserted, errors };
}

export async function upsertOne<T extends Record<string, unknown>>(
  table: string,
  row: T,
  conflictCol: string = "id"
): Promise<void> {
  const pool = getPool();
  const keys = Object.keys(row).filter((k) => row[k] !== undefined);
  if (keys.length === 0) return;
  const cols = keys.map((k) => `"${k}"`).join(", ");
  const placeholders = keys.map((_, idx) => `$${idx + 1}`).join(", ");
  const values = keys.map((k) => row[k]);
  const sql = `
    INSERT INTO public."${table}" (${cols})
    VALUES (${placeholders})
    ON CONFLICT ("${conflictCol}") DO NOTHING
  `;
  await pool.query(sql, values);
}

export async function profileExists(id: string): Promise<boolean> {
  const rows = await dbQuery<{ exists: boolean }>(
    `SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id = $1) AS exists`,
    [id]
  );
  return rows[0]?.exists ?? false;
}

export async function profileExistsByFirebaseUid(
  firebaseUid: string
): Promise<string | null> {
  const rows = await dbQuery<{ id: string }>(
    `SELECT id FROM public.profiles WHERE firebase_uid = $1 LIMIT 1`,
    [firebaseUid]
  );
  return rows[0]?.id ?? null;
}

export async function seedSuperAdmin(): Promise<void> {
  const email = "superadmin@eatalyft.com";
  const password = "Eataly@Admin1!";
  const pool = getPool();

  const existing = await dbQuery<{ id: string }>(
    `SELECT id FROM public.profiles WHERE email = $1 LIMIT 1`,
    [email]
  );

  let id: string;
  if (existing.length > 0) {
    id = existing[0].id;
    console.log(`✓ Superadmin already exists: id=${id}`);
  } else {
    id = newId();
    const passwordHash = await bcrypt.hash(password, 12);

    await pool.query(
      `INSERT INTO public.profiles
         (id, email, role, status, firebase_uid, must_change_password, created_at)
       VALUES ($1, $2, 'superadmin', 'active', NULL, TRUE, NOW())
       ON CONFLICT (id) DO NOTHING`,
      [id, email]
    );

    await pool.query(
      `INSERT INTO public.wallets (id, user_id, balance, points, currency, status)
       VALUES ($1, $2, 0, 0, 'XAF', 'active')
       ON CONFLICT DO NOTHING`,
      [newId(), id]
    );

    await pool.query(
      `INSERT INTO public.admin_profiles (id, permissions, is_super)
       VALUES ($1, $2, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [id, ["*"]]
    );

    await pool.query(
      `INSERT INTO public.user_index (email, uid, role, password_hash)
       VALUES ($1, $2, 'superadmin', $3)
       ON CONFLICT (email) DO NOTHING`,
      [email, id, passwordHash]
    ).catch(() => {});

    console.log("\n╔══════════════════════════════════════╗");
    console.log("║       SUPERADMIN CREATED              ║");
    console.log("╠══════════════════════════════════════╣");
    console.log(`║  email:    ${email}  ║`);
    console.log(`║  password: ${password}          ║`);
    console.log(`║  id:       ${id}  ║`);
    console.log("║  ⚠️  Change password on first login  ║");
    console.log("╚══════════════════════════════════════╝\n");
  }
}

export async function checkTablesExist(): Promise<{ missing: string[] }> {
  const required = [
    "profiles", "wallets", "wallet_transactions", "rides", "parcels",
    "bus_trips", "bus_bookings", "food_orders", "hotels", "hotel_rooms",
    "hotel_bookings", "service_jobs", "vendors", "menu_items", "agency_profiles",
    "sub_agent_profiles", "fleet", "fleet_assets", "chats", "chat_messages",
    "support_tickets", "promo_codes", "notifications", "jarvis_users",
    "elyft_threads", "whatsapp_messages", "creator_stats", "audit_logs",
    "app_settings",
  ];

  const rows = await dbQuery<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public'`
  );
  const existing = new Set(rows.map((r) => r.table_name));
  return { missing: required.filter((t) => !existing.has(t)) };
}
