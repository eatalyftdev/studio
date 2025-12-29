
// NOTE: This data is for initializing the database structure and system settings.
// It follows a specific schema to ensure the application starts correctly.
// Do NOT add sample user data here for production seeding.

import { Timestamp } from "firebase/firestore";

// Helper for server timestamps. In a real `setDoc` call, you'd use serverTimestamp().
// For the data file, we use a placeholder that the seeding script can interpret if needed,
// but for simplicity, we'll often just use a new Date() for the seed file itself.
const SERVER_TIMESTAMP = Timestamp.now();
const ADMIN_UID = "pIjFp8ajD0ZLIE4rCqucJQFMQwZ2";

export const systemSettingsData = {
    payments: {
      mesomb: {
        applicationKey: "9a10f3678ce2bf9fb938c4b3031a716c1cdf5fa8",
        accessKey: "1fbdad27-b35c-4b0a-bb30-ed7a7fa1b4ba",
        secretKey: "91e24ee3-27db-415d-bc16-b45510d27d25",
        enabled: true,
        environment: "sandbox",
        updatedAt: SERVER_TIMESTAMP,
      }
    },
    features: {
      wallet_withdrawal: {
        enabled: false,
        description: "Allows users to withdraw from their wallet.",
        updatedAt: SERVER_TIMESTAMP
      },
      promotions: {
        enabled: true,
        description: "Enables promo code functionality at checkout.",
        updatedAt: SERVER_TIMESTAMP
      },
      maintenance_mode: {
        enabled: false,
        description: "Puts the app into maintenance mode for non-admins.",
        updatedAt: SERVER_TIMESTAMP
      }
    },
    maintenance: {
      main: {
        enabled: false,
        message: "System is under maintenance",
        updatedAt: SERVER_TIMESTAMP,
      }
    },
    email: {
      config: {
        smtp: { host: "", port: 0, username: "", password: "", secure: false },
        updatedAt: SERVER_TIMESTAMP,
      },
    },
    email_templates: {
        welcome: {
            subject: "Welcome to Eatalyft!",
            htmlContent: "<h1>Welcome!</h1><p>Thanks for joining.</p>",
            updatedAt: SERVER_TIMESTAMP,
        },
        password_reset: {
            subject: "Your Password Reset Request",
            htmlContent: "<h1>Password Reset</h1><p>Click here to reset.</p>",
            updatedAt: SERVER_TIMESTAMP,
        }
    },
    fcm: {
      config: {
        serverKey: "",
        senderId: "",
        enabled: false,
        updatedAt: SERVER_TIMESTAMP,
      }
    },
    frontend: {
      config: {
        appName: "Eatalyft Horizon",
        logoUrl: "/logo-color.png",
        supportEmail: "support@eatalyft.cm",
        updatedAt: SERVER_TIMESTAMP,
      }
    },
    seo: {
      config: {
        title: "Eatalyft",
        description: "One App, Infinite Moves.",
        keywords: ["ride hailing", "food delivery", "parcel", "cameroon"],
        updatedAt: SERVER_TIMESTAMP,
      }
    }
}


export const adminsData: any[] = [
  {
    id: ADMIN_UID,
    role: "super_admin",
    email: "admin@eatalyft.cm", // Placeholder email
    displayName: "Super Admin", // Placeholder name
    createdAt: SERVER_TIMESTAMP,
  }
];

// Placeholder data to ensure collections are created.
// We now include a user record for the admin to satisfy security rules.
export const usersData = [
  { 
    id: ADMIN_UID,
    uid: ADMIN_UID,
    role: "admin",
    firstName: "Super",
    lastName: "Admin",
    email: "admin@eatalyft.cm",
    createdAt: SERVER_TIMESTAMP,
  },
  { id: "_init" }
];
export const driversData = [{ id: "_init" }];
export const agentsData = [{ id: "_init" }];
export const vendorsData = [{ id: "_init" }];
export const handymenData = [{ id: "_init" }];
export const busBookingsData = [{ id: "_init" }];
export const hotelsData = [{ id: "_init" }];
export const flightsData = [{ id: "_init" }];
export const nanniesData = [{ id: "_init" }];
export const walletsData = [{ id: "_init" }];
export const transactionsData = [{ id: "_init" }];
export const adminLogsData = [{ id: "_init" }];
export const ridesData = [{ id: "_init" }];
export const foodOrdersData = [{ id: "_init" }];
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

// Deprecated or combined data - can be removed
export const offersData: any[] = [];
export const restaurantsData: any[] = [];
