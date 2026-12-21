/**
 * PanelShell — ONE nav config per panel (Phase 2).
 *
 * Every ops panel is described here. PanelShell renders sidebar + topbar + tabs
 * from the config; permission filtering is UX only, never the security boundary.
 */
import type { LucideIcon } from 'lucide-react';
import {
  Activity, Baby, BadgePercent, BarChart3, BedDouble, Bell, BookOpen,
  Briefcase, Building, Building2, Bus, Calculator, Calendar, CalendarCheck,
  ChefHat, ClipboardList, Coins, CreditCard, Database, FileQuestion, FileText,
  Flag, Gift, Globe, Handshake, Hash, HeartPulse, Home, Inbox, KeyRound,
  Languages, LayoutDashboard, LayoutGrid, LifeBuoy, ListOrdered, Lock, MapPin,
  Megaphone, MessageSquare, Navigation, Plane, Plug2, Plus, Power, Quote,
  Radio, ReceiptText, ScanLine, Volume2, Send, Settings, ShieldAlert,
  ShieldCheck, ShieldX, ShoppingCart, Smartphone, Sparkles, Star, Ticket,
  Timer, Truck, UserCog, Users, UserCheck, UserPlus, Wallet, Wrench, Zap,
} from 'lucide-react';

export interface PanelNavItem {
  href: string;
  label: string;
  labelKey?: string;
  icon: LucideIcon;
  permission?: string;
  badge?: string;
  countKey?: string;
  children?: PanelNavItem[];
}
export interface PanelNavGroup { label: string; labelKey?: string; items: PanelNavItem[]; }
export interface PanelConfig {
  id: string; title: string; titleKey?: string; accent: string; homeHref: string;
  groups: PanelNavGroup[]; bottomTabs?: string[];
}
export type CanAccess = (permission?: string) => boolean;
export const allowAll: CanAccess = () => true;

/* ── ADMIN — agency network, physical stations and fleet are distinct ── */
export const adminPanel: PanelConfig = {
  id: 'admin', title: 'EATALYFT', accent: 'Ops Terminal', homeHref: '/admin/dashboard',
  groups: [
    { label: 'Wallets & Treasury', labelKey: 'pg_wallets_treasury', items: [
      { href: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/admin/management/transactions', label: 'Transactions', icon: ReceiptText, permission: 'transactions' },
      { href: '/admin/fintech/wallets', label: 'Wallets', icon: Wallet, permission: 'transactions' },
      { href: '/admin/fintech/transfers', label: 'Transfers', icon: Send, permission: 'transactions' },
      { href: '/admin/management/payouts', label: 'Withdrawals / Payouts', labelKey: 'pg_payouts', icon: CreditCard, permission: 'payouts' },
      { href: '/admin/fintech/refunds', label: 'Refunds & Disputes', labelKey: 'pg_refunds', icon: Flag, permission: 'transactions' },
      { href: '/admin/fintech/reconciliation', label: 'Reconciliation', labelKey: 'pg_recon', icon: Calculator, permission: 'transactions' },
      { href: '/admin/management/commissions', label: 'Commission Engine', icon: Briefcase, permission: 'commissions' },
      { href: '/admin/fintech/fees', label: 'Fees & Limits', labelKey: 'pg_fees', icon: ListOrdered, permission: 'fx_margins:manage' },
    ] },
    { label: 'Boxo Mini-Apps & Reconciliation', labelKey: 'pg_boxo', items: [
      { href: '/admin/content/boxo-miniapps', label: 'Boxo Mini-Apps', icon: Smartphone, permission: 'content' },
      { href: '/admin/content/boxo-reconciliation', label: 'Boxo Reconciliation', icon: Calculator, permission: 'content' },
      { href: '/admin/management/boxo-orders', label: 'Boxo Orders', icon: ShoppingCart, permission: 'content' },
      { href: '/admin/management/giftcards', label: 'Gift Card Inventory', icon: Gift, permission: 'content' },
    ] },
    { label: 'Local Bill Payments & Airtime (XAF)', labelKey: 'pg_billpay', items: [
      { href: '/admin/payments/providers', label: 'Payment Providers', icon: Plug2, permission: 'settings' },
    ] },
    { label: 'Gift Card Redemptions', labelKey: 'pg_giftcards', items: [
      { href: '/admin/content/gift-cards', label: 'Gift Cards', icon: Gift, permission: 'content' },
      { href: '/admin/management/redemptions', label: 'Redemptions', icon: Ticket, permission: 'content' },
    ] },
    { label: 'Bus Operations', labelKey: 'pg_bus', items: [
      { href: '/admin/management/bus-tickets', label: 'Bus Tickets', icon: Ticket, permission: 'bus_tickets' },
      { href: '/admin/management/agencies', label: 'Agency Network', icon: Building, permission: 'agencies', children: [
        { href: '/admin/management/agencies', label: 'Agencies & Owners', icon: Building, permission: 'agencies' },
        { href: '/admin/management/sub-agents', label: 'Branches & Agency Staff', icon: Users, permission: 'agencies' },
      ] },
      { href: '/admin/management/stations', label: 'Physical Stations', icon: MapPin, permission: 'agencies' },
      { href: '/admin/management/fleet', label: 'Fleet Management', icon: Bus, permission: 'agencies' },
      { href: '/admin/management/destinations', label: 'Top Cities', icon: MapPin, permission: 'content' },
      { href: '/admin/management/travel-deals', label: 'Travel Deals', icon: Plane, permission: 'content' },
    ] },
    { label: 'Handyman & Nanny Services', labelKey: 'pg_services', items: [
      { href: '/admin/management/handymen', label: 'Technicians', icon: Wrench, permission: 'handymen' },
      { href: '/admin/management/nanny', label: 'Caregivers', icon: Baby, permission: 'nannies' },
      { href: '/admin/management/handyman-jobs', label: 'FixHub Log', icon: Wrench, permission: 'handyman_jobs' },
      { href: '/admin/management/nanny-jobs', label: 'LyftCare Log', icon: Baby, permission: 'nanny_jobs' },
      { href: '/admin/management/job-queues', label: 'Job Queues', icon: Activity, permission: 'handyman_jobs' },
    ] },
    { label: 'Hotels & Stays', labelKey: 'pg_hotels', items: [
      { href: '/admin/hotels/properties', label: 'Hotel Properties', icon: BedDouble, permission: 'content' },
      { href: '/admin/hotels/bookings', label: 'Hotel Bookings', icon: CalendarCheck, permission: 'content' },
      { href: '/admin/hotels/payouts', label: 'Hotel Payouts', icon: CreditCard, permission: 'payouts' },
      { href: '/admin/hotels/reviews', label: 'Hotel Reviews', icon: Star, permission: 'content' },
      { href: '/admin/management/rooms', label: 'Room Registry', icon: LayoutGrid, permission: 'rooms' },
      { href: '/admin/management/hotel-bookings', label: 'Stay Manifests', icon: Calendar, permission: 'hotel_bookings' },
    ] },
    { label: 'Didit KYC Verifications', labelKey: 'pg_kyc', items: [
      { href: '/admin/kyc', label: 'KYC Verification', labelKey: 'pg_kyc', icon: UserCheck },
      { href: '/admin/kyc/sessions', label: 'KYC Sessions', labelKey: 'pg_kyc_sessions', icon: UserCheck },
      { href: '/admin/kyc/queue', label: 'KYC Queue', labelKey: 'pg_kyc_queue', icon: UserCheck, permission: 'kyc:view' },
      { href: '/admin/kyc/settings', label: 'KYC Settings', labelKey: 'pg_kyc_settings', icon: Settings, permission: 'kyc:configure' },
    ] },
    { label: 'Messaging & OTP Providers', labelKey: 'pg_messaging', items: [
      { href: '/admin/management/messages', label: 'Inter-App Comms', icon: MessageSquare, permission: 'messages' },
      { href: '/admin/management/chat-monitor', label: 'Chat Monitor', icon: MessageSquare, permission: 'chat_monitor' },
      { href: '/admin/notify/broadcast', label: 'Notify Broadcast', icon: Megaphone, permission: 'notifications:broadcast' },
      { href: '/admin/notify/settings', label: 'Notify Settings', icon: Settings, permission: 'notifications:manage' },
      { href: '/admin/notify/templates', label: 'Notify Templates', icon: FileText, permission: 'notifications:manage' },
      { href: '/admin/notify/sounds', label: 'Sound Library', icon: Volume2, permission: 'notifications:manage' },
      { href: '/admin/notifications', label: 'Delivery Logs', icon: Activity, permission: 'notifications:view' },
      { href: '/admin/otp/analytics', label: 'OTP Analytics', labelKey: 'pg_otp_analytics', icon: BarChart3, permission: 'otp:view' },
      { href: '/admin/otp/logs', label: 'OTP Logs', labelKey: 'pg_otp_logs', icon: ClipboardList, permission: 'otp:view' },
      { href: '/admin/otp/blocks', label: 'Blocked Numbers & IPs', labelKey: 'pg_otp_blocks', icon: ShieldX, permission: 'otp:view' },
      { href: '/admin/otp/settings', label: 'OTP Settings', labelKey: 'pg_otp_settings', icon: Settings, permission: 'otp:configure' },
    ] },
    { label: 'Platform & Configuration', labelKey: 'pg_platform', items: [
      { href: '/admin/settings', label: 'Platform Settings', icon: Settings, permission: 'settings' },
      { href: '/admin/settings/third-party', label: 'Integrations', icon: Plug2, permission: 'settings' },
      { href: '/admin/management/users', label: 'Users', icon: Users, permission: 'users' },
      { href: '/admin/management/roles', label: 'Roles & Permissions', icon: ShieldCheck, permission: 'roles' },
    ] },
  ],
};
