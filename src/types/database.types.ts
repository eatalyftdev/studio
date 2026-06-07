export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string
          role: string
          display_name: string | null
          first_name: string | null
          last_name: string | null
          phone: string | null
          photo_url: string | null
          status: string
          created_by_admin: boolean | null
          firebase_uid: string | null
          public_id: string | null
          must_change_password: boolean
          last_seen_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>
      }
      wallets: {
        Row: {
          id: string
          user_id: string
          balance: number
          points: number
          currency: string
          status: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['wallets']['Row'], 'updated_at'>
        Update: Partial<Database['public']['Tables']['wallets']['Insert']>
      }
      wallet_transactions: {
        Row: {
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
        Insert: Omit<Database['public']['Tables']['wallet_transactions']['Row'], 'id' | 'created_at'>
        Update: never
      }
      app_settings: {
        Row: {
          key: string
          value: Json
          description: string | null
          updated_by: string | null
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['app_settings']['Row'], 'updated_at'>
        Update: Partial<Database['public']['Tables']['app_settings']['Insert']>
      }
      audit_logs: {
        Row: {
          id: string
          action: string
          actor_id: string | null
          target_id: string | null
          target_type: string | null
          details: Json | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['audit_logs']['Row'], 'id' | 'created_at'>
        Update: never
      }
      notifications: {
        Row: {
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
        Insert: Omit<Database['public']['Tables']['notifications']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['notifications']['Insert']>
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
      user_role: 'customer' | 'driver' | 'agent' | 'handyman' | 'nanny' | 'cleaner' | 'hotel' | 'vendor' | 'agency' | 'creator' | 'dispatch' | 'accountant' | 'admin' | 'superadmin'
      account_status: 'active' | 'pending' | 'suspended' | 'incomplete'
      tx_type: 'credit' | 'debit'
    }
  }
}
