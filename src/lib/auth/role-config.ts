/**
 * Canonical role configuration — single source of truth for every role in EataLyft.
 * Every page, route, API, and Firestore write must use these values.
 *
 * customer and user are the same role — canonical URL is /user/*.
 */

export type EatalyftRole =
  | 'customer'
  | 'admin'
  | 'superadmin'
  | 'vendor'
  | 'driver'
  | 'agent'
  | 'staff'
  | 'hotel'
  | 'handyman'
  | 'bus_operator'
  | 'store'
  // Extended roles (existing in app)
  | 'creator'
  | 'nanny'
  | 'dispatch'
  | 'agency'
  | 'station'
  | 'ledger'
  | 'realtor'
  | 'owner';

export interface RoleEntry {
  collection: string;
  loginPath: string;
  signupPath: string | null;
  dashboardPath: string;
  label: string;
  allowSelfSignup: boolean;
}

export const ROLE_CONFIG: Record<EatalyftRole, RoleEntry> = {
  customer:     { collection: 'users',          loginPath: '/user/login',       signupPath: '/user/signup',       dashboardPath: '/user/dashboard',      label: 'Customer',      allowSelfSignup: true  },
  admin:        { collection: 'admins',          loginPath: '/admin/login',      signupPath: null,                 dashboardPath: '/admin/dashboard',     label: 'Admin',         allowSelfSignup: false },
  superadmin:   { collection: 'admins',          loginPath: '/admin/login',      signupPath: null,                 dashboardPath: '/admin/dashboard',     label: 'Super Admin',   allowSelfSignup: false },
  vendor:       { collection: 'vendors',         loginPath: '/vendor/login',     signupPath: '/vendor/signup',     dashboardPath: '/vendor/dashboard',    label: 'Vendor',        allowSelfSignup: true  },
  driver:       { collection: 'drivers',         loginPath: '/driver/login',     signupPath: '/driver/signup',     dashboardPath: '/driver/dashboard',    label: 'Driver',        allowSelfSignup: true  },
  agent:        { collection: 'agents',          loginPath: '/agent/login',      signupPath: '/agent/signup',      dashboardPath: '/agent/dashboard',     label: 'Delivery Agent',allowSelfSignup: true  },
  staff:        { collection: 'staff',           loginPath: '/staff/login',      signupPath: null,                 dashboardPath: '/staff/dashboard',     label: 'Staff',         allowSelfSignup: false },
  hotel:        { collection: 'hotels',          loginPath: '/hotel/login',      signupPath: '/hotel/signup',      dashboardPath: '/hotel/dashboard',     label: 'Hotel',         allowSelfSignup: true  },
  handyman:     { collection: 'handymen',        loginPath: '/handyman/login',   signupPath: '/handyman/signup',   dashboardPath: '/handyman/dashboard',  label: 'Handyman',      allowSelfSignup: true  },
  bus_operator: { collection: 'bus_operators',   loginPath: '/agency/login',     signupPath: '/agency/signup',     dashboardPath: '/agency/dashboard',    label: 'Bus Operator',  allowSelfSignup: true  },
  store:        { collection: 'vendors',         loginPath: '/vendor/login',     signupPath: '/vendor/signup',     dashboardPath: '/vendor/dashboard',    label: 'Store',         allowSelfSignup: true  },
  // Extended
  creator:      { collection: 'creators',        loginPath: '/creator/login',    signupPath: '/creator/signup',    dashboardPath: '/creator/dashboard',   label: 'Creator',       allowSelfSignup: true  },
  nanny:        { collection: 'nannies',         loginPath: '/nanny/login',      signupPath: '/nanny/signup',      dashboardPath: '/nanny/dashboard',     label: 'Caregiver',     allowSelfSignup: true  },
  dispatch:     { collection: 'dispatch',        loginPath: '/dispatch/login',   signupPath: null,  dashboardPath: '/dispatch/dashboard',  label: 'Dispatcher',    allowSelfSignup: false },
  agency:       { collection: 'agencies',        loginPath: '/agency/login',     signupPath: '/agency/signup',     dashboardPath: '/agency/dashboard',    label: 'Agency',        allowSelfSignup: true  },
  station:      { collection: 'sub_agents',      loginPath: '/station/login',    signupPath: null,                 dashboardPath: '/station/dashboard',   label: 'Station Agent', allowSelfSignup: false },
  ledger:       { collection: 'accountants',     loginPath: '/ledger/login',     signupPath: null,  dashboardPath: '/ledger/dashboard',    label: 'Accountant',    allowSelfSignup: false },
  realtor:      { collection: 'realtors',        loginPath: '/realtor/login',    signupPath: null,  dashboardPath: '/realtor/dashboard',  label: 'Realtor',       allowSelfSignup: false },
  owner:        { collection: 'realtors',        loginPath: '/realtor/login',    signupPath: null,  dashboardPath: '/realtor/dashboard',  label: 'Property Owner', allowSelfSignup: false },
};

export const VALID_EATALYFT_ROLES = Object.keys(ROLE_CONFIG) as EatalyftRole[];

export function getRoleConfig(role: string): RoleEntry | null {
  return ROLE_CONFIG[role as EatalyftRole] ?? null;
}

export function getDashboardForRole(role: string): string {
  return ROLE_CONFIG[role as EatalyftRole]?.dashboardPath ?? '/user/dashboard';
}

export function getLoginForRole(role: string): string {
  return ROLE_CONFIG[role as EatalyftRole]?.loginPath ?? '/user/login';
}

export function getCollectionForRole(role: string): string {
  return ROLE_CONFIG[role as EatalyftRole]?.collection ?? 'users';
}

export function isAdminRole(role: string): boolean {
  return ['admin', 'superadmin', 'super_admin', 'accountant', 'dispatch', 'support', 'ledger'].includes(role);
}

export function canSelfSignup(role: string): boolean {
  return ROLE_CONFIG[role as EatalyftRole]?.allowSelfSignup ?? false;
}

/**
 * Vendor business types — single source of truth for the unified vendor role.
 * The first step of `/vendor/signup` renders from this array; the vendor
 * dashboard adapts its management surface from the saved value; admin can
 * extend it without touching either form. Values are stable identifiers stored
 * on the vendor record (`business_type`); labels are display-only.
 */
export const VENDOR_BUSINESS_TYPES = [
  { value: 'restaurant', label: 'Food / Restaurant' },
  { value: 'ecommerce',  label: 'Ecommerce Store' },
  { value: 'pharmacy',   label: 'Pharmacy' },
  { value: 'grocery',    label: 'Grocery' },
  { value: 'hardware',   label: 'Hardware' },
] as const;

export type VendorBusinessType =
  (typeof VENDOR_BUSINESS_TYPES)[number]['value'];

/**
 * Legacy business_type values (pre-consolidation shop/store/vendor forms) map
 * to the canonical set above. Unknown values pass through unchanged so the
 * migration never destroys data it does not recognise.
 */
export function canonicalBusinessType(raw: unknown): string {
  const v = String(raw ?? '').trim().toLowerCase();
  switch (v) {
    case 'restaurant':
    case 'food':
    case 'fast_food':
    case 'bakery':
      return 'restaurant';
    case 'ecommerce':
    case 'e-commerce':
    case 'shop':
    case 'store':
    case 'retail':
      return 'ecommerce';
    case 'pharmacy':
      return 'pharmacy';
    case 'grocery':
    case 'supermarket':
      return 'grocery';
    case 'hardware':
      return 'hardware';
    default:
      return String(raw ?? '').trim() || 'ecommerce';
  }
}
