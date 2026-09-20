import { MetadataRoute } from 'next';

/**
 * @fileOverview EataLyft — robots.txt Generator
 *
 * Strategy:
 *  ✅ Index ALL public marketing, service, and legal pages ('/')
 *  ✅ Index provider portfolio pages (handyman, nanny)
 *  ❌ Disallow: /admin/*, /dispatch/*, /ledger/* (internal operations)
 *  ❌ Disallow: role dashboards, wallets, chat, API, and sensitive user routes
 *  ❌ Disallow: all auth pages (login, signup, OTP, forgot-password, verify-email)
 *               — these must be noindexed per SEO policy, not indexed
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/'],
        disallow: [
          // ── Internal admin operations ──────────────────────────────────
          '/admin/',
          '/dispatch/',
          '/ledger/',
          // ── API & internals ─────────────────────────────────────────────
          '/api/',
          '/_next/',
          '/static/',
          // ── User account & auth (noindex-policy) ────────────────────────
          '/user/',
          '/auth/',
          '/forgot-password',
          '/verify-email',
          '/login',
          '/signup',
          // ── Role dashboards & private panels ─────────────────────────────
          '/driver/dashboard',
          '/driver/history',
          '/driver/map',
          '/driver/pending',
          '/driver/wallet',
          '/driver/profile',
          '/driver/ride/',
          '/vendor/dashboard',
          '/vendor/menu',
          '/vendor/orders',
          '/vendor/payouts',
          '/vendor/reports/',
          '/vendor/reviews',
          '/vendor/wallet',
          '/vendor/profile',
          '/agent/dashboard',
          '/agent/orders',
          '/agent/history',
          '/agent/payouts',
          '/agent/wallet',
          '/agent/profile',
          '/agent/delivery/',
          '/agent/ride/',
          '/agency/dashboard',
          '/agency/fleet',
          '/agency/trips',
          '/agency/hubs',
          '/agency/insights',
          '/agency/intelligence',
          '/agency/wallet',
          '/agency/profile',
          '/agency/scan',
          '/handyman/dashboard',
          '/handyman/chats',
          '/handyman/history',
          '/handyman/mission/',
          '/handyman/wallet',
          '/handyman/profile',
          '/nanny/dashboard',
          '/nanny/chats',
          '/nanny/history',
          '/nanny/mission/',
          '/nanny/insights',
          '/nanny/wallet',
          '/nanny/profile',
          '/hotel/dashboard',
          '/hotel/bookings',
          '/hotel/rooms',
          '/hotel/reviews',
          '/hotel/wallet',
          '/hotel/profile',
          '/influencer/dashboard',
          '/influencer/insights',
          '/influencer/wallet',
          '/influencer/profile',
          '/creator/',
          '/station/',
          // ── Private user routes ────────────────────────────────────────
          '/dashboard',
          '/profile/',
          '/chat/',
          '/checkout/',
          '/settle/',
          '/wallet',
          '/notifications',
          '/payout/',
          '/scan',
          '/history/',
          '/cart',
          '/app-entry',
          '/verify/',
          '/trips/',
          '/shop/',
          '/canceled/',
          // ── Transactional/dynamic tracking pages ────────────────────────
          '/track/',
          '/food/track/',
        ],
      },

      {
        // GPTBot — allow public marketing & service content, block internal routes
        userAgent: 'GPTBot',
        allow: [
          '/', '/about', '/gallery', '/ride', '/food', '/parcel', '/bus', '/handyman', '/nanny',
          '/travel', '/hotels', '/services', '/services/', '/blog', '/blog/',
          '/contact', '/faq', '/launch', '/payments', '/gift-cards', '/esim', '/games',
          '/offers', '/status', '/realty',
        ],
        disallow: [
          '/api/', '/admin/', '/dispatch/', '/ledger/',
          '/dashboard', '/chat/', '/wallet', '/checkout/', '/settle/',
          '/user/', '/auth/', '/login', '/signup',
        ],
      },

      {
        // CCBot — block content scraping entirely
        userAgent: 'CCBot',
        disallow: ['/'],
      },

      {
        // Googlebot-Image — allow all public images
        userAgent: 'Googlebot-Image',
        allow: ['/'],
        disallow: ['/admin/', '/dispatch/', '/ledger/', '/api/'],
      },
    ],
    sitemap: 'https://eatalyft.cm/sitemap.xml',
    host: 'https://eatalyft.cm',
  };
}