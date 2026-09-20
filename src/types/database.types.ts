export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

// ── Flat row types (no self-references) ─────────────────────────────────────

interface ProfileRow {
  id: string
  email: string
  role: string
  display_name: string | null
  first_name: string | null
  last_name: string | null
  phone: string | null
  photo_url: string | null
  avatar_url: string | null
  avatar_object_key: string | null
  status: string
  created_by_admin: boolean | null
  firebase_uid: string | null
  public_id: string | null
  must_change_password: boolean
  last_seen_at: string | null
  created_at: string
  updated_at: string
}

interface WalletRow {
  id: string
  user_id: string
  balance: number
  points: number
  currency: string
  status: string
  updated_at: string
}

interface WalletTransactionRow {
  id: string
  wallet_id: string
  user_id: string
  amount: number
  type: 'credit' | 'debit'
  description: string | null
  reference: string | null
  service: string | null
  currency_code: string
  created_at: string
}

interface AppSettingRow {
  key: string
  value: Json
  description: string | null
  updated_by: string | null
  updated_at: string
}

interface AuditLogRow {
  id: string
  action: string
  actor_id: string | null
  target_id: string | null
  target_type: string | null
  details: Json | null
  created_at: string
}

interface NotificationRow {
  id: string
  user_id: string | null
  title: string
  body: string
  channel: string
  data: Json | null
  is_broadcast: boolean
  read: boolean
  created_at: string
}

// ── Multi-currency (Phase 1) ──────────────────────────────────────────────

interface CurrencyRow {
  code: string
  name: string
  symbol: string | null
  decimal_places: number
  is_active: boolean
  is_base: boolean
  is_selectable_by_users: boolean
  allowed_countries: string[] | null
  display_order: number
  icon: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}

interface ExchangeRateRow {
  id: string
  base_code: string
  quote_code: string
  rate: number
  source: string
  fetched_at: string
  is_manual_override: boolean
  override_by: string | null
  expires_at: string | null
  created_at: string
  updated_at: string
}

interface ExchangeRateHistoryRow {
  id: number
  base_code: string
  quote_code: string
  old_rate: number | null
  new_rate: number
  source: string
  reason: string | null
  changed_by: string
  created_at: string
}

interface FxMarginRow {
  id: string
  base_code: string | null
  quote_code: string | null
  spread_percent: number
  fixed_fee_minor: number
  min_quote_minor: number | null
  max_quote_minor: number | null
  is_active: boolean
  updated_by: string | null
  created_at: string
  updated_at: string
}

interface CountryCurrencyMapRow {
  country_code: string
  country_name: string
  default_currency: string
  is_supported: boolean
  created_at: string
  updated_at: string
}

interface UserCurrencyPreferenceRow {
  id: string
  user_id: string
  display_currency: string
  detected_country: string | null
  detected_at: string | null
  selected_manually: boolean
  created_at: string
  updated_at: string
}

interface WalletBalanceRow {
  id: string
  wallet_ref: string
  wallet_id: string | null
  user_id: string | null
  currency_code: string
  balance_minor: number
  total_credited_minor: number
  total_debited_minor: number
  is_frozen: boolean
  created_at: string
  updated_at: string
}

// ── Database schema ──────────────────────────────────────────────────────────

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow
        Insert: Omit<ProfileRow, 'created_at' | 'updated_at'>
        Update: Partial<Omit<ProfileRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      wallets: {
        Row: WalletRow
        Insert: Omit<WalletRow, 'updated_at'>
        Update: Partial<Omit<WalletRow, 'id' | 'updated_at'>>
        Relationships: []
      }
      wallet_transactions: {
        Row: WalletTransactionRow
        Insert: Omit<WalletTransactionRow, 'id' | 'created_at'>
        Update: Record<string, never>
        Relationships: []
      }
      app_settings: {
        Row: AppSettingRow
        Insert: Omit<AppSettingRow, 'updated_at'>
        Update: Partial<Omit<AppSettingRow, 'key' | 'updated_at'>>
        Relationships: []
      }
      audit_logs: {
        Row: AuditLogRow
        Insert: Omit<AuditLogRow, 'id' | 'created_at'>
        Update: Record<string, never>
        Relationships: []
      }
      notifications: {
        Row: NotificationRow
        Insert: Omit<NotificationRow, 'id' | 'created_at'>
        Update: Partial<Omit<NotificationRow, 'id' | 'created_at'>>
        Relationships: []
      }
      currencies: {
        Row: CurrencyRow
        Insert: Omit<CurrencyRow, 'created_at' | 'updated_at'>
        Update: Partial<Omit<CurrencyRow, 'code' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      exchange_rates: {
        Row: ExchangeRateRow
        Insert: Omit<ExchangeRateRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<ExchangeRateRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      exchange_rate_history: {
        Row: ExchangeRateHistoryRow
        Insert: Omit<ExchangeRateHistoryRow, 'id' | 'created_at'>
        Update: Partial<Omit<ExchangeRateHistoryRow, 'id' | 'created_at'>>
        Relationships: []
      }
      fx_margins: {
        Row: FxMarginRow
        Insert: Omit<FxMarginRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<FxMarginRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      country_currency_map: {
        Row: CountryCurrencyMapRow
        Insert: Omit<CountryCurrencyMapRow, 'created_at' | 'updated_at'>
        Update: Partial<Omit<CountryCurrencyMapRow, 'country_code' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      user_currency_preferences: {
        Row: UserCurrencyPreferenceRow
        Insert: Omit<UserCurrencyPreferenceRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<UserCurrencyPreferenceRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      wallet_balances: {
        Row: WalletBalanceRow
        Insert: Omit<WalletBalanceRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<WalletBalanceRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      update_wallet_balance: {
        Args: {
          p_user_id: string
          p_amount: number
          p_type: string
          p_description: string
          p_reference?: string
          p_service?: string
        }
        Returns: Json
      }
      credit_points: {
        Args: { p_user_id: string; p_points: number; p_reason?: string }
        Returns: Json
      }
      redeem_points: {
        Args: { p_user_id: string; p_points: number; p_xaf_per_point?: number }
        Returns: Json
      }
      is_admin: { Args: Record<string, never>; Returns: boolean }
      is_superadmin: { Args: Record<string, never>; Returns: boolean }
    }
    Enums: {
      user_role:
        | 'customer' | 'driver' | 'agent' | 'handyman' | 'nanny'
        | 'cleaner' | 'hotel' | 'vendor' | 'agency' | 'creator'
        | 'dispatch' | 'accountant' | 'admin' | 'superadmin'
      account_status: 'active' | 'pending' | 'suspended' | 'incomplete'
      tx_type: 'credit' | 'debit'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
