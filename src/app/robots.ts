import { MetadataRoute } from 'next';

/**
 * @fileOverview EataLyft Horizon — Robots.txt Generator
 *
 * Strategy:
 *  ✅ Index ALL public, login, signup, and service pages
 *  ✅ Index role-specific login/signup pages (driver, vendor, agent, agency,
 *     handyman, nanny, hotel, influencer, dispatch)
 *  ✅ Index provider portfolio pages (handyman, nanny)
 *  ❌ Block: /admin/*, /dispatch/*, /ledger/* (internal operations only)
 *  ❌ Block: role dashboards, wallets, chat, API, and sensitive user routes
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',

        // ── Everything is allowed by default via '/' ──
        // We only need to explicitly allow the paths that fall under
        // otherwise-disallowed prefixes (e.g., login/signup inside /driver, /vendor, etc.)
        allow: [
          '/',
          // Core public pages
          '/ride',
          '/food',
          '/food/',
          '/parcel',
          '/bus',
          '/handyman',
          '/handyman/',
          '/nanny',
          '/nanny/',
          '/travel',
          '/hotels',
          '/services',
          '/services/',
          '/blog',
          '/blog/',
          '/track',
          '/contact',
          '/faq',
          '/terms',
          '/privacy',
          '/cookie-policy',
          '/launch',
          '/status',
          // Auth pages
          '/login',
          '/login/',
          '/signup',
          '/signup/',
          '/forgot-password',
          '/verify-email',
          // Driver role — login & signup only
          '/driver/login',
          '/driver/signup',
          // Vendor / Restaurant role — login & signup only
          '/vendor/login',
          '/vendor/signup',
          // Delivery Agent role — login only (signup at /signup/delivery)
          '/agent/login',
          // Signup flows for all roles
          '/signup/driver',
          '/signup/driver/register',
          '/signup/vendor',
          '/signup/agency',
          '/signup/agency/login',
          '/signup/handyman',
          '/signup/nanny',
          '/signup/hotel',
          '/signup/delivery',
          '/signup/delivery/login',
          '/signup/delivery/register',
          '/signup/influencer',
        
          // Role login pages under /login/*
          '/login/handyman',
          '/login/nanny',
          '/login/hotel',
          // Provider public portfolio pages
          '/handyman/[proId]/portfolio',
          '/nanny/[proId]/portfolio',
        ],

        disallow: [
          // ── Internal admin operations ──────────────────────────────────
          '/admin/',
          '/dispatch/',
          '/ledger/',
          // ── API routes ─────────────────────────────────────────────────
          '/api/',
          '/_next/',
          '/static/',
          // ── Private role dashboards & internal pages ───────────────────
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
          '/realty',
          '/accountants',
        ],
      },

      {
        // GPTBot — allow public marketing & service content, block internal routes
        userAgent: 'GPTBot',
        allow: [
          '/', '/ride', '/food', '/parcel', '/bus', '/handyman', '/nanny',
          '/travel', '/hotels', '/services', '/services/', '/blog', '/blog/',
          '/contact', '/faq', '/launch',
          '/driver/signup', '/vendor/signup', '/signup/',
        ],
        disallow: [
          '/api/', '/admin/', '/dispatch/', '/ledger/',
          '/dashboard', '/chat/', '/wallet', '/checkout/', '/settle/',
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
