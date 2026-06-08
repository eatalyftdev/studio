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
  superadmin:  '/admin/dashboard',
  admin:       '/admin/dashboard',
  dispatch:    '/admin/dispatch/dashboard',
  accountant:  '/admin/dashboard',
  vendor:      '/vendor/dashboard',
  driver:      '/driver/dashboard',
  agent:       '/agent/dashboard',
  influencer:  '/influencer/dashboard',
  customer:    '/user/dashboard',
}

export const ROLE_LOGIN: Record<string, string> = {
  superadmin:  '/admin/login',
  admin:       '/admin/login',
  dispatch:    '/admin/dispatch/login',
  accountant:  '/admin/login',
  vendor:      '/vendor/login',
  driver:      '/driver/login',
  agent:       '/agent/login',
  influencer:  '/influencer/login',
  customer:    '/login',
}

export const LOGIN_ALLOWED_ROLES: Record<string, string[]> = {
  '/admin/login':          ['superadmin', 'admin', 'accountant'],
  '/admin/dispatch/login': ['dispatch', 'superadmin'],
  '/vendor/login':         ['vendor'],
  '/driver/login':         ['driver'],
  '/agent/login':          ['agent'],
  '/influencer/login':     ['influencer'],
  '/login':                ['customer'],
}

export const PROTECTED_PREFIXES = [
  '/admin',
  '/vendor',
  '/driver',
  '/agent',
  '/influencer',
  '/user',
  '/accountant',
]

export const ALL_LOGIN_PAGES = Object.values(ROLE_LOGIN)

export const ADMIN_ROLES: AppRole[] = [
  'superadmin', 'admin', 'dispatch', 'accountant',
]

export function getDashboard(role: string): string {
  return ROLE_DASHBOARD[role] ?? '/user/dashboard'
}

export function getLoginPage(role: string): string {
  return ROLE_LOGIN[role] ?? '/login'
}

export function getLoginForPath(pathname: string): string {
  if (pathname.startsWith('/admin/dispatch')) return '/admin/dispatch/login'
  if (pathname.startsWith('/admin'))          return '/admin/login'
  if (pathname.startsWith('/vendor'))         return '/vendor/login'
  if (pathname.startsWith('/driver'))         return '/driver/login'
  if (pathname.startsWith('/agent'))          return '/agent/login'
  if (pathname.startsWith('/influencer'))     return '/influencer/login'
  return '/login'
}

// Backward-compat aliases used by existing code
export const getDashboardForRole = getDashboard
export const getLoginForRole     = getLoginPage
