/**
 * @fileOverview EataLyft Horizon — Central Permission Registry
 *
 * Single source of truth for all RBAC permissions.
 * Add new permissions here and they auto-sync into the admin UI.
 *
 * Permission format: <scope>:<action>  (e.g. "users:manage")
 * Legacy section IDs (e.g. "users", "rides") are kept for backward compatibility.
 */

export interface Permission {
  id: string;
  label: string;
  description: string;
  group: string;
  legacy?: string;
}

export interface PermissionGroup {
  id: string;
  label: string;
  permissions: Permission[];
}

export const PERMISSION_REGISTRY: PermissionGroup[] = [
  {
    id: 'fleet_personnel',
    label: 'Fleet & Personnel',
    permissions: [
      { id: 'users', label: 'Users', description: 'View and manage platform users', group: 'fleet_personnel' },
      { id: 'dispatch', label: 'Dispatch Hub', description: 'Manage dispatch operators', group: 'fleet_personnel' },
      { id: 'accountants', label: 'Ledger Personnel', description: 'Manage accountant accounts', group: 'fleet_personnel' },
      { id: 'drivers', label: 'Pilots', description: 'Manage driver/pilot accounts', group: 'fleet_personnel' },
      { id: 'agents', label: 'Delivery Agents', description: 'Manage delivery agent accounts', group: 'fleet_personnel' },
      { id: 'vendors', label: 'Vendors', description: 'Manage restaurant and store vendors', group: 'fleet_personnel' },
      { id: 'influencers', label: 'Influencers', description: 'Manage influencer accounts', group: 'fleet_personnel' },
    ],
  },
  {
    id: 'services_booking',
    label: 'Services & Booking',
    permissions: [
      { id: 'hotels', label: 'Hotels', description: 'Manage hotel listings', group: 'services_booking' },
      { id: 'rooms', label: 'Room Registry', description: 'Manage hotel room inventory', group: 'services_booking' },
      { id: 'hotel_bookings', label: 'Stay Manifests', description: 'View and manage hotel bookings', group: 'services_booking' },
      { id: 'handymen', label: 'Technicians', description: 'Manage handyman/technician accounts', group: 'services_booking' },
      { id: 'nannies', label: 'Caregivers', description: 'Manage nanny/caregiver accounts', group: 'services_booking' },
      { id: 'agencies', label: 'Agencies', description: 'Manage bus and transport agencies', group: 'services_booking' },
      { id: 'trips', label: 'Inter-City Missions', description: 'Manage intercity trip schedules', group: 'services_booking' },
      { id: 'menu', label: 'Global Menu', description: 'Manage food menu items', group: 'services_booking' },
      { id: 'bus_tickets', label: 'Bus Tickets', description: 'View and manage bus ticketing', group: 'services_booking' },
    ],
  },
  {
    id: 'mission_history',
    label: 'Mission History',
    permissions: [
      { id: 'rides', label: 'Mobility Log', description: 'View and manage ride missions', group: 'mission_history' },
      { id: 'food_orders', label: 'Food Orders', description: 'View and manage food order missions', group: 'mission_history' },
      { id: 'parcels', label: 'Parcels', description: 'View and manage parcel delivery missions', group: 'mission_history' },
      { id: 'handyman_jobs', label: 'FixHub Log', description: 'View and manage handyman job missions', group: 'mission_history' },
      { id: 'nanny_jobs', label: 'LyftCare Log', description: 'View and manage nanny job missions', group: 'mission_history' },
    ],
  },
  {
    id: 'finance_comms',
    label: 'Finance & Communication',
    permissions: [
      { id: 'transactions', label: 'Ledger Audit', description: 'View financial transaction ledger', group: 'finance_comms' },
      { id: 'payouts', label: 'Payout Hub', description: 'Manage partner payout requests', group: 'finance_comms' },
      { id: 'commissions', label: 'Commission Engine', description: 'Configure service commission rates and splits', group: 'finance_comms' },
      { id: 'promotions', label: 'Promo Codes', description: 'Manage promotional codes and campaigns', group: 'finance_comms' },
      { id: 'broadcasts', label: 'Push Hub', description: 'Send broadcast push notifications', group: 'finance_comms' },
      { id: 'tickets', label: 'Support Nexus', description: 'Handle customer support tickets', group: 'finance_comms' },
      { id: 'email_compose', label: 'Email Composer', description: 'Compose and send administrative emails', group: 'finance_comms' },
      { id: 'email_logs', label: 'Email Registry', description: 'View email delivery logs', group: 'finance_comms' },
      { id: 'email_templates', label: 'Template Builder', description: 'Manage email templates', group: 'finance_comms' },
      { id: 'campaigns', label: 'Campaign Engine', description: 'Manage marketing campaigns', group: 'finance_comms' },
      { id: 'messages', label: 'Inter-App Comms', description: 'Access inter-app messaging system', group: 'finance_comms' },
      { id: 'chat_monitor', label: 'Chat Monitor', description: 'Monitor all platform conversations in real time', group: 'finance_comms' },
    ],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    permissions: [
      { id: 'notifications:view', label: 'Notification Logs', description: 'View notification deliveries, logs and device token counts (no raw tokens)', group: 'notifications' },
      { id: 'notifications:manage', label: 'Notification Settings', description: 'Edit routing matrix, escalation timers, templates and sound library', group: 'notifications' },
      { id: 'notifications:broadcast', label: 'Broadcast & Campaigns', description: 'Send broadcasts to role/city/country audiences and test-send', group: 'notifications' },
    ],
  },
  {
    id: 'fx',
    label: 'Foreign Exchange',
    permissions: [
      { id: 'currencies:view', label: 'Currency Catalog', description: 'View currencies, rates, margins, and FX history', group: 'fx' },
      { id: 'currencies:manage', label: 'Currency Management', description: 'Add/enable/disable currencies and edit display settings', group: 'fx' },
      { id: 'rates:override', label: 'Rate Overrides', description: 'Set manual rate overrides and force rate refreshes', group: 'fx' },
      { id: 'fx_margins:manage', label: 'Margin & Fee Control', description: 'Configure FX spreads, fixed fees, and pair limits', group: 'fx' },
    ],
  },
  {
    id: 'security',
    label: 'Security & Compliance',
    permissions: [
      { id: 'deleted_accounts:view', label: 'Deleted Accounts Archive', description: 'View the soft-deleted accounts archive (every view is audited)', group: 'security' },
      { id: 'kyc:view', label: 'KYC Queue & Sessions', description: 'View KYC profiles, sessions and results (every view is audited)', group: 'security' },
      { id: 'kyc:review', label: 'KYC Manual Review', description: 'Approve or decline verifications with a required reason', group: 'security' },
      { id: 'kyc:configure', label: 'KYC Settings', description: 'Edit tiers, limits, retention, attempts and cooldown', group: 'security' },
      { id: 'otp:view', label: 'OTP Logs & Analytics', description: 'View masked OTP traffic and analytics', group: 'security' },
      { id: 'otp:manage', label: 'OTP Settings & Blocks', description: 'Edit OTP limits, manage blocks and whitelist', group: 'security' },
    ],
  },
  {
    id: 'content_infra',
    label: 'Content & Infrastructure',
    permissions: [
      { id: 'content', label: 'Content Management', description: 'Manage platform content (blog, FAQs, etc.)', group: 'content_infra' },
      { id: 'assets', label: 'Asset Audit', description: 'View and manage system assets', group: 'content_infra' },
      { id: 'fleet', label: 'Fleet Audit', description: 'View and manage transport fleet', group: 'content_infra' },
      { id: 'settings', label: 'System Settings', description: 'Access and modify system configuration', group: 'content_infra' },
      { id: 'integrations:manage', label: 'Third-Party Credentials', description: 'Manage external provider secrets (super_admin only by default)', group: 'content_infra' },
    ],
  },
];

export const ALL_PERMISSIONS: Permission[] = PERMISSION_REGISTRY.flatMap(g => g.permissions);
export const ALL_PERMISSION_IDS: string[] = ALL_PERMISSIONS.map(p => p.id);

export function getPermissionLabel(id: string): string {
  return ALL_PERMISSIONS.find(p => p.id === id)?.label ?? id;
}

export function getPermissionGroup(id: string): string {
  return ALL_PERMISSIONS.find(p => p.id === id)?.group ?? 'unknown';
}

export const STANDARD_ROLE_TEMPLATES: Record<string, { label: string; description: string; permissions: string[] }> = {
  dispatch_officer: {
    label: 'Dispatch Officer',
    description: 'Full visibility over missions — rides, food, parcels, jobs.',
    permissions: ['users', 'rides', 'food_orders', 'parcels', 'handyman_jobs', 'nanny_jobs', 'drivers', 'agents'],
  },
  financial_analyst: {
    label: 'Financial Analyst',
    description: 'Read access to all financial records.',
    permissions: ['transactions', 'payouts', 'promotions', 'currencies:view', 'fx_margins:manage'],
  },
  support_agent: {
    label: 'Support Agent',
    description: 'Manage customer support tickets and communications.',
    permissions: ['tickets', 'users', 'messages'],
  },
  content_manager: {
    label: 'Content Manager',
    description: 'Manage content, blog, FAQs, and email communications.',
    permissions: ['content', 'email_compose', 'email_logs', 'email_templates', 'campaigns', 'broadcasts'],
  },
  vendor_manager: {
    label: 'Vendor Manager',
    description: 'Manage food vendors, menus, and food orders.',
    permissions: ['vendors', 'menu', 'food_orders', 'hotels', 'rooms', 'hotel_bookings'],
  },
};

export const WILDCARD = '*';

export function resolvePermissions(permissions: string[]): string[] {
  if (permissions.includes(WILDCARD)) return [WILDCARD];
  return [...new Set(permissions)];
}

const DB_PERMISSION_ALIASES:Record<string,string[]> = {
  roles:['roles.read','roles.manage','roles.assign'],
  users:['users.read','users.create','users.manage'],
  drivers:['users.read','users.manage'],
  agents:['users.read','users.manage'],
  vendors:['users.read','users.manage'],
  accountants:['users.read','users.manage','finance.read'],
  dispatch:['users.read','missions.read','missions.manage'],
  agencies:['users.read','missions.read','missions.manage'],
  hotels:['users.read','missions.read','missions.manage'],
  handymen:['users.read','missions.read','missions.manage'],
  nannies:['users.read','missions.read','missions.manage'],
  influencers:['users.read'],
  transactions:['finance.read','finance.manage'],
  payouts:['finance.read','finance.manage'],
  rides:['missions.read','missions.manage'],
  food_orders:['missions.read','missions.manage'],
  parcels:['missions.read','missions.manage'],
  handyman_jobs:['missions.read','missions.manage'],
  nanny_jobs:['missions.read','missions.manage'],
  bus_tickets:['missions.read','missions.manage'],
};

export function checkPermission(permissions: string[], required: string): boolean {
  if (permissions.includes(WILDCARD)) return true;
  if (permissions.includes(required)) return true;
  return (DB_PERMISSION_ALIASES[required] || []).some(permission=>permissions.includes(permission));
}
