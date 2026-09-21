/**
 * @fileOverview EataLyft — Master Role Configuration
 * 
 * Defines every role in the system, its subdomain, paths, and branding.
 * Source of truth for middleware and frontend.
 */

export interface RoleConfig {
    key: string;                    // internal role key
    label: string;                  // display name
    subdomain: string | null;       // null = main domain
    login_path: string;             // full login URL path
    dashboard_path: string;         // post-login redirect
    signup_enabled: boolean;        // can new users self-register?
    invite_only: boolean;           // must be invited by admin?
    theme_color: string;            // brand color for this role's UI
    theme_accent: string;           // secondary accent color
    logo_icon: string;              // emoji or icon name
    permissions: string[];          // default permissions for this role
}

export const ROLE_REGISTRY: Record<string, RoleConfig> = {
    "user": {
        key: "user",
        label: "Customer",
        subdomain: null,
        login_path: "/user/login",
        dashboard_path: "/user/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#0F0F0F",
        theme_accent: "#FF3D00",
        logo_icon: "👤",
        permissions: ["ORDERS_PLACE", "ORDERS_TRACK", "ORDERS_HISTORY", "PROFILE_MANAGE", "WALLET_USE", "REVIEWS_CREATE"]
    },
    "vendor": {
        key: "vendor",
        label: "Vendor / Restaurant",
        subdomain: null,
        login_path: "/vendor/login",
        dashboard_path: "/vendor/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#0F1923",
        theme_accent: "#FF6B35",
        logo_icon: "🍽️",
        permissions: ["MENU_MANAGE", "ORDERS_VIEW", "ORDERS_UPDATE", "ANALYTICS_VIEW", "PROFILE_MANAGE", "WALLET_VIEW"]
    },
    "driver": {
        key: "driver",
        label: "Ride-Hailing Driver",
        subdomain: null,
        login_path: "/driver/login",
        dashboard_path: "/driver/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#0B1A0F",
        theme_accent: "#00E676",
        logo_icon: "🛵",
        permissions: ["RIDES_ACCEPT", "RIDES_PICKUP", "RIDES_DROP", "LOCATION_SHARE", "EARNINGS_VIEW", "PROFILE_MANAGE"]
    },
    "agent": {
        key: "agent",
        label: "Delivery Agent",
        subdomain: null,
        login_path: "/agent/login",
        dashboard_path: "/agent/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#110D1F",
        theme_accent: "#B388FF",
        logo_icon: "📦",
        permissions: ["ORDERS_ACCEPT", "ORDERS_PICKUP", "ORDERS_DELIVER", "LOCATION_SHARE", "EARNINGS_VIEW", "PROFILE_MANAGE"]
    },
    "realtor": {
        key: "realtor",
        label: "Realtor",
        subdomain: null,
        login_path: "/realtor/login",
        dashboard_path: "/realtor/dashboard",
        signup_enabled: false,
        invite_only: false,
        theme_color: "#07120D",
        theme_accent: "#10B981",
        logo_icon: "🏠",
        permissions: ["LISTINGS_CREATE", "LISTINGS_MANAGE", "INQUIRIES_REPLY", "VIEWINGS_MANAGE", "PROFILE_MANAGE", "REVIEWS_VIEW"]
    },
    "creator": {
        key: "creator",
        label: "Content Creator",
        subdomain: null,
        login_path: "/creator/login",
        dashboard_path: "/creator/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#12080F",
        theme_accent: "#FF4081",
        logo_icon: "🎥",
        permissions: ["CONTENT_CREATE", "CONTENT_PUBLISH", "ANALYTICS_VIEW", "EARNINGS_VIEW", "PROFILE_MANAGE"]
    },
    "handyman": {
        key: "handyman",
        label: "Handyman",
        subdomain: null,
        login_path: "/handyman/login",
        dashboard_path: "/handyman/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#0F1108",
        theme_accent: "#C6FF00",
        logo_icon: "🔧",
        permissions: ["JOBS_VIEW", "JOBS_ACCEPT", "JOBS_COMPLETE", "PROFILE_MANAGE", "EARNINGS_VIEW", "REVIEWS_VIEW"]
    },
    "dispatch": {
        key: "dispatch",
        label: "Dispatch / Logistics",
        subdomain: null,
        login_path: "/dispatch/login",
        dashboard_path: "/dispatch/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#0B1A0F",
        theme_accent: "#00E676",
        logo_icon: "📡",
        permissions: ["ORDERS_ACCEPT", "ORDERS_PICKUP", "ORDERS_DELIVER", "LOCATION_SHARE", "EARNINGS_VIEW", "PROFILE_MANAGE"]
    },
    "ledger": {
        key: "ledger",
        label: "Accountant / Ledger",
        subdomain: null,
        login_path: "/ledger/login",
        dashboard_path: "/ledger/dashboard",
        signup_enabled: false,
        invite_only: true,
        theme_color: "#0D1611",
        theme_accent: "#69F0AE",
        logo_icon: "📊",
        permissions: ["FINANCES_VIEW", "FINANCES_EXPORT", "INVOICES_VIEW", "INVOICES_CREATE", "PAYROLL_VIEW", "REPORTS_FULL"]
    },
    "admin": {
        key: "admin",
        label: "Administrator",
        subdomain: null,
        login_path: "/admin/login",
        dashboard_path: "/admin/dashboard",
        signup_enabled: false,
        invite_only: true,
        theme_color: "#0A0E1A",
        theme_accent: "#00D4FF",
        logo_icon: "⚡",
        permissions: ["*"]
    },
    "nanny": {
        key: "nanny",
        label: "Nanny / Childcare",
        subdomain: null,
        login_path: "/nanny/login",
        dashboard_path: "/nanny/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#0F080C",
        theme_accent: "#F48FB1",
        logo_icon: "👶",
        permissions: ["BOOKINGS_VIEW", "BOOKINGS_ACCEPT", "PROFILE_MANAGE", "SCHEDULE_MANAGE", "EARNINGS_VIEW"]
    },
    "cleaner": {
        key: "cleaner",
        label: "Cleaner",
        subdomain: null,
        login_path: "/cleaner/login",
        dashboard_path: "/cleaner/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#080F0F",
        theme_accent: "#80DEEA",
        logo_icon: "🧹",
        permissions: ["JOBS_VIEW", "JOBS_ACCEPT", "JOBS_COMPLETE", "PROFILE_MANAGE", "EARNINGS_VIEW"]
    },
    "hotel": {
        key: "hotel",
        label: "Hotel / Accommodation",
        subdomain: null,
        login_path: "/hotel/login",
        dashboard_path: "/hotel/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#08100F",
        theme_accent: "#FFCA28",
        logo_icon: "🏨",
        permissions: ["ROOMS_MANAGE", "BOOKINGS_VIEW", "BOOKINGS_MANAGE", "GUESTS_VIEW", "ANALYTICS_VIEW", "WALLET_VIEW"]
    },
    "agency": {
        key: "agency",
        label: "Travel / Agency",
        subdomain: null,
        login_path: "/agency/login",
        dashboard_path: "/agency/dashboard",
        signup_enabled: true,
        invite_only: false,
        theme_color: "#0D0A1F",
        theme_accent: "#7C4DFF",
        logo_icon: "🏢",
        permissions: ["STAFF_MANAGE", "TRIPS_MANAGE", "FLEET_MANAGE", "WALLET_VIEW", "REPORTS_VIEW"]
    },
    "sub_agent": {
        key: "sub_agent",
        label: "Station / Sub-Agent",
        subdomain: null,
        login_path: "/station/login",
        dashboard_path: "/station/dashboard",
        signup_enabled: false,
        invite_only: true,
        theme_color: "#0D0A1F",
        theme_accent: "#7C4DFF",
        logo_icon: "🚉",
        permissions: ["BOOKINGS_VIEW", "BOOKINGS_CREATE", "TRIPS_VIEW", "WALLET_VIEW"]
    },
};



export function getRoleBySubdomain(subdomain: string | null): RoleConfig | null {
    if (!subdomain) {
        return ROLE_REGISTRY["user"];
    }
    for (const role of Object.values(ROLE_REGISTRY)) {
        if (role.subdomain === subdomain) {
            return role;
        }
    }
    return null;
}

export function getRoleByKey(key: string): RoleConfig | null {
    return ROLE_REGISTRY[key] || null;
}
