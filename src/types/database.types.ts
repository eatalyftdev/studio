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
