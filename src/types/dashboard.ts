import type { Timestamp } from '@firebase/firestore';

export interface AdminStats {
  totalUsers: number;
  totalRevenue: number;
  totalMissions: number;
  totalVendors: number;
  totalPageViews: number;
  totalPWAInstalls: number;
  totalPWAClicks: number;
}

export interface ServiceStats {
  rides: number;
  food: number;
  parcels: number;
  hotels: number;
  bus: number;
  handyman: number;
  nanny: number;
}

export interface LocationStat {
  city: string;
  count: number;
  pct: number;
}

export interface Order {
  id: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  orderDate: Timestamp;
  items?: { name: string; quantity: number }[];
}

export interface Review {
    id: string;
    rating: number;
}

export interface Vendor {
    id: string;
    name?: string;
    photoUrl?: string;
    isOpen?: boolean;
    business_type?: string;
}

export interface ChartDataPoint {
    date: string;
    sales: number;
}
