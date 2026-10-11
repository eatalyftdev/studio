export type AppRole =
  | 'superadmin'
  | 'admin'
  | 'dispatch'
  | 'accountant'
  | 'vendor'
  | 'driver'
  | 'agent'
  | 'influencer'
  | 'customer'

export const ROLE_DASHBOARD: Record<string, string> = {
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
  realtor:        '/realtor/dashboard',
  owner:          '/realtor/dashboard',
}

export const ROLE_LOGIN: Record<string, string> = {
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
  realtor:        '/realtor/login',
  owner:          '/realtor/login',
}

export const LOGIN_ALLOWED_ROLES: Record<string, string[]> = {
  '/admin/login':     ['superadmin', 'admin', 'accountant'],
  '/dispatch/login':  ['dispatch', 'superadmin'],
  '/vendor/login':    ['vendor'],
  '/driver/login':    ['driver'],
  '/agent/login':     ['agent'],
  '/influencer/login':['influencer', 'creator'],
  '/creator/login':   ['creator', 'influencer'],
  '/handyman/login':  ['handyman'],
  '/nanny/login':     ['nanny'],
  '/hotel/login':     ['hotel', 'hotel_manager'],
  '/agency/login':    ['agency', 'agency_manager'],
  '/station/login':   ['sub_agent'],
  '/ledger/login':    ['ledger', 'accountant'],
  '/login':           ['customer'],
  '/realtor/login':   ['realtor', 'owner'],
}

export const PROTECTED_PREFIXES = [
  '/admin', '/vendor', '/driver', '/agent',
  '/influencer', '/creator', '/user',
  '/handyman', '/nanny', '/hotel', '/agency', '/station', '/ledger', '/dispatch',
  '/realtor',
]

export const ALL_LOGIN_PAGES = [...new Set(Object.values(ROLE_LOGIN))]

export const ADMIN_ROLES: AppRole[] = [
  'superadmin', 'admin',
]

export function getDashboard(role: string): string {
  return ROLE_DASHBOARD[role] ?? '/user/dashboard'
}

export function getLoginPage(role: string): string {
  return ROLE_LOGIN[role] ?? '/login'
}

export function getLoginForPath(pathname: string): string {
  if (pathname.startsWith('/admin'))     return '/admin/login'
  if (pathname.startsWith('/vendor'))    return '/vendor/login'
  if (pathname.startsWith('/driver'))    return '/driver/login'
  if (pathname.startsWith('/agent'))     return '/agent/login'
  if (pathname.startsWith('/influencer')) return '/influencer/login'
  if (pathname.startsWith('/creator'))   return '/creator/login'
  if (pathname.startsWith('/handyman'))  return '/handyman/login'
  if (pathname.startsWith('/nanny'))     return '/nanny/login'
  if (pathname.startsWith('/hotel'))     return '/hotel/login'
  if (pathname.startsWith('/agency'))    return '/agency/login'
  if (pathname.startsWith('/station'))   return '/station/login'
  if (pathname.startsWith('/ledger'))    return '/ledger/login'
  if (pathname.startsWith('/dispatch'))  return '/dispatch/login'
  if (pathname.startsWith('/realtor'))   return '/realtor/login'
  return '/login'
}

// Backward-compat aliases used by existing code
export const getDashboardForRole = getDashboard
export const getLoginForRole     = getLoginPage
