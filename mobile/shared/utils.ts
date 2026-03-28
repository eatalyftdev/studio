import { format, formatDistanceToNow, isToday, isYesterday } from 'date-fns';

export function formatCurrency(amount: number, currency = 'XAF'): string {
  if (currency === 'XAF') return `${amount.toLocaleString()} FCFA`;
  return new Intl.NumberFormat('fr-CM', { style: 'currency', currency }).format(amount);
}

export function formatDate(date: any): string {
  if (!date) return '';
  const d = date?.toDate ? date.toDate() : new Date(date);
  if (isToday(d)) return `Today ${format(d, 'HH:mm')}`;
  if (isYesterday(d)) return `Yesterday ${format(d, 'HH:mm')}`;
  return format(d, 'MMM dd, HH:mm');
}

export function timeAgo(date: any): string {
  if (!date) return '';
  const d = date?.toDate ? date.toDate() : new Date(date);
  return formatDistanceToNow(d, { addSuffix: true });
}

export function getStatusColor(status: string): string {
  const map: Record<string, string> = {
    pending: '#F59E0B',
    searching: '#F59E0B',
    matched: '#3B82F6',
    accepted: '#3B82F6',
    driver_arrived: '#8B5CF6',
    in_progress: '#22C55E',
    preparing: '#F59E0B',
    ready: '#22C55E',
    out_for_delivery: '#3B82F6',
    assigned: '#F59E0B',
    picked_up: '#3B82F6',
    in_transit: '#8B5CF6',
    completed: '#22C55E',
    delivered: '#22C55E',
    cancelled: '#EF4444',
    failed: '#EF4444',
  };
  return map[status] || '#A1A1A1';
}

export function getStatusLabel(status: string): string {
  const map: Record<string, string> = {
    pending: 'Pending',
    searching: 'Finding Driver',
    matched: 'Driver Found',
    accepted: 'Driver Accepted',
    driver_arrived: 'Driver Arrived',
    in_progress: 'In Progress',
    preparing: 'Preparing',
    ready: 'Ready',
    out_for_delivery: 'On the Way',
    completed: 'Completed',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    failed: 'Failed',
    assigned: 'Assigned',
    picked_up: 'Picked Up',
    in_transit: 'In Transit',
  };
  return map[status] || status;
}

export function calculateDistance(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const R = 6371;
  const dLat = deg2rad(lat2 - lat1);
  const dLng = deg2rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function deg2rad(deg: number): number {
  return deg * (Math.PI / 180);
}

export function estimateFare(distanceKm: number, serviceClass: string): number {
  const base: Record<string, { base: number; perKm: number }> = {
    'EataLyft Moto': { base: 200, perKm: 100 },
    'EataLyft': { base: 500, perKm: 200 },
    'EataLyft XL': { base: 800, perKm: 300 },
    'EataLyft Premium': { base: 1500, perKm: 500 },
  };
  const rate = base[serviceClass] || base['EataLyft'];
  return Math.round(rate.base + rate.perKm * distanceKm);
}

export function generateId(): string {
  return Math.random().toString(36).substr(2, 9).toUpperCase();
}

export function truncate(str: string, len = 30): string {
  return str.length > len ? str.substring(0, len) + '...' : str;
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .substring(0, 2);
}

export function maskPhone(phone: string): string {
  if (phone.length < 6) return phone;
  return phone.substring(0, 3) + '****' + phone.slice(-3);
}
