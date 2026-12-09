import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BarChart3,
  Building2,
  Calendar,
  ClipboardList,
  CreditCard,
  FileText,
  History,
  Inbox,
  LayoutDashboard,
  List,
  Map as MapIcon,
  MessageSquare,
  Plus,
  QrCode,
  Receipt,
  Scale,
  Settings,
  Ticket,
  TrendingUp,
  User as UserIcon,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';

/** Roles served by the shared RoleDock (customer app keeps its own BottomNav). */
export type RoleDockKey =
  | 'agency_manager'
  | 'sub_agent'
  | 'station'
  | 'vendor'
  | 'driver'
  | 'agent'
  | 'hotel'
  | 'handyman'
  | 'nanny'
  | 'dispatch'
  | 'ledger'
  | 'creator'
  | 'realtor';

export interface RoleDockTab {
  key: string;
  label: string;
  href: string;
  Icon: LucideIcon;
}

export interface RoleDockCenterLink {
  label: string;
  href: string;
  Icon: LucideIcon;
  ariaLabel?: string;
}

export interface RoleDockConfig {
  tabs: RoleDockTab[];
  /** Raised center shortcut. Presence toggles are attached by RoleDock per role. */
  centerLink?: RoleDockCenterLink;
}

/**
 * Per-role tabs mirror the legacy per-role pills verbatim (hrefs, labels,
 * order) so the migration only changes the shared chrome, never the IA.
 * Shell-driven panels (vendor/dispatch/ledger/creator/realtor) mirror the
 * panel-config bottomTabs hrefs; PanelShell passes its resolved items anyway.
 */
export const ROLE_DOCK: Record<RoleDockKey, RoleDockConfig> = {
  agency_manager: {
    tabs: [
      { key: 'hub', label: 'Hub', href: '/agency/dashboard', Icon: LayoutDashboard },
      { key: 'agents', label: 'Agents', href: '/agency/sub-agents', Icon: Users },
      { key: 'recon', label: 'Recon', href: '/agency/reconciliation', Icon: Scale },
      { key: 'reports', label: 'Reports', href: '/agency/reports', Icon: BarChart3 },
      { key: 'tickets', label: 'Tickets', href: '/agency/tickets', Icon: Ticket },
    ],
    centerLink: { label: 'Scan', href: '/agency/scan', Icon: QrCode, ariaLabel: 'Scan ticket' },
  },
  sub_agent: {
    tabs: [
      { key: 'hub', label: 'Hub', href: '/agency/dashboard', Icon: LayoutDashboard },
      { key: 'tickets', label: 'Tickets', href: '/agency/tickets', Icon: Ticket },
      { key: 'missions', label: 'Missions', href: '/agency/trips', Icon: Activity },
    ],
    centerLink: { label: 'Scan', href: '/agency/scan', Icon: QrCode, ariaLabel: 'Scan ticket' },
  },
  station: {
    tabs: [
      { key: 'home', label: 'Dashboard', href: '/station/dashboard', Icon: LayoutDashboard },
      { key: 'trips', label: 'Trips', href: '/station/trips', Icon: Activity },
      { key: 'tickets', label: 'Bookings', href: '/station/bookings', Icon: Ticket },
      { key: 'reports', label: 'Analytics', href: '/station/analytics', Icon: BarChart3 },
    ],
    // The scanner stays as the raised primary action, separate from the four tabs.
    centerLink: { label: 'Scan', href: '/station/scan', Icon: QrCode, ariaLabel: 'Scan ticket' },
  },
  vendor: {
    tabs: [
      { key: 'hub', label: 'Hub', href: '/vendor/dashboard', Icon: LayoutDashboard },
      { key: 'missions', label: 'Missions', href: '/vendor/orders', Icon: Receipt },
      { key: 'wallet', label: 'Wallet', href: '/vendor/wallet', Icon: Wallet },
      { key: 'config', label: 'Config', href: '/vendor/profile', Icon: Settings },
    ],
  },
  driver: {
    tabs: [
      { key: 'radar', label: 'Radar', href: '/driver/dashboard', Icon: Activity },
      { key: 'map', label: 'Grid Map', href: '/driver/map', Icon: MapIcon },
      { key: 'comms', label: 'Comms', href: '/driver/chats', Icon: MessageSquare },
      { key: 'history', label: 'History', href: '/driver/history', Icon: History },
      { key: 'identity', label: 'Identity', href: '/driver/profile', Icon: Settings },
    ],
  },
  agent: {
    tabs: [
      { key: 'radar', label: 'Radar', href: '/agent/dashboard', Icon: Activity },
      { key: 'tasks', label: 'Tasks', href: '/agent/orders', Icon: ClipboardList },
      { key: 'comms', label: 'Comms', href: '/agent/chats', Icon: MessageSquare },
      { key: 'ledger', label: 'Ledger', href: '/agent/history', Icon: History },
      { key: 'identity', label: 'Identity', href: '/agent/profile', Icon: UserIcon },
    ],
  },
  hotel: {
    tabs: [
      { key: 'hub', label: 'Hub', href: '/hotel/dashboard', Icon: LayoutDashboard },
      { key: 'manifest', label: 'Manifest', href: '/hotel/bookings', Icon: Calendar },
      { key: 'earnings', label: 'Earnings', href: '/hotel/wallet', Icon: Wallet },
      { key: 'config', label: 'Config', href: '/hotel/profile', Icon: Settings },
    ],
  },
  handyman: {
    tabs: [
      { key: 'schedule', label: 'Schedule', href: '/handyman/dashboard', Icon: Calendar },
      { key: 'earnings', label: 'Earnings', href: '/handyman/wallet', Icon: Wallet },
      { key: 'chats', label: 'Chats', href: '/handyman/chats', Icon: MessageSquare },
      { key: 'identity', label: 'Identity', href: '/handyman/profile', Icon: Settings },
    ],
  },
  nanny: {
    tabs: [
      { key: 'hub', label: 'Hub', href: '/nanny/dashboard', Icon: LayoutDashboard },
      { key: 'stats', label: 'Stats', href: '/nanny/insights', Icon: TrendingUp },
      { key: 'earnings', label: 'Earnings', href: '/nanny/wallet', Icon: Wallet },
      { key: 'identity', label: 'Identity', href: '/nanny/profile', Icon: Settings },
    ],
  },
  dispatch: {
    tabs: [
      { key: 'hub', label: 'Hub', href: '/dispatch/dashboard', Icon: LayoutDashboard },
      { key: 'radar', label: 'Radar', href: '/dispatch/radar', Icon: MapIcon },
      { key: 'manifest', label: 'Manifest', href: '/dispatch/orders', Icon: List },
      { key: 'history', label: 'History', href: '/dispatch/history', Icon: History },
    ],
    centerLink: { label: 'Command', href: '/dispatch/dashboard', Icon: Zap, ariaLabel: 'Command hub' },
  },
  ledger: {
    tabs: [
      { key: 'hub', label: 'Hub', href: '/ledger/dashboard', Icon: LayoutDashboard },
      { key: 'ledger', label: 'Ledger', href: '/ledger/transactions', Icon: Receipt },
      { key: 'settlements', label: 'Settlements', href: '/ledger/settlements', Icon: CreditCard },
      { key: 'reports', label: 'Reports', href: '/ledger/reports', Icon: FileText },
    ],
    centerLink: { label: 'Audit', href: '/ledger/settlements', Icon: Zap, ariaLabel: 'Audit settlements' },
  },
  creator: {
    tabs: [
      { key: 'dashboard', label: 'Dashboard', href: '/creator/dashboard', Icon: LayoutDashboard },
      { key: 'referrals', label: 'Referrals', href: '/creator/referrals', Icon: Users },
      { key: 'earnings', label: 'Earnings', href: '/creator/earnings', Icon: Wallet },
      { key: 'profile', label: 'Profile', href: '/creator/profile', Icon: Settings },
    ],
    centerLink: { label: 'New', href: '/creator/campaigns', Icon: Plus, ariaLabel: 'New campaign' },
  },
  realtor: {
    tabs: [
      { key: 'dashboard', label: 'Dashboard', href: '/realtor/dashboard', Icon: LayoutDashboard },
      { key: 'listings', label: 'Listings', href: '/realtor/listings', Icon: Building2 },
      { key: 'inquiries', label: 'Inquiries', href: '/realtor/inquiries', Icon: Inbox },
      { key: 'profile', label: 'Profile', href: '/realtor/profile', Icon: Settings },
    ],
  },
};

/** Roles whose center slot is a live presence toggle (not a link). */
export const ROLE_DOCK_TOGGLES: Record<string, { collection: string; label: string; activeLabel: string }> = {
  vendor: { collection: 'vendors', label: 'Live', activeLabel: 'Live' },
  agent: { collection: 'delivery_agents', label: 'Mission', activeLabel: 'Mission' },
  hotel: { collection: 'hotels', label: 'Live', activeLabel: 'Live' },
  handyman: { collection: 'handymen', label: 'Mission', activeLabel: 'Mission' },
  nanny: { collection: 'nannies', label: 'Live', activeLabel: 'Live' },
};
