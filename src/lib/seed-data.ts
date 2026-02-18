import { Timestamp } from "firebase/firestore";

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
    maintenance: {
      main: {
        enabled: false,
        message: "System is under maintenance",
        updatedAt: SEED_TS,
      }
    },
    email: {
      config: {
        smtp: { host: "", port: 0, username: "", password: "", secure: false },
        updatedAt: SEED_TS,
      },
    },
    email_templates: {
        welcome: {
            subject: "Welcome to EataLyft!",
            htmlContent: "<h1>Welcome!</h1><p>Thanks for joining EataLyft Technologies Ltd.</p>",
            updatedAt: SEED_TS,
        },
        password_reset: {
            subject: "Your Password Reset Request",
            htmlContent: "<h1>Password Reset</h1><p>Click here to reset your EataLyft account password.</p>",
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
    id: "pIjFp8ajD0ZLIE4rCqucJQFMQwZ2",
    email: "admin@eatalyft.cm",
    displayName: "Super Admin",
    role: "super_admin",
    createdAt: SEED_TS,
  }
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
    },
    {
        id: "pilot-3",
        firstName: "Samuel",
        lastName: "Abena",
        email: "pilot3@eatalyft.cm",
        phoneNumber: "+237670000003",
        isOnline: true,
        isVerified: true,
        availability: 'available',
        accountStatus: 'active',
        rating: 4.7,
        totalTrips: 210,
        vehicleDetails: {
            model: "Hyundai Elantra",
            color: "White",
            licensePlate: "LT-441-XX",
            type: "lyftgo"
        },
        location: { latitude: 4.05, longitude: 9.71 }, // Douala Node 2
        createdAt: SEED_TS,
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
    },
    {
        id: "partner-flutterwave",
        name: "Flutterwave",
        logoUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4b/Flutterwave_Logo.png/1200px-Flutterwave_Logo.png",
        isActive: true,
        order: 3,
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
    },
    {
        id: "test-2",
        userName: "Sarah Enow",
        userRole: "Digital Entrepreneur",
        content: "The EataPay wallet is so convenient. I pay for my lunch and my rides home without ever needing cash.",
        rating: 5,
        isActive: true,
        createdAt: SEED_TS
    },
    {
        id: "test-3",
        userName: "Samuel E.",
        userRole: "Frequent Traveler",
        content: "Finally, a reliable ride-hailing service in Cameroon. The pilots are professional and the cars are top-notch.",
        rating: 4,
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
    },
    {
        id: "deal-santorini",
        type: "hotel",
        title: "Mystique Cliffside Stay",
        description: "Perfect getaway for elite relaxation. Unmatched views.",
        city: "Santorini, Greece",
        originalPrice: 680,
        discountedPrice: 420,
        discountTag: "SUMMER SALE",
        imageUrl: "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?q=80&w=1080&auto=format&fit=crop",
        isActive: true,
        order: 2,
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
    },
    {
        id: "promo-express",
        code: "FASTMOVE",
        name: "Express Discount",
        description: "Flat ₣1,000 off on all logistics and parcel deliveries.",
        discountType: 'fixed',
        discountValue: 1000,
        applicableServices: ["Parcels"],
        isActive: true,
        createdAt: SEED_TS
    },
    {
        id: "promo-vip",
        code: "ELITE",
        name: "VIP Travel",
        description: "10% off on all inter-city VIP bus bookings.",
        discountType: 'percentage',
        discountValue: 10,
        applicableServices: ["Bus"],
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