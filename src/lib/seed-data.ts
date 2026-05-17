import { Timestamp } from "firebase/firestore";
import { addDays } from "date-fns";

// Using a static reference for seeding, but components should rely on serverTimestamp() during live writes
const SEED_TS = Timestamp.now();

export const systemSettingsData = {
    payments: {
      mesomb: {
        applicationKey: "9a10f3678ce2bf9fb938c4b3031a716c1cdf5fa8",
        accessKey: "1fbdad27-b35c-4b0a-bb30-ed7a7fa1b4ba",
        secretKey: "91e24ee3-27db-415d-bc16-b45510d27d25",
        enabled: true,
        environment: "sandbox",
        updatedAt: SEED_TS,
      }
    },
    third_party: {
        config: {
            chatway: {
                enabled: true,
                scriptUrl: "https://cdn.chatway.app/widget.js?id=PUf9KvLNgKIp",
                updatedAt: SEED_TS
            },
            whatsapp: {
                enabled: true,
                phoneNumber: "237676998732",
                message: "Hello Eatalyft Support! 🚀 I'm looking for assistance with...",
                updatedAt: SEED_TS
            }
        }
    },
    features: {
      wallet_withdrawal: {
        enabled: false,
        description: "Allows users to withdraw from their wallet.",
        updatedAt: SEED_TS
      },
      promotions: {
        enabled: true,
        description: "Enables promo code functionality at checkout.",
        updatedAt: SEED_TS
      },
      maintenance_mode: {
        enabled: false,
        description: "Puts the app into maintenance mode for non-admins.",
        updatedAt: SEED_TS
      }
    },
    finance: {
        config: {
            payoutFeePercent: 2.5,
            updatedAt: SEED_TS,
        }
    },
    launch: {
        countdown: {
            enabled: false,
            targetDate: SEED_TS,
            title: "The Horizon is Expanding",
            subtitle: "Preparing for the ultimate urban mobility shift in Cameroon. Protocol AM-04 incoming.",
            updatedAt: SEED_TS,
        }
    },
    app_showcase: {
        config: {
            title: "Stay connected effortlessly with our social mobile app",
            description: "Discover a seamless way to connect, move, and engage with our powerful ecosystem. Stay in touch effortlessly, anytime, anywhere.",
            leftScreenUrl: "https://picsum.photos/seed/app1/400/800",
            centerScreenUrl: "https://picsum.photos/seed/app2/400/800",
            rightScreenUrl: "https://picsum.photos/seed/app3/400/800",
            footerText: "Connected by Thousands of Eatalyft Communities",
            iosUrl: "https://apps.apple.com/eatalyft",
            androidUrl: "https://play.google.com/store/eatalyft",
            updatedAt: SEED_TS
        }
    },
    hero: {
        config: {
            title: "One App, Infinite Moves.",
            description: "EataLyft Technologies Ltd provides high-fidelity ride-hailing, gourmet food delivery, precision logistics, and inter-city travel booking—all unified in a single platform.",
            screen1Url: "https://picsum.photos/seed/h1/400/800",
            screen2Url: "https://picsum.photos/seed/h2/400/800",
            screen3Url: "https://picsum.photos/seed/h3/400/800",
            screen4Url: "https://picsum.photos/seed/h4/400/800",
            updatedAt: SEED_TS
        }
    },
    maintenance: {
      main: {
        enabled: false,
        message: "System is under maintenance",
        updatedAt: SEED_TS,
      }
    },
    email: {
      config: {
        smtp: { host: "", port: 587, user: "", pass: "" },
        mailgun: { apiKey: "", domain: "", fromEmail: "noreply@eatalyft.cm", baseUrl: "https://api.mailgun.net/v3" },
        provider: "mailgun",
        updatedAt: SEED_TS,
      },
    },
    email_templates: {
        welcome: {
            subject: "Welcome to EataLyft! 🚀",
            htmlContent: "<h1>Welcome to the Hub!</h1><p>Thanks for joining Cameroon's elite mobility ecosystem.</p>",
            updatedAt: SEED_TS,
        },
        password_reset: {
            subject: "Security Alert: Reset Your Access Key 🔐",
            htmlContent: "<h1>Reset Your Master Key</h1><p>Follow the protocol to establish new credentials.</p>",
            updatedAt: SEED_TS,
        },
        invoice: {
            subject: "Financial Finality: Mission Invoice 🧾",
            htmlContent: "<h1>Mission Complete</h1><p>A settlement manifest has been verified for your account.</p>",
            updatedAt: SEED_TS,
        }
    },
    fcm: {
      config: {
        serverKey: "",
        senderId: "",
        enabled: false,
        updatedAt: SEED_TS,
      }
    },
    frontend: {
      config: {
        appName: "EataLyft Technologies Ltd",
        logoUrl: "/logo-color.png",
        supportEmail: "support@eatalyft.cm",
        updatedAt: SEED_TS,
      }
    },
    seo: {
      config: {
        title: "EataLyft Technologies Ltd | One App, Infinite Moves",
        description: "One App, Infinite Moves. Cameroon's premier integrated mobility ecosystem.",
        keywords: ["ride hailing", "food delivery", "parcel", "cameroon", "logistics"],
        updatedAt: SEED_TS,
      }
    },
    loyalty: {
        config: {
            accrualRate: 1,
            redemptionRate: 100,
            minRedemption: 100,
            pointsName: 'Stars',
            updatedAt: SEED_TS,
        }
    },
    tax: {
        config: {
            enabled: true,
            rate: 5,
            updatedAt: SEED_TS,
        }
    },
    rides: {
        config: {
            tiers: [
                { id: 'lyftgo', name: 'LyftGo', baseFare: 1000, baseKm: 3, perKmCost: 200, perMinCost: 15, minFare: 600 },
                { id: 'premium', name: 'LyftGo Premium', baseFare: 2500, baseKm: 2, perKmCost: 500, perMinCost: 50, minFare: 1500 }
            ],
            updatedAt: SEED_TS
        }
    },
    parcels: {
        config: {
            perKmCost: 500,
            agentYieldPercent: 65,
            weightTiers: [
                { minWeight: 0, maxWeight: 5, baseFare: 1000, baseKm: 5 },
                { minWeight: 5, maxWeight: 20, baseFare: 2500, baseKm: 5 }
            ],
            updatedAt: SEED_TS
        }
    }
}


export const adminsData = [
  {
    id: "superadmin-placeholder-replaced-by-supabase-auth",
    email: "admin@eatalyft.cm",
    displayName: "Super Admin",
    role: "super_admin",
    createdAt: SEED_TS,
  }
];

export const destinationsSeedData = [
    { id: 'dest-dla', name: 'Douala', country: 'Cameroon', imageUrl: 'https://images.unsplash.com/photo-1593113598332-cd288d649433?q=80&w=1080&auto=format&fit=crop', order: 1, isActive: true },
    { id: 'dest-yde', name: 'Yaoundé', country: 'Cameroon', imageUrl: 'https://images.unsplash.com/photo-1523841589119-b444fe055952?q=80&w=1080&auto=format&fit=crop', order: 2, isActive: true },
    { id: 'dest-par', name: 'Paris', country: 'France', imageUrl: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?q=80&w=1080&auto=format&fit=crop', order: 3, isActive: true },
    { id: 'dest-dxb', name: 'Dubai', country: 'UAE', imageUrl: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?q=80&w=1080&auto=format&fit=crop', order: 4, isActive: true },
    { id: 'dest-lon', name: 'London', country: 'UK', imageUrl: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?q=80&w=1080&auto=format&fit=crop', order: 5, isActive: true },
    { id: 'dest-ny', name: 'New York', country: 'USA', imageUrl: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?q=80&w=1080&auto=format&fit=crop', order: 6, isActive: true },
];

export const driversSeedData = [
    {
        id: "pilot-1",
        firstName: "Dieudonne",
        lastName: "Eto'o",
        email: "pilot1@eatalyft.cm",
        phoneNumber: "+237670000001",
        isOnline: true,
        isVerified: true,
        availability: 'available',
        accountStatus: 'active',
        rating: 4.9,
        totalTrips: 124,
        vehicleDetails: {
            model: "Toyota Corolla",
            color: "Silver",
            licensePlate: "LT-882-OA",
            type: "lyftgo"
        },
        location: { latitude: 4.04827, longitude: 9.70428 }, // Douala Node
        createdAt: SEED_TS,
    },
    {
        id: "pilot-2",
        firstName: "Marie",
        lastName: "Ngo",
        email: "pilot2@eatalyft.cm",
        phoneNumber: "+237670000002",
        isOnline: true,
        isVerified: true,
        availability: 'available',
        accountStatus: 'active',
        rating: 5.0,
        totalTrips: 88,
        vehicleDetails: {
            model: "Mercedes E-Class",
            color: "Black",
            licensePlate: "YDE-102-CE",
            type: "premium"
        },
        location: { latitude: 3.848, longitude: 11.502 }, // Yaoundé Node
        createdAt: SEED_TS,
    }
];

export const aviatorsSeedData = [
    {
        id: "aviator-qc",
        name: "Camair-Co",
        code: "QC",
        country: "Cameroon",
        isVerified: true,
        logoUrl: "https://placehold.co/200x200/f20d0d/white.png?text=CAM",
        createdAt: SEED_TS
    },
    {
        id: "aviator-horizon",
        name: "Horizon Air",
        code: "HZ",
        country: "Cameroon",
        isVerified: true,
        logoUrl: "https://placehold.co/200x200/1c2434/white.png?text=HOR",
        createdAt: SEED_TS
    }
];

export const flightsSeedData = [
    {
        id: "flight-1",
        aviatorId: "aviator-qc",
        origin: "Douala",
        originCode: "DLA",
        destination: "Paris",
        destCode: "CDG",
        departureAt: Timestamp.fromDate(addDays(new Date(), 2)),
        arrivalAt: Timestamp.fromDate(addDays(new Date(), 2)),
        price: 450000,
        status: "scheduled",
        aircraft: "Boeing 787",
        stops: 0,
        createdAt: SEED_TS
    },
    {
        id: "flight-2",
        aviatorId: "aviator-horizon",
        origin: "Yaoundé",
        originCode: "NSI",
        destination: "Douala",
        destCode: "DLA",
        departureAt: Timestamp.fromDate(addDays(new Date(), 1)),
        arrivalAt: Timestamp.fromDate(addDays(new Date(), 1)),
        price: 35000,
        status: "scheduled",
        aircraft: "Dash 8-400",
        stops: 0,
        createdAt: SEED_TS
    }
];

export const partnersData = [
    {
        id: "partner-mtn",
        name: "MTN Mobile Money",
        logoUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/93/MTN_Logo.svg/1200px-MTN_Logo.svg.png",
        isActive: true,
        order: 1,
        createdAt: SEED_TS
    },
    {
        id: "partner-orange",
        name: "Orange Money",
        logoUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c8/Orange_logo.svg/1200px-Orange_logo.svg.png",
        isActive: true,
        order: 2,
        createdAt: SEED_TS
    }
];

export const testimonialsData = [
    {
        id: "test-1",
        userName: "Marc-Andre T.",
        userRole: "Logistics Manager",
        content: "EataLyft has completely transformed our supply chain logistics in Douala. The real-time tracking is unparalleled.",
        rating: 5,
        isActive: true,
        createdAt: SEED_TS
    }
];

export const travelDealsData = [
    {
        id: "deal-tokyo",
        type: "flight",
        title: "Neon Tokyo Escape",
        description: "Direct corridors to the heart of Japan. futuristic vibes await.",
        city: "Tokyo, Japan",
        originalPrice: 1060,
        discountedPrice: 850,
        discountTag: "20% OFF",
        imageUrl: "https://images.unsplash.com/photo-1540959733332-e94e270b4183?q=80&w=1080&auto=format&fit=crop",
        isActive: true,
        order: 1,
        createdAt: SEED_TS
    }
];

export const promoCodesData = [
    {
        id: "promo-welcome",
        code: "WELCOME50",
        name: "Welcome Bonus",
        description: "Get 50% off your first ride or meal order.",
        discountType: 'percentage',
        discountValue: 50,
        applicableServices: ["Rides", "Food", "Parcels"],
        isActive: true,
        createdAt: SEED_TS
    }
];

// Root collections
export const usersData = [{ id: "_init" }];
export const driversData = [{ id: "_init" }];
export const agentsData = [{ id: "_init" }];
export const foodOrdersData = [{ id: "_init" }];
export const handymenData = [{ id: "_init" }];
export const busBookingsData = [{ id: "_init" }];
export const hotelsData = [{ id: "_init" }];
export const flightsData = [{ id: "_init" }];
export const nanniesData = [{ id: "_init" }];
export const walletsData = [{ id: "_init" }];
export const transactionsData = [{ id: "_init" }];
export const adminLogsData = [{ id: "_init" }];
export const ridesData = [{ id: "_init" }];
export const parcelsData = [{ id: "_init" }];
export const deliveriesData = [{ id: "_init" }];
export const ticketsData = [{ id: "_init" }];
export const roomsData = [{ id: "_init" }];
export const flightTicketsData = [{ id: "_init" }];
export const handymanJobsData = [{ id: "_init" }];
export const nannyJobsData = [{ id: "_init" }];
export const categoriesData = [{ id: "_init" }];
export const itemsData = [{ id: "_init" }];
export const chatsData = [{ id: "_init" }];
export const aviatorsData = [{ id: "_init" }];
export const destinationsData = [{ id: "_init" }];
export const emailLogsData = [{ id: "_init" }];
