export type Role =
  | 'user'
  | 'vendor'
  | 'driver'
  | 'agent'
  | 'creator'
  | 'handyman'
  | 'nanny'
  | 'hotel'
  | 'dispatch'
  | 'ledger'
  | 'admin'
  | 'shop'
  | 'realtor'
  | 'owner';

export const VALID_ROLES: Role[] = [
  'user', 'vendor', 'driver', 'agent', 'creator',
  'handyman', 'nanny', 'hotel', 'dispatch', 'ledger', 'admin', 'shop',
  'realtor', 'owner',
];

export const ROLE_META: Record<Role, {
  label: string;
  description: string;
  accent: string;
  accentHover: string;
  bg: string;
  icon: string;
  tagline: string;
  features: string[];
  redirectAfterSignup: string;
  defaultStatus: 'active' | 'pending';
}> = {
  user: {
    label: 'Customer',
    description: 'Order food, rides & more',
    accent: '#FF3D00',
    accentHover: '#E53600',
    bg: '#0F0F0F',
    icon: '👤',
    tagline: 'Order food, services, and more.',
    features: ['Fast Delivery', 'Trusted Partners', 'Secure Payments'],
    redirectAfterSignup: '/user/dashboard',
    defaultStatus: 'active',
  },
  vendor: {
    label: 'Vendor',
    description: 'List your restaurant or shop',
    accent: '#FF6B35',
    accentHover: '#E55F00',
    bg: '#0F1923',
    icon: '🍽️',
    tagline: 'Manage your menu, orders, and revenue.',
    features: ['Menu Editor', 'Order Management', 'Earnings Dashboard'],
    redirectAfterSignup: '/vendor/onboarding',
    defaultStatus: 'pending',
  },
  driver: {
    label: 'Driver',
    description: 'Deliver orders & rides',
    accent: '#00E676',
    accentHover: '#00C864',
    bg: '#0B1A0F',
    icon: '🛵',
    tagline: 'Accept ride requests and transport passengers.',
    features: ['Passenger Navigation', 'Instant Payouts', 'Flexible Hours'],
    redirectAfterSignup: '/driver/onboarding',
    defaultStatus: 'pending',
  },
  agent: {
    label: 'Delivery Agent',
    description: 'Field support & logistics',
    accent: '#B388FF',
    accentHover: '#9C5FF0',
    bg: '#110D1F',
    icon: '📦',
    tagline: 'Deliver food orders and handle high-priority parcels.',
    features: ['Food & Parcel Delivery', 'Route Optimization', 'Earnings Tracker'],
    redirectAfterSignup: '/agent/onboarding',
    defaultStatus: 'pending',
  },
  creator: {
    label: 'Creator',
    description: 'Earn by referring customers',
    accent: '#FF4081',
    accentHover: '#E5306F',
    bg: '#12080F',
    icon: '🎥',
    tagline: 'Create content and grow your audience.',
    features: ['Referral Earnings', 'Analytics Dashboard', 'Creator Perks'],
    redirectAfterSignup: '/creator/dashboard',
    defaultStatus: 'active',
  },
  handyman: {
    label: 'Handyman',
    description: 'Offer home & repair services',
    accent: '#C6FF00',
    accentHover: '#AADB00',
    bg: '#0F1108',
    icon: '🔧',
    tagline: 'Find jobs, manage bookings, get paid.',
    features: ['Job Matching', 'Booking Management', 'Instant Payouts'],
    redirectAfterSignup: '/handyman/onboarding',
    defaultStatus: 'pending',
  },
  nanny: {
    label: 'Caregiver',
    description: 'Offer nanny & home care services',
    accent: '#ec4899',
    accentHover: '#db2777',
    bg: '#1a0f14',
    icon: '👶',
    tagline: 'Connect with families who need you.',
    features: ['Safe Booking System', 'Profile Verification', 'Flexible Hours'],
    redirectAfterSignup: '/nanny/dashboard',
    defaultStatus: 'pending',
  },
  hotel: {
    label: 'Hotel',
    description: 'Manage your hotel or guesthouse',
    accent: '#a855f7',
    accentHover: '#9333ea',
    bg: '#0f0a1a',
    icon: '🏨',
    tagline: 'Manage rooms and grow your business.',
    features: ['Booking Management', 'Revenue Dashboard', 'Guest Insights'],
    redirectAfterSignup: '/hotel/dashboard',
    defaultStatus: 'pending',
  },
  dispatch: {
    label: 'Dispatcher',
    description: 'Manage operations & routing',
    accent: '#00E676',
    accentHover: '#00C864',
    bg: '#0B1A0F',
    icon: '📡',
    tagline: 'Oversee logistics and rider fleet.',
    features: ['Live Fleet View', 'Assignment Tools', 'Performance Metrics'],
    redirectAfterSignup: '/dispatch/dashboard',
    defaultStatus: 'pending',
  },
  ledger: {
    label: 'Accountant',
    description: 'Finance & ledger management',
    accent: '#69F0AE',
    accentHover: '#4DD99A',
    bg: '#0D1611',
    icon: '📊',
    tagline: 'Full financial visibility and reporting.',
    features: ['Tax Reporting', 'Payroll Processing', 'Audit Logs'],
    redirectAfterSignup: '/ledger/dashboard',
    defaultStatus: 'pending',
  },
  admin: {
    label: 'Admin',
    description: 'Platform administration',
    accent: '#00D4FF',
    accentHover: '#00BADE',
    bg: '#0A0E1A',
    icon: '⚡',
    tagline: 'Full system control at your command.',
    features: ['System Analytics', 'User Management', 'Revenue Control'],
    redirectAfterSignup: '/admin/dashboard',
    defaultStatus: 'pending',
  },
  shop: {
    label: 'Shop Owner',
    description: 'Sell products on Esse Shop',
    accent: '#E31E24',
    accentHover: '#C41920',
    bg: '#0F0808',
    icon: '🛍️',
    tagline: 'Launch your online shop and reach thousands of customers.',
      features: ['Product Catalog', 'Order Management', 'EataPay Wallet'],
      redirectAfterSignup: '/vendor/dashboard',
    defaultStatus: 'pending',
  },
  realtor: {
    label: 'Realtor',
    description: 'List properties & close deals',
    accent: '#10B981',
    accentHover: '#059669',
    bg: '#07120D',
    icon: '🏠',
    tagline: 'Publish listings, host viewings, earn trust.',
    features: ['Listing Manager', 'Inquiry Inbox', 'Verified Badge'],
    redirectAfterSignup: '/realtor/dashboard',
    defaultStatus: 'pending',
  },
  owner: {
    label: 'Property Owner',
    description: 'List your own properties',
    accent: '#10B981',
    accentHover: '#059669',
    bg: '#07120D',
    icon: '🏠',
    tagline: 'Publish listings and manage inquiries.',
    features: ['Listing Manager', 'Inquiry Inbox', 'Verified Badge'],
    redirectAfterSignup: '/realtor/dashboard',
    defaultStatus: 'pending',
  },
};

export type FieldDef = {
  name: string;
  label: string;
  type: 'text' | 'tel' | 'email' | 'select' | 'textarea' | 'password' | 'number';
  placeholder?: string;
  options?: string[];
  required?: boolean;
  hint?: string;
};

export const ROLE_FIELDS: Record<Role, FieldDef[]> = {
  user: [],

  vendor: [
    { name: 'business_name', label: 'Business Name',    type: 'text',   placeholder: 'Mama Africa Kitchen',  required: true },
    { name: 'business_type', label: 'Business Type',    type: 'select', options: ['Restaurant','Grocery','Pharmacy','Electronics','Fashion','Other'], required: true },
    { name: 'address',       label: 'Business Address', type: 'text',   placeholder: 'Akwa, Douala',          required: true },
    { name: 'city',          label: 'City',             type: 'text',   placeholder: 'Douala',                required: true },
    { name: 'description',   label: 'Description',      type: 'textarea', placeholder: 'Tell customers about your business…' },
  ],

  driver: [
    { name: 'vehicle_type',  label: 'Vehicle Type',       type: 'select', options: ['Motorcycle','Car','Van','Truck'], required: true },
    { name: 'vehicle_plate', label: 'Plate Number',        type: 'text',   placeholder: 'LT 1234 A',    required: true },
    { name: 'vehicle_make',  label: 'Vehicle Make/Model',  type: 'text',   placeholder: 'Toyota Corolla' },
    { name: 'id_number',     label: 'National ID Number',  type: 'text',   placeholder: '',              required: true, hint: 'Used for identity verification only' },
    { name: 'city',          label: 'Operating City',      type: 'text',   placeholder: 'Douala',        required: true },
  ],

  agent: [
    { name: 'station',   label: 'Station / Base',      type: 'text', placeholder: 'Bonanjo Station', required: true },
    { name: 'city',      label: 'City',                type: 'text', placeholder: 'Douala',           required: true },
    { name: 'id_number', label: 'National ID Number',  type: 'text', placeholder: '',                 required: true, hint: 'Used for identity verification only' },
  ],

  creator: [
    { name: 'username',      label: 'Creator Username', type: 'text',   placeholder: '@yourhandle',  required: true },
    { name: 'platform',      label: 'Main Platform',    type: 'select', options: ['Instagram','TikTok','YouTube','Facebook','Twitter','Other'], required: true },
    { name: 'audience_size', label: 'Audience Size',    type: 'select', options: ['Under 1K','1K–10K','10K–100K','100K+'] },
    { name: 'referral_code', label: 'Referral Code (optional)', type: 'text', placeholder: 'EARN20', hint: 'Leave blank to auto-generate one' },
  ],

  handyman: [
    { name: 'services',      label: 'Primary Service',      type: 'select', options: ['Plumbing','Electrical','Carpentry','Painting','Cleaning','AC Repair','Security','General'], required: true },
    { name: 'experience_yrs',label: 'Years of Experience',  type: 'number', placeholder: '3',    required: true },
    { name: 'rate_per_hour', label: 'Rate per Hour (XAF)',  type: 'number', placeholder: '5000', required: true },
    { name: 'city',          label: 'Operating City',       type: 'text',   placeholder: 'Douala', required: true },
  ],

  nanny: [
    { name: 'service_type',  label: 'Service Type',         type: 'select', options: ['Nanny / Childcare','Housemaid / Cleaner','Personal Cook','Elderly Care','Babysitter'], required: true },
    { name: 'rate_per_hour', label: 'Hourly Rate (XAF)',     type: 'number', placeholder: '1500', required: true },
    { name: 'city',          label: 'City',                  type: 'text',   placeholder: 'Douala', required: true },
  ],

  hotel: [
    { name: 'hotel_name',     label: 'Hotel / Property Name', type: 'text',   placeholder: 'Grand Hotel Douala', required: true },
    { name: 'hotel_category', label: 'Category',              type: 'select', options: ['Budget (1★)','Economy (2★)','Standard (3★)','Superior (4★)','Luxury (5★)','Guesthouse','Serviced Apartment'], required: true },
    { name: 'total_rooms',    label: 'Total Rooms',           type: 'number', placeholder: '10', required: true },
    { name: 'address',        label: 'Address',               type: 'text',   placeholder: 'Street, Neighborhood', required: true },
    { name: 'city',           label: 'City',                  type: 'text',   placeholder: 'Douala', required: true },
  ],

  dispatch: [
    { name: 'employee_id', label: 'Employee ID',   type: 'text',   placeholder: 'EAT-DISP-001', hint: 'Provided by EataLyft operations team' },
    { name: 'department',  label: 'Department',    type: 'select', options: ['Logistics','Customer Ops','Fleet','Support'], required: true },
  ],

  ledger: [
    { name: 'employee_id', label: 'Employee ID',   type: 'text',   placeholder: 'EAT-FIN-001', hint: 'Provided by EataLyft finance team' },
    { name: 'department',  label: 'Department',    type: 'select', options: ['Accounts Payable','Accounts Receivable','Payroll','Audit'], required: true },
  ],

  admin: [
    { name: 'admin_code', label: 'Admin Access Code', type: 'password', placeholder: '••••••••', required: true, hint: 'Provided by platform owner' },
    { name: 'department', label: 'Department',        type: 'select',   options: ['Engineering','Operations','Finance','Support','Marketing'], required: true },
  ],
  shop: [
    { name: 'shop_name',   label: 'Shop Name',   type: 'text',   placeholder: 'Esse Boutique',                                                                      required: true },
    { name: 'shop_type',   label: 'Shop Type',   type: 'select', options: ['Fashion','Electronics','Grocery','Pharmacy','Beauty','Home Decor','Books','Other'],       required: true },
    { name: 'address',     label: 'Address',     type: 'text',   placeholder: 'Akwa, Douala',                                                                        required: true },
    { name: 'city',        label: 'City',        type: 'text',   placeholder: 'Douala',                                                                              required: true },
    { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Tell customers what makes your shop special…' },
  ],
  realtor: [
    { name: 'agency_name', label: 'Agency Name', type: 'text', placeholder: 'Dunamis Realty', required: true },
    { name: 'phone',       label: 'Business Phone (E.164)', type: 'tel', placeholder: '+2376XXXXXXXX', required: true },
    { name: 'city',        label: 'Operating City', type: 'text', placeholder: 'Douala', required: true },
    { name: 'bio',         label: 'Bio', type: 'textarea', placeholder: 'Trusted realtor…' },
  ],
  owner: [
    { name: 'phone', label: 'Contact Phone (E.164)', type: 'tel', placeholder: '+2376XXXXXXXX', required: true },
    { name: 'city',  label: 'City', type: 'text', placeholder: 'Douala', required: true },
  ],
};

export function generateReferralCode(name: string): string {
  const base = name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${base}${suffix}`;
}

// ── Auth routing — single source of truth for middleware + login hooks ────────

export type AppRole =
  | 'superadmin' | 'admin' | 'dispatch' | 'accountant'
  | 'vendor' | 'driver' | 'agent'
  | 'influencer' | 'creator'
  | 'handyman' | 'nanny' | 'hotel' | 'hotel_manager'
  | 'agency' | 'agency_manager' | 'sub_agent'
  | 'ledger' | 'customer' | 'realtor' | 'owner'

// Where each role lands after login
export const ROLE_DASHBOARD: Record<AppRole | string, string> = {
  superadmin:     '/admin/dashboard',
  admin:          '/admin/dashboard',
  dispatch:       '/dispatch/dashboard',
  accountant:     '/ledger/dashboard',
  vendor:         '/vendor/dashboard',
  driver:         '/driver/dashboard',
  agent:          '/agent/dashboard',
  influencer:     '/creator/dashboard',
  creator:        '/creator/dashboard',
  handyman:       '/handyman/dashboard',
  nanny:          '/nanny/dashboard',
  hotel:          '/hotel/dashboard',
  hotel_manager:  '/hotel/dashboard',
  agency:         '/agency/dashboard',
  agency_manager: '/agency/dashboard',
  sub_agent:      '/station/dashboard',
  ledger:         '/ledger/dashboard',
  customer:       '/user/dashboard',
  shop:           '/vendor/dashboard',
  realtor:        '/realtor/dashboard',
  owner:          '/realtor/dashboard',
}

// Which login page each role uses
export const ROLE_LOGIN: Record<AppRole | string, string> = {
  superadmin:     '/admin/login',
  admin:          '/admin/login',
  dispatch:       '/dispatch/login',
  accountant:     '/ledger/login',
  vendor:         '/vendor/login',
  driver:         '/driver/login',
  agent:          '/agent/login',
  influencer:     '/creator/login',
  creator:        '/creator/login',
  handyman:       '/handyman/login',
  nanny:          '/nanny/login',
  hotel:          '/hotel/login',
  hotel_manager:  '/hotel/login',
  agency:         '/agency/login',
  agency_manager: '/agency/login',
  sub_agent:      '/station/login',
  ledger:         '/ledger/login',
  customer:       '/user/login',
  shop:           '/vendor/login',
  realtor:        '/realtor/login',
  owner:          '/realtor/login',
}

// Route prefixes that require authentication
export const AUTH_PROTECTED_PREFIXES = [
  '/admin',
  '/vendor',
  '/driver',
  '/agent',
  '/influencer',
  '/user',
  '/creator',
  '/handyman',
  '/nanny',
  '/hotel',
  '/agency',
  '/station',
  '/ledger',
  '/dispatch',
  '/shop',
  '/realtor',
]

// All login pages (used by middleware)
export const ALL_LOGIN_PAGES: string[] = [
  ...new Set(Object.values(ROLE_LOGIN)),
]

export const ADMIN_ROLES: AppRole[] = [
  'superadmin', 'admin',
]

export function getDashboardForRole(role: string): string {
  return ROLE_DASHBOARD[role] ?? '/user/dashboard'
}

export function getLoginForRole(role: string): string {
  return ROLE_LOGIN[role] ?? '/login'
}

export function getLoginForPath(path: string): string {
  if (path.startsWith('/admin'))     return '/admin/login'
  if (path.startsWith('/vendor'))    return '/vendor/login'
  if (path.startsWith('/driver'))    return '/driver/login'
  if (path.startsWith('/agent'))     return '/agent/login'
  if (path.startsWith('/influencer')) return '/creator/login'
  if (path.startsWith('/creator'))   return '/creator/login'
  if (path.startsWith('/handyman'))  return '/handyman/login'
  if (path.startsWith('/nanny'))     return '/nanny/login'
  if (path.startsWith('/hotel'))     return '/hotel/login'
  if (path.startsWith('/agency'))    return '/agency/login'
  if (path.startsWith('/station'))   return '/station/login'
  if (path.startsWith('/ledger'))    return '/ledger/login'
  if (path.startsWith('/dispatch'))  return '/dispatch/login'
  if (path.startsWith('/shop'))      return '/vendor/login'
  if (path.startsWith('/realtor'))   return '/realtor/login'
  return '/user/login'
}

// ── Aliases for instruction-spec compatibility ────────────────────────────────
export const PROTECTED_PREFIXES = AUTH_PROTECTED_PREFIXES
export const LOGIN_PAGES        = ALL_LOGIN_PAGES

export function getDashboard(role: string): string {
  return getDashboardForRole(role)
}

export function getLoginPage(role: string): string {
  return getLoginForRole(role)
}
