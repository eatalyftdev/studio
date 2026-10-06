/**
 * PanelShell — ONE nav config per panel (Phase 2).
 *
 * Every ops panel (admin, agency, station, agent, driver, vendor, shop,
 * dispatch, ledger, hotel, handyman, nanny, creator) is described here.
 * PanelShell renders sidebar + topbar + tabs from the config; each item
 * declares its required `permission` and is hidden when `can()` denies it
 * (server-verified elsewhere — hiding is UX, never the security boundary).
 */
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  Baby,
  BarChart3,
  BedDouble,
  Bell,
  BookOpen,
  Briefcase,
  Building,
  Building2,
  Bus,
  Calculator,
  Calendar,
  CalendarCheck,
  Car,
  ChefHat,
  ClipboardList,
  Coins,
  CreditCard,
  Database,
  FileQuestion,
  FileText,
  Flag,
  Gift,
  Globe,
  Handshake,
  Hash,
  HeartPulse,
  History,
  Home,
  Inbox,
  KeyRound,
  Languages,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  ListOrdered,
  Lock,
  MapPin,
  Megaphone,
  MessageSquare,
  Navigation,
  Package,
  Plane,
  Plug2,
  Power,
  Quote,
  Radio,
  ReceiptText,
  ScanLine,
  Volume2,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Star,
  Ticket,
  Timer,
  Truck,
  UserCog,
  Users,
  UserCheck,
  UserPlus,
  Utensils,
  Wallet,
  Wrench,
  Zap,
} from 'lucide-react';

export interface PanelNavItem {
  href: string;
  /** English fallback label (existing style); `labelKey` preferred for i18n. */
  label: string;
  labelKey?: string;
  icon: LucideIcon;
  /** Required permission — item hidden when `can()` denies. Omit = always shown. */
  permission?: string;
  /** Static badge text (counts resolve via `countKey` + shell counts map). */
  badge?: string;
  countKey?: string;
  children?: PanelNavItem[];
}

export interface PanelNavGroup {
  label: string;
  labelKey?: string;
  items: PanelNavItem[];
}

export interface PanelConfig {
  id: string;
  title: string;
  titleKey?: string;
  /** Accent chip shown in sidebar header + mobile bar. */
  accent: string;
  homeHref: string;
  groups: PanelNavGroup[];
  /** Mobile bottom-tab hrefs (4–5). Defaults to first 4 top-level items. */
  bottomTabs?: string[];
}

export type CanAccess = (permission?: string) => boolean;
export const allowAll: CanAccess = () => true;

/* ── ADMIN — regrouped per Section 3 (URLs unchanged) ─────────────────────── */

export const adminPanel: PanelConfig = {
  id: 'admin',
  title: 'EATALYFT',
  accent: 'Ops Terminal',
  homeHref: '/admin/dashboard',
  groups: [
    {
      label: 'Overview', labelKey: 'pg_overview',
      items: [
        { href: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { href: '/admin/tracking', label: 'Live Activity', labelKey: 'pg_live_activity', icon: Activity },
        { href: '/admin/analytics/bus', label: 'Reports & Analytics', labelKey: 'pg_reports', icon: BarChart3 },
      ],
    },
    {
      label: 'Users & Access', labelKey: 'pg_users_access',
      items: [
        { href: '/admin/management/users', label: 'Users', icon: Users, permission: 'users' },
        { href: '/admin/management/roles', label: 'Roles & Permissions', labelKey: 'pg_roles', icon: Lock },
        { href: '/admin/management/admins', label: 'Admin Team', labelKey: 'pg_admin_team', icon: ShieldCheck },
        { href: '/admin/kyc', label: 'KYC Verification', labelKey: 'pg_kyc', icon: UserCheck },
        { href: '/admin/security/sessions', label: 'Sessions & Devices', labelKey: 'pg_sessions', icon: Smartphone },
        { href: '/admin/security/deleted-accounts', label: 'Deleted Accounts', labelKey: 'pg_deleted', icon: UserCog, permission: 'deleted_accounts:view' },
      ],
    },
    {
      label: 'Money & Fintech', labelKey: 'pg_money',
      items: [
        { href: '/admin/management/transactions', label: 'Transactions', icon: ReceiptText, permission: 'transactions' },
        { href: '/admin/management/payouts', label: 'Withdrawals / Payouts', labelKey: 'pg_payouts', icon: CreditCard, permission: 'payouts' },
        { href: '/admin/fintech/wallets', label: 'Wallets', labelKey: 'pg_wallets', icon: Wallet, permission: 'transactions' },
        { href: '/admin/fintech/transfers', label: 'Transfers', labelKey: 'pg_transfers', icon: Send, permission: 'transactions' },
        { href: '/admin/fintech/refunds', label: 'Refunds & Disputes', labelKey: 'pg_refunds', icon: Flag, permission: 'transactions' },
        { href: '/admin/fintech/reconciliation', label: 'Reconciliation', labelKey: 'pg_recon', icon: Calculator, permission: 'transactions' },
        { href: '/admin/fintech/fees', label: 'Fees & Limits', labelKey: 'pg_fees', icon: ListOrdered, permission: 'fx_margins:manage' },
        { href: '/admin/management/commissions', label: 'Commission Engine', icon: Briefcase, permission: 'commissions' },
      ],
    },
    {
      label: 'Payments & Cards', labelKey: 'pg_payments',
      items: [
        { href: '/admin/settings/payments', label: 'Payment Gateway', icon: Zap, permission: 'settings' },
        { href: '/admin/payments/providers', label: 'Payment Providers', labelKey: 'pg_providers', icon: Plug2, permission: 'settings' },
        { href: '/admin/payments/routing', label: 'Routing Rules', labelKey: 'pg_routing', icon: Navigation, permission: 'settings' },
        { href: '/admin/payments/cards', label: 'Card Issuing', labelKey: 'pg_cards', icon: CreditCard, permission: 'settings' },
        { href: '/admin/payments/webhooks', label: 'Webhooks Log', labelKey: 'pg_webhooks', icon: Radio, permission: 'settings' },
      ],
    },
    {
      label: 'Currencies & FX', labelKey: 'pg_fx',
      items: [
        { href: '/admin/currencies', label: 'FX & Currencies', icon: Coins, permission: 'currencies:view' },
        { href: '/admin/currencies/rates', label: 'Exchange Rates', labelKey: 'pg_rates', icon: BarChart3, permission: 'currencies:view' },
        { href: '/admin/currencies/margins', label: 'FX Margins', labelKey: 'pg_margins', icon: ListOrdered, permission: 'fx_margins:manage' },
        { href: '/admin/currencies/providers', label: 'Rate Providers', labelKey: 'pg_rate_providers', icon: Plug2, permission: 'currencies:view' },
        { href: '/admin/currencies/countries', label: 'Country-Currency Map', labelKey: 'pg_countries', icon: Globe, permission: 'currencies:view' },
      ],
    },
    {
      label: 'Products & Services', labelKey: 'pg_products',
      items: [
        { href: '/admin/management/menu', label: 'Global Menu', icon: LayoutGrid, permission: 'menu' },
        { href: '/admin/management/promotions', label: 'Gift Cards & Promos', labelKey: 'pg_giftcards', icon: Gift, permission: 'promotions' },
        { href: '/admin/management/properties', label: 'House Listings', labelKey: 'pg_listings', icon: Home, permission: 'content' },
        { href: '/admin/locations', label: 'Locations', labelKey: 'pg_locations', icon: MapPin, permission: 'content' },
        { href: '/admin/listings/moderation', label: 'Listing Moderation', labelKey: 'pg_moderation', icon: ShieldCheck, permission: 'content' },
        { href: '/admin/realtors', label: 'Realtors', labelKey: 'pg_realtors', icon: Handshake, permission: 'users' },
        { href: '/admin/listings/reports', label: 'Reports & Abuse', labelKey: 'pg_reports_abuse', icon: Flag, permission: 'content' },
        { href: '/admin/management/travel-deals', label: 'Flights', icon: Plane, permission: 'content' },
        { href: '/admin/hotels/properties', label: 'Hotels', labelKey: 'pg_hotels', icon: BedDouble, permission: 'content' },
        { href: '/admin/hotels/bookings', label: 'Hotel Bookings', labelKey: 'pg_hotel_bookings', icon: CalendarCheck, permission: 'content' },
        { href: '/admin/hotels/payouts', label: 'Hotel Payouts', labelKey: 'pg_hotel_payouts', icon: CreditCard, permission: 'payouts' },
        { href: '/admin/hotels/reviews', label: 'Hotel Reviews', labelKey: 'pg_hotel_reviews', icon: Star, permission: 'content' },
        { href: '/admin/management/bus-tickets', label: 'Bus Tickets', icon: Ticket, permission: 'bus_tickets' },
        { href: '/admin/management/parcels', label: 'Delivery', icon: Package, permission: 'parcels' },
        { href: '/admin/management/destinations', label: 'Top Cities', icon: MapPin, permission: 'content' },
      ],
    },
    {
      label: 'Partners & Operations', labelKey: 'pg_partners',
      items: [
        { href: '/admin/management/agencies', label: 'Agencies', icon: Building, permission: 'agencies' },
        { href: '/admin/management/stations', label: 'Stations', icon: MapPin, permission: 'agencies' },
        { href: '/admin/management/sub-agents', label: 'Sub-Agents', icon: Users, permission: 'agencies' },
        { href: '/admin/management/delivery-agents', label: 'Delivery Agents', icon: Truck, permission: 'agents' },
        { href: '/admin/management/vendors', label: 'Merchants', labelKey: 'pg_merchants', icon: Utensils, permission: 'vendors' },
        { href: '/admin/management/shops', label: 'Esse Shops', icon: ShoppingBag, permission: 'shops' },
        { href: '/admin/management/drivers', label: 'Pilots', icon: Car, permission: 'drivers' },
        { href: '/admin/management/tickets', label: 'Support Tickets', icon: LifeBuoy, permission: 'tickets', countKey: 'openTickets' },
      ],
    },
    {
      label: 'Security & Compliance', labelKey: 'pg_security',
      items: [
        { href: '/admin/security/ip-blocklist', label: 'IP Blocklist', labelKey: 'pg_ipblock', icon: ShieldX, permission: 'settings' },
        { href: '/admin/security/rate-limits', label: 'Rate-Limit Settings', labelKey: 'pg_ratelimits', icon: Timer, permission: 'settings' },
        { href: '/admin/security/fraud-alerts', label: 'Fraud & AML Alerts', labelKey: 'pg_fraud', icon: ShieldAlert, permission: 'settings', countKey: 'fraudAlerts' },
        { href: '/admin/kyc/queue', label: 'KYC Queue', labelKey: 'pg_kyc_queue', icon: UserCheck, permission: 'kyc:view' },
        { href: '/admin/kyc/settings', label: 'KYC Settings', labelKey: 'pg_kyc_settings', icon: Settings, permission: 'kyc:configure' },
        { href: '/admin/security/audit-logs', label: 'Audit Logs', labelKey: 'pg_audit', icon: ClipboardList, permission: 'settings' },
        { href: '/admin/security/login-attempts', label: 'Login Attempts', labelKey: 'pg_logins', icon: KeyRound, permission: 'settings' },
        { href: '/admin/otp/analytics', label: 'OTP Analytics', labelKey: 'pg_otp_analytics', icon: BarChart3, permission: 'otp:view' },
        { href: '/admin/otp/analytics', label: 'OTP Logs', labelKey: 'pg_otp_logs', icon: ClipboardList, permission: 'otp:view' },
        { href: '/admin/otp/blocks', label: 'Blocked Numbers & IPs', labelKey: 'pg_otp_blocks', icon: ShieldX, permission: 'otp:view' },
        { href: '/admin/otp/settings', label: 'OTP Settings', labelKey: 'pg_otp_settings', icon: Settings, permission: 'otp:manage' },
      ],
    },
    {
      label: 'Fleet & Commerce', labelKey: 'pg_fleet',
      items: [
        { href: '/admin/management/dispatch', label: 'Dispatch Hub', icon: UserCog, permission: 'dispatch' },
        { href: '/admin/management/accountants', label: 'Ledger Personnel', icon: Calculator, permission: 'accountants' },
        { href: '/admin/management/influencers', label: 'Influencers', icon: Star, permission: 'influencers' },
        { href: '/admin/management/hotel-bookings', label: 'Stay Manifests', icon: Calendar, permission: 'hotel_bookings' },
        { href: '/admin/management/trips', label: 'Inter-City Missions', icon: Bus, permission: 'trips' },
        { href: '/admin/management/subscriptions', label: 'Ride Subscriptions', icon: CreditCard, permission: 'rides' },
        { href: '/admin/management/hotels', label: 'Hotels', icon: BedDouble, permission: 'hotels' },
        { href: '/admin/management/rooms', label: 'Room Registry', icon: LayoutGrid, permission: 'rooms' },
        { href: '/admin/management/handymen', label: 'Technicians', icon: Wrench, permission: 'handymen' },
        { href: '/admin/management/nanny', label: 'Caregivers', icon: Baby, permission: 'nannies' },
        { href: '/admin/management/customers', label: 'Customers Registry', icon: UserCheck, permission: 'users' },
        { href: '/admin/management/dispatchers', label: 'Dispatchers', icon: Radio, permission: 'dispatch' },
        { href: '/admin/management/orders', label: 'EL Orders', icon: ShoppingCart, permission: 'food_orders' },
        { href: '/admin/management/el-registry', label: 'EL-Registry & Counters', icon: Hash, permission: 'settings' },
      ],
    },
    {
      label: 'Mission History', labelKey: 'pg_missions',
      items: [
        { href: '/admin/management/rides', label: 'Mobility Log', icon: History, permission: 'rides' },
        { href: '/admin/management/food-orders', label: 'Food Orders', icon: ShoppingCart, permission: 'food_orders' },
        { href: '/admin/management/handyman-jobs', label: 'FixHub Log', icon: Wrench, permission: 'handyman_jobs' },
        { href: '/admin/management/nanny-jobs', label: 'LyftCare Log', icon: Baby, permission: 'nanny_jobs' },
        { href: '/admin/management/travel', label: 'Travel', icon: Plane, permission: 'content' },
      ],
    },
    {
      label: 'Content & Growth', labelKey: 'pg_content',
      items: [
        { href: '/admin/content/homepage', label: 'Homepage CMS', labelKey: 'pg_homepage', icon: LayoutDashboard, permission: 'content' },
        { href: '/admin/management/campaigns', label: 'Campaigns', icon: Megaphone, permission: 'campaigns' },
        { href: '/admin/management/broadcasts', label: 'Notifications', icon: Bell, permission: 'broadcasts' },
        { href: '/admin/notify/settings', label: 'Notify Settings', icon: Settings, permission: 'notifications:manage' },
        { href: '/admin/notify/templates', label: 'Notify Templates', icon: FileText, permission: 'notifications:manage' },
        { href: '/admin/notify/sounds', label: 'Sound Library', icon: Volume2, permission: 'notifications:manage' },
        { href: '/admin/notify/broadcast', label: 'Notify Broadcast', icon: Megaphone, permission: 'notifications:broadcast' },
        { href: '/admin/notifications', label: 'Delivery Logs', icon: Activity, permission: 'notifications:view' },
        { href: '/admin/management/messages', label: 'Inter-App Comms', icon: MessageSquare, permission: 'messages' },
        { href: '/admin/management/chat-monitor', label: 'Chat Monitor', icon: MessageSquare, permission: 'chat_monitor' },
        { href: '/admin/settings/seo', label: 'SEO Settings', icon: Globe, permission: 'settings' },
        { href: '/admin/management/blog', label: 'Blog', icon: FileText, permission: 'content' },
        { href: '/admin/management/faqs', label: 'FAQ Hub', icon: FileQuestion, permission: 'content' },
        { href: '/admin/management/testimonials', label: 'Testimonials', icon: Quote, permission: 'content' },
      ],
    },
    {
      label: 'System', labelKey: 'pg_system',
      items: [
        { href: '/admin/settings/system', label: 'General Settings', labelKey: 'pg_general', icon: Settings, permission: 'settings' },
        { href: '/admin/settings/modules', label: 'Feature Flags', labelKey: 'pg_flags', icon: Power, permission: 'settings' },
        { href: '/admin/settings/integrations', label: 'Integrations & API Keys', labelKey: 'pg_integrations', icon: Plug2, permission: 'settings' },
        { href: '/admin/system/third-party', label: 'Third-Party Config', labelKey: 'pg_thirdparty', icon: KeyRound, permission: 'integrations:manage' },
        { href: '/admin/system/languages', label: 'Languages', labelKey: 'pg_languages', icon: Languages, permission: 'settings' },
        { href: '/admin/system/maintenance', label: 'Maintenance Mode', labelKey: 'pg_maintenance', icon: Wrench, permission: 'settings' },
        { href: '/admin/settings/health', label: 'System Health', icon: HeartPulse, permission: 'settings' },
        { href: '/admin/migration', label: 'DB Migration Monitor', icon: Database, permission: 'settings' },
      ],
    },
  ],
};

/* ── Other panels (concise, task-oriented) ────────────────────────────────── */

export const agencyPanel: PanelConfig = {
  id: 'agency', title: 'Agency', accent: 'Manager', homeHref: '/agency/dashboard',
  // Per-page AgencyNav is preserved → shell renders no tab bar.
  bottomTabs: [],
  groups: [
    { label: 'Overview', items: [
      { href: '/agency/dashboard', label: 'Command Center', icon: LayoutDashboard },
      { href: '/agency/insights', label: 'Insights', icon: BarChart3 },
      { href: '/agency/intelligence', label: 'Intelligence', icon: Sparkles },
    ]},
    { label: 'Operations', items: [
      { href: '/agency/trips', label: 'Trip Manifests', icon: ClipboardList },
      { href: '/agency/fleet', label: 'Fleet Registry', icon: Bus },
      { href: '/agency/hubs', label: 'Hub Network', icon: Building2 },
      { href: '/agency/stations', label: 'Stations', icon: MapPin },
      { href: '/agency/sub-agents', label: 'Sub-Agents', icon: Users },
      { href: '/agency/tickets', label: 'Support Tickets', icon: LifeBuoy },
    ]},
    { label: 'Money & Settings', items: [
      { href: '/agency/wallet', label: 'Agency Wallet', icon: Wallet },
      { href: '/agency/scan', label: 'Scan', icon: ScanLine },
      { href: '/agency/profile', label: 'Profile & Settings', icon: Settings },
    ]},
  ],
};

export const stationPanel: PanelConfig = {
  id: 'station', title: 'Station', accent: 'Operator', homeHref: '/station/dashboard',
  // Per-page StationNav pill is preserved → shell renders no tab bar.
  bottomTabs: [],
  groups: [
    { label: 'Overview', items: [{ href: '/station/dashboard', label: 'Hub', icon: Home }]},
    { label: 'Tickets & Bookings', items: [
      { href: '/station/trips', label: 'Trips', icon: Ticket },
      { href: '/station/bookings', label: 'Bookings', icon: BookOpen },
      { href: '/station/scan', label: 'Scan', icon: ScanLine },
    ]},
    { label: 'Passengers', items: [{ href: '/station/analytics', label: 'Stats', icon: BarChart3 }]},
    { label: 'Settings', items: [{ href: '/station/profile', label: 'Profile', icon: Settings }]},
  ],
};

export const agentPanel: PanelConfig = {
  id: 'agent', title: 'Agent', accent: 'Delivery', homeHref: '/agent/dashboard',
  groups: [
    { label: 'Overview', items: [{ href: '/agent/dashboard', label: 'Radar', icon: Navigation }]},
    { label: 'Missions', items: [
      { href: '/agent/orders', label: 'Tasks', icon: ClipboardList },
      { href: '/agent/requests', label: 'Requests', icon: Inbox },
      { href: '/agent/chats', label: 'Comms', icon: MessageSquare },
    ]},
    { label: 'Earnings', items: [
      { href: '/agent/history', label: 'Ledger', icon: ReceiptText },
      { href: '/agent/wallet', label: 'Wallet', icon: Wallet },
      { href: '/agent/payouts', label: 'Payouts', icon: CreditCard },
    ]},
    { label: 'Settings', items: [{ href: '/agent/profile', label: 'Identity', icon: Settings }]},
  ],
};

export const driverPanel: PanelConfig = {
  id: 'driver', title: 'Pilot', accent: 'Rides', homeHref: '/driver/dashboard',
  groups: [
    { label: 'Overview', items: [
      { href: '/driver/dashboard', label: 'Radar', icon: Navigation },
      { href: '/driver/map', label: 'Grid Map', icon: MapPin },
    ]},
    { label: 'Missions', items: [{ href: '/driver/chats', label: 'Comms', icon: MessageSquare }]},
    { label: 'Earnings', items: [
      { href: '/driver/history', label: 'History', icon: ReceiptText },
      { href: '/driver/wallet', label: 'Wallet', icon: Wallet },
    ]},
    { label: 'Settings', items: [{ href: '/driver/profile', label: 'Identity', icon: Settings }]},
  ],
};

export const vendorPanel: PanelConfig = {
  id: 'vendor', title: 'Vendor', accent: 'Kitchen', homeHref: '/vendor/dashboard',
  bottomTabs: ['/vendor/dashboard', '/vendor/orders', '/vendor/wallet', '/vendor/profile'],
  groups: [
    { label: 'Operations', items: [
      { href: '/vendor/dashboard', label: 'Dashboard Hub', icon: LayoutDashboard },
      { href: '/vendor/orders', label: 'Order Manifests', icon: ClipboardList, countKey: 'openOrders' },
      { href: '/vendor/menu', label: 'Menu', icon: ChefHat },
      { href: '/vendor/reviews', label: 'Trust Reports', icon: Star },
    ]},
    { label: 'Finance', items: [
      { href: '/vendor/wallet', label: 'Financial Ledger', icon: Wallet },
      { href: '/vendor/payouts', label: 'Settlement Hub', icon: CreditCard },
    ]},
    { label: 'Settings', items: [{ href: '/vendor/profile', label: 'Config', icon: Settings }]},
  ],
};

export const shopPanel: PanelConfig = {
  id: 'shop', title: 'Esse Shop', accent: 'Merchant', homeHref: '/shop/dashboard',
  bottomTabs: ['/shop/dashboard', '/shop/dashboard/orders', '/shop/dashboard/wallet', '/shop/dashboard/profile'],
  groups: [
    { label: 'Overview', items: [{ href: '/shop/dashboard', label: 'Dashboard', icon: LayoutDashboard }]},
    { label: 'Catalog', items: [
      { href: '/shop/dashboard/orders', label: 'Orders', icon: ShoppingCart, countKey: 'openOrders' },
      { href: '/shop/dashboard/products', label: 'Products', icon: ShoppingBag },
      { href: '/shop/dashboard/categories', label: 'Categories', icon: LayoutGrid },
      { href: '/shop/dashboard/upload', label: 'Upload Media', icon: Database },
    ]},
    { label: 'Money & Settings', items: [
      { href: '/shop/dashboard/wallet', label: 'Wallet', icon: Wallet },
      { href: '/shop/dashboard/profile', label: 'Profile', icon: Settings },
      { href: '/shop/dashboard/support', label: 'Support', icon: LifeBuoy },
    ]},
  ],
};

export const dispatchPanel: PanelConfig = {
  id: 'dispatch', title: 'Dispatch', accent: 'Command', homeHref: '/dispatch/dashboard',
  bottomTabs: ['/dispatch/dashboard', '/dispatch/radar', '/dispatch/orders', '/dispatch/history'],
  groups: [
    { label: 'Overview', items: [
      { href: '/dispatch/dashboard', label: 'Command Hub', icon: LayoutDashboard },
      { href: '/dispatch/radar', label: 'Tactical Radar', icon: Navigation },
    ]},
    { label: 'Missions', items: [
      { href: '/dispatch/orders', label: 'Active Manifest', icon: ClipboardList },
      { href: '/dispatch/messages', label: 'Inter-App Comms', icon: MessageSquare },
      { href: '/dispatch/history', label: 'Mission Ledger', icon: ReceiptText },
    ]},
    { label: 'Settings', items: [{ href: '/dispatch/settings', label: 'Profile Config', icon: Settings }]},
  ],
};

export const ledgerPanel: PanelConfig = {
  id: 'ledger', title: 'Ledger', accent: 'Finance', homeHref: '/ledger/dashboard',
  bottomTabs: ['/ledger/dashboard', '/ledger/transactions', '/ledger/settlements', '/ledger/reports'],
  groups: [
    { label: 'Overview', items: [{ href: '/ledger/dashboard', label: 'Dashboard Hub', icon: LayoutDashboard }]},
    { label: 'Money', items: [
      { href: '/ledger/transactions', label: 'Global Ledger', icon: ReceiptText },
      { href: '/ledger/settlements', label: 'Payout Authority', icon: CreditCard },
      { href: '/ledger/partners', label: 'Partner Wallets', icon: Wallet },
      { href: '/ledger/users', label: 'Client Nodes', icon: Users },
    ]},
    { label: 'Reports', items: [{ href: '/ledger/reports', label: 'Audit Reports', icon: FileText }]},
  ],
};

export const hotelPanel: PanelConfig = {
  id: 'hotel', title: 'Hotel', accent: 'Stays', homeHref: '/hotel/dashboard',
  // Per-page HotelNav (with Live toggle) is preserved → shell renders no tab bar.
  bottomTabs: [],
  groups: [
    { label: 'Overview', items: [{ href: '/hotel/dashboard', label: 'Dashboard Hub', icon: LayoutDashboard }]},
    { label: 'Property', items: [
      { href: '/hotel/property', label: 'Property Setup', icon: Building2 },
      { href: '/hotel/availability', label: 'Rates & Availability', icon: Calendar },
      { href: '/hotel/bookings', label: 'Stay Manifests', icon: Calendar },
      { href: '/hotel/reservations', label: 'Reservations', icon: ClipboardList },
    ]},
    { label: 'Rooms & Guests', items: [
      { href: '/hotel/rooms', label: 'Rooms', icon: BedDouble },
      { href: '/hotel/reviews', label: 'Trust Reports', icon: Star },
    ]},
    { label: 'Money & Settings', items: [
      { href: '/hotel/earnings', label: 'Earnings & Payouts', icon: CreditCard },
      { href: '/hotel/wallet', label: 'Earnings Ledger', icon: Wallet },
      { href: '/hotel/profile', label: 'Config', icon: Settings },
    ]},
  ],
};

export const handymanPanel: PanelConfig = {
  id: 'handyman', title: 'FixHub', accent: 'Pro', homeHref: '/handyman/dashboard',
  // Per-page HandymanNav (with Mission toggle) is preserved → shell renders no tab bar.
  bottomTabs: [],
  groups: [
    { label: 'Overview', items: [{ href: '/handyman/dashboard', label: 'Overview', icon: LayoutDashboard }]},
    { label: 'Work', items: [
      { href: '/handyman/chats', label: 'Chats', icon: MessageSquare },
      { href: '/handyman/history', label: 'Schedule', icon: Calendar },
    ]},
    { label: 'Earnings & Settings', items: [
      { href: '/handyman/wallet', label: 'Earnings', icon: Wallet },
      { href: '/handyman/profile', label: 'Identity', icon: Settings },
    ]},
  ],
};

export const nannyPanel: PanelConfig = {
  id: 'nanny', title: 'LyftCare', accent: 'Pro', homeHref: '/nanny/dashboard',
  // Per-page NannyNav (with Live toggle) is preserved → shell renders no tab bar.
  bottomTabs: [],
  groups: [
    { label: 'Overview', items: [
      { href: '/nanny/dashboard', label: 'Overview', icon: LayoutDashboard },
      { href: '/nanny/insights', label: 'Care Analytics', icon: BarChart3 },
    ]},
    { label: 'Work', items: [
      { href: '/nanny/chats', label: 'Chats', icon: MessageSquare },
      { href: '/nanny/history', label: 'Mission Ledger', icon: ReceiptText },
    ]},
    { label: 'Earnings & Settings', items: [
      { href: '/nanny/wallet', label: 'Earnings', icon: Wallet },
      { href: '/nanny/profile', label: 'Identity', icon: Settings },
    ]},
  ],
};

export const creatorPanel: PanelConfig = {
  id: 'creator', title: 'Studio', accent: 'Creator', homeHref: '/creator/dashboard',
  bottomTabs: ['/creator/dashboard', '/creator/referrals', '/creator/earnings', '/creator/profile'],
  groups: [
    { label: 'Overview', items: [{ href: '/creator/dashboard', label: 'Studio Home', icon: LayoutDashboard }]},
    { label: 'Growth', items: [
      { href: '/creator/referrals', label: 'Referrals', icon: UserPlus },
      { href: '/creator/campaigns', label: 'Campaigns', icon: Megaphone },
      { href: '/creator/content', label: 'My Content', icon: FileText },
      { href: '/creator/collabs', label: 'Brand Deals', icon: Handshake },
      { href: '/creator/growth', label: 'Growth', icon: BarChart3 },
    ]},
    { label: 'Money & Settings', items: [
      { href: '/creator/earnings', label: 'Earnings', icon: Wallet },
      { href: '/creator/rewards', label: 'Rewards', icon: Gift },
      { href: '/creator/analytics', label: 'Analytics', icon: Activity },
      { href: '/creator/profile', label: 'Profile', icon: Settings },
    ]},
  ],
};

