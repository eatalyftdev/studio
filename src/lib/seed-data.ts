

// NOTE: This data is for demonstration purposes. 
// In a real application, user creation and sensitive data would be handled securely.
// For example, you would not hardcode user IDs or passwords.

export const adminsData = [
  {
    id: 'admin-user-1',
    email: 'admin@eatalyft.cm',
    role: 'superadmin',
    displayName: 'Alex Admin',
    phoneNumber: '+237676998732'
  }
];

export const adminLogsData = [
  {
    adminId: 'admin-user-1',
    action: 'Admin Login',
    details: 'Successful login from new device.',
    ipAddress: '192.168.1.1',
    timestamp: new Date(Date.now() - 3600000), // 1 hour ago
  },
   {
    adminId: 'admin-user-1',
    action: 'User Management',
    details: 'Suspended user account: user-2 (Jane Smith)',
    ipAddress: '192.168.1.1',
    timestamp: new Date(Date.now() - (2 * 3600000)), // 2 hours ago
  },
  {
    adminId: 'admin-user-1',
    action: 'System Change',
    details: 'Updated global delivery fee to ₣750.',
    ipAddress: '192.168.1.1',
    timestamp: new Date(Date.now() - (5 * 3600000)), // 5 hours ago
  }
];

export const usersData = [
  {
    id: "user-1",
    firstName: "John",
    lastName: "Doe",
    email: "john.doe@example.com",
    phoneNumber: "555-1234",
    walletBalance: 15000,
    points: 1250,
  },
  {
    id: "user-2",
    firstName: "Jane",
    lastName: "Smith",
    email: "jane.smith@example.com",
    phoneNumber: "555-5678",
    walletBalance: 25000,
    points: 2400,
  },
];

export const driversData = [
  {
    id: "driver-1",
    firstName: "Alex",
    lastName: "Raymond",
    email: "alex.raymond@example.com",
    phoneNumber: "555-0101",
    vehicleDetails: {
      type: "car",
      model: "Tesla Model 3",
      licensePlate: "EATA-99",
    },
    status: "online",
    rating: 4.9,
    totalTrips: 1240,
    isVerified: true,
    currentLocation: { latitude: 4.05, longitude: 9.71 }
  },
  {
    id: "placeholder",
    activity: [
      { id: "_init" }
    ]
  }
];

export const agentsData = [
  {
    id: "agent-1",
    firstName: "Maria",
    lastName: "Garcia",
    email: "maria.garcia@example.com",
    phoneNumber: "555-0102",
    vehicleDetails: {
      type: "scooter",
      model: "Vespa Primavera",
      licensePlate: "EATA-77",
    },
    status: "offline",
    rating: 4.8,
    totalTrips: 890,
    isVerified: true,
    currentLocation: { latitude: 4.06, longitude: 9.72 }
  },
  {
    id: "placeholder",
    activity: [
      { id: "_init" }
    ]
  }
];

export const vendorsData = [
  {
    id: "restaurant-1",
    name: "The Gourmet Spot",
    address: "123 Foodie Lane, Douala",
    ownerId: "user-1", // John Doe owns this
    slogan: "Exquisite dining for the modern palate.",
    rating: 4.8,
  },
  {
    id: "restaurant-2",
    name: "Vegan's Delight",
    address: "456 Green Way, Douala",
    ownerId: "user-1",
    slogan: "Plant-based creations that inspire.",
    rating: 4.9,
  },
  {
    id: "restaurant-3",
    name: "Pizza Palace",
    address: "789 Pizza Plaza, Douala",
    ownerId: "user-2", // Jane Smith owns this
    slogan: "A slice of heaven in every bite.",
    rating: 4.6,
  }
];

export const restaurantsData = [
  {
    id: "restaurant-1",
    name: "The Gourmet Spot",
    address: "123 Foodie Lane",
    slogan: "Exquisite dining for the modern palate.",
    rating: 4.8,
    ownerId: "vendor-1",
    discount: "10% OFF",
    menuItems: [
      { id: "item-1a", name: "Classic Cheeseburger", description: "Juicy beef patty with cheddar cheese.", price: 12.99, category: "Burgers" },
      { id: "item-1b", name: "Truffle Fries", description: "Crispy fries with truffle oil and parmesan.", price: 7.99, category: "Sides" },
      { id: "item-1c", name: "Chocolate Lava Cake", description: "Warm chocolate cake with a molten center.", price: 8.99, category: "Desserts" },
    ],
  },
  {
    id: "restaurant-2",
    name: "Vegan's Delight",
    address: "456 Green Way",
    slogan: "Plant-based creations that inspire.",
    rating: 4.9,
    ownerId: "vendor-1",
    menuItems: [
        { id: "item-2a", name: "Quinoa Salad", description: "Healthy and refreshing quinoa salad.", price: 10.99, category: "Salads" },
        { id: "item-2b", name: "Beyond Burger", description: "Plant-based patty on a vegan bun.", price: 14.99, category: "Burgers" },
        { id: "item-2c", name: "Avocado Toast", description: "Smashed avocado on toasted sourdough.", price: 9.99, category: "Appetizers" },
    ],
  },
  {
    id: "restaurant-3",
    name: "Pizza Palace",
    address: "789 Pizza Plaza",
    slogan: "A slice of heaven in every bite.",
    rating: 4.6,
    ownerId: "vendor-2",
    discount: "20% OFF",
    menuItems: [
        { id: "item-3a", name: "Margherita Pizza", description: "Classic tomato, mozzarella, and basil.", price: 15.99, category: "Pizza" },
        { id: "item-3b", name: "Pepperoni Pizza", description: "Loaded with spicy pepperoni.", price: 17.99, category: "Pizza" },
        { id: "item-3c", name: "Garlic Knots", description: "Warm and buttery garlic knots.", price: 6.99, category: "Sides" },
    ],
  },
];

export const offersData = [
  {
    id: "offer-1",
    title: "50% Off First Ride",
    description: "Get 50% off your first ride with Eatalyft. Max discount ₣2,500.",
    vendorId: "eatalyft-global",
    code: "FUTURE50",
    location: { latitude: 4.04827, longitude: 9.70428 },
  },
  {
    id: "offer-2",
    title: "Free Delivery",
    description: "Enjoy free delivery from any restaurant this weekend.",
    vendorId: "eatalyft-global",
    code: "EATATHOME",
    location: { latitude: 4.05, longitude: 9.71 },
  },
  {
    id: "offer-3",
    title: "Parcel Express Discount",
    description: "Send a parcel with Express and get 20% off.",
    vendorId: "eatalyft-global",
    code: "SENDITFAST",
    location: { latitude: 4.06, longitude: 9.72 },
  },
];

export const parcelsData = [
    {
        id: "parcel-1",
        userId: "user-1",
        trackingId: "EH123456789CM",
        pickupLocation: "Bonapriso, Douala",
        dropoffLocation: "Akwa, Douala",
        packageSize: "medium",
        packageWeight: 2.5,
        deliverySpeed: "express",
        price: 7500,
        status: "in_transit",
    }
];

export const ridesData = [
    {
        id: "ride-1",
        userId: "user-1",
        driverId: "driver-1",
        pickupLocation: "Douala International Airport",
        dropoffLocation: "Sable, Bonapriso",
        fare: 8500,
        status: "completed",
        rideClass: "business",
        createdAt: new Date(),
    }
];

export const foodOrdersData = [
    {
        id: "order-1",
        userId: "user-2",
        restaurantId: "restaurant-1",
        totalAmount: 21.98,
        orderDate: new Date(),
        status: "delivered",
        items: [
            { name: "Classic Cheeseburger", quantity: 1 },
            { name: "Truffle Fries", quantity: 1 },
        ]
    }
];

export const busBookingsData = [
    {
        id: 'booking-1',
        userId: 'user-1',
        busId: 'bus-101',
        seatNumber: 'A7',
        bookingDate: new Date(),
        paymentStatus: 'paid'
    }
]

export const handymenData = [
    {
        id: 'handyman-1',
        firstName: 'Charles',
        lastName: 'Bakoa',
        specialty: 'Plumbing',
        rating: 4.9,
        jobsCompleted: 152,
        ratePerHour: 10000,
        profileImageUrl: 'https://images.unsplash.com/photo-1574853039239-4781bcf7084a?w=500',
        isTopRated: true,
    },
    {
        id: 'handyman-2',
        firstName: 'Emmanuel',
        lastName: 'Talla',
        specialty: 'Electrical',
        rating: 4.7,
        jobsCompleted: 98,
        ratePerHour: 12000,
        profileImageUrl: 'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=500',
        isTopRated: false,
    }
];

export const handymanJobsData = [
    {
        id: 'job-1',
        userId: 'user-2',
        handymanId: 'handyman-1',
        category: 'Plumbing',
        description: 'Leaking sink in the master bathroom.',
        scheduledAt: new Date(),
        status: 'completed',
        estimatedCost: 20000,
    }
];

export const transactionsData = [
    {
        id: 'txn-1',
        userId: 'user-1',
        amount: 8500,
        type: 'debit',
        status: 'completed',
        details: 'Payment for Ride',
        serviceId: 'ride-1',
        transactionDate: new Date()
    },
    {
        id: 'txn-2',
        userId: 'user-2',
        amount: 21.98,
        type: 'debit',
        status: 'completed',
        details: 'Payment for Food Order',
        serviceId: 'order-1',
        transactionDate: new Date()
    }
]
