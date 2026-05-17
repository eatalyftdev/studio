/**
 * supabase-import.ts
 * All Supabase write helpers for the migration engine.
 * Uses @supabase/supabase-js service role client (bypasses RLS).
 */
import { createClient, SupabaseClient } from "@supabase/supabase-js";

let _client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (_client) return _client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  _client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return _client;
}

export async function upsertBatch<T extends Record<string, unknown>>(
  table: string,
  rows: T[],
  onConflict: string = "id",
  batchSize: number = 100
): Promise<{ inserted: number; errors: Array<{ row: T; error: string }> }> {
  if (rows.length === 0) return { inserted: 0, errors: [] };
  const sb = getSupabase();
  let inserted = 0;
  const errors: Array<{ row: T; error: string }> = [];

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await sb.from(table).upsert(batch as any[], { onConflict, ignoreDuplicates: true });
    if (error) {
      for (const row of batch) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error: rowErr } = await sb.from(table).upsert([row] as any[], { onConflict, ignoreDuplicates: true });
        if (rowErr) errors.push({ row, error: rowErr.message });
        else inserted++;
      }
    } else {
      inserted += batch.length;
    }
  }
  return { inserted, errors };
}

export async function upsertOne<T extends Record<string, unknown>>(
  table: string,
  row: T,
  onConflict: string = "id"
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await getSupabase().from(table).upsert([row] as any[], { onConflict, ignoreDuplicates: true });
  if (error) throw new Error(`upsertOne(${table}): ${error.message}`);
}

export async function createAuthUser(opts: {
  email: string;
  password?: string;
  firebaseUid: string;
  role: string;
  displayName?: string | null;
  phone?: string | null;
  emailConfirm?: boolean;
}): Promise<string> {
  const sb = getSupabase();
  const { data, error } = await sb.auth.admin.createUser({
    email: opts.email,
    password: opts.password ?? generateTempPassword(),
    email_confirm: opts.emailConfirm ?? true,
    user_metadata: {
      firebase_uid: opts.firebaseUid,
      role: opts.role,
      display_name: opts.displayName ?? "",
    },
    phone: opts.phone ?? undefined,
  });
  if (error) throw new Error(`createAuthUser(${opts.email}): ${error.message}`);
  return data.user.id;
}

export async function authUserExistsByEmail(email: string): Promise<string | null> {
  const sb = getSupabase();
  const { data } = await sb.auth.admin.listUsers({ perPage: 1 });
  const user = data?.users?.find((u) => u.email === email);
  return user?.id ?? null;
}

export async function profileExistsByFirebaseUid(firebaseUid: string): Promise<string | null> {
  const { data } = await getSupabase()
    .from("profiles")
    .select("id")
    .eq("firebase_uid", firebaseUid)
    .maybeSingle();
  return data?.id ?? null;
}

export async function checkTablesExist(): Promise<{ missing: string[] }> {
  const required = [
    "profiles", "wallets", "wallet_transactions", "rides", "parcels",
    "bus_trips", "bus_bookings", "food_orders", "hotels", "hotel_rooms",
    "hotel_bookings", "service_jobs", "vendors", "menu_items",
    "agency_profiles", "fleet", "chats", "chat_messages",
    "support_tickets", "promo_codes", "notifications", "jarvis_users",
    "elyft_threads", "whatsapp_messages", "creator_stats",
    "audit_logs", "app_settings",
  ];
  const missing: string[] = [];
  for (const t of required) {
    const { error } = await getSupabase().from(t).select("*").limit(0);
    if (error?.code === "42P01") missing.push(t);
  }
  return { missing };
}

export async function seedSuperAdmin(): Promise<void> {
  const sb = getSupabase();
  const email = "superadmin@eatalyft.com";
  const password = "Eataly@Admin1!";

  // Check if already exists in Auth
  const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const existing = list?.users?.find((u) => u.email === email);

  let id: string;
  if (existing) {
    id = existing.id;
    console.log(`✓ Superadmin already exists in Supabase Auth: id=${id}`);
  } else {
    const { data, error } = await sb.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        role: "superadmin",
        created_by_admin: true,
      },
    });
    if (error) throw new Error(`createUser: ${error.message}`);
    id = data.user.id;
  }

  // Ensure profile has superadmin role (trigger may have set it to 'customer')
  await sb.from("profiles").upsert(
    [{ id, email, role: "superadmin", status: "active", must_change_password: true }],
    { onConflict: "id" }
  );

  // Admin profile with wildcard permissions
  await sb.from("admin_profiles").upsert(
    [{ id, permissions: ["*"], is_super: true }],
    { onConflict: "id", ignoreDuplicates: true }
  );

  // Wallet (trigger may have already created it)
  await sb.from("wallets").upsert(
    [{ user_id: id, balance: 0, points: 0, currency: "XAF", status: "active" }],
    { onConflict: "user_id", ignoreDuplicates: true }
  );

  console.log("\n╔══════════════════════════════════════════════╗");
  console.log("║       SUPERADMIN SEEDED IN SUPABASE           ║");
  console.log("╠══════════════════════════════════════════════╣");
  console.log(`║  email:    ${email}  ║`);
  console.log(`║  password: ${password}              ║`);
  console.log(`║  id:       ${id}  ║`);
  console.log("║  ⚠️  Change password on first login          ║");
  console.log("╚══════════════════════════════════════════════╝\n");
}

export async function generateRecoveryLink(email: string): Promise<string | null> {
  const sb = getSupabase();
  const { data, error } = await sb.auth.admin.generateLink({
    type: "recovery",
    email,
  });
  if (error) return null;
  return (data as unknown as { properties?: { action_link?: string } })?.properties?.action_link ?? null;
}

function generateTempPassword(): string {
  return "Temp@" + Math.random().toString(36).slice(2, 10) + "1!";
}
