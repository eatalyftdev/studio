/**
 * @fileOverview EataLyft — WhatsApp Cloud API TypeScript Types
 *
 * All types used across the WhatsApp integration layer.
 * Compatible with Meta WhatsApp Business Cloud API v23.0.
 */

// ── Message types ──────────────────────────────────────────────────────────────

export type WaMessageDirection = 'inbound' | 'outbound';

export type WaMessageType =
  | 'text'
  | 'template'
  | 'image'
  | 'document'
  | 'interactive'
  | 'location'
  | 'audio'
  | 'video'
  | 'unknown';

export type WaMessageStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed';

export type WaRelatedService =
  | 'food_order'
  | 'ride'
  | 'bus'
  | 'delivery'
  | 'handyman'
  | 'parcel'
  | 'vendor'
  | 'promo'
  | 'admin';

export interface WhatsAppMessage {
  id: string;
  wamid: string | null;
  direction: WaMessageDirection;
  fromNumber: string;
  toNumber: string;
  messageType: WaMessageType;
  templateName?: string | null;
  bodyText?: string | null;
  mediaUrl?: string | null;
  status: WaMessageStatus;
  errorCode?: string | null;
  errorMessage?: string | null;
  relatedService?: WaRelatedService | null;
  relatedId?: string | null;
  userId?: string | null;
  sentByAdmin: boolean;
  metadata?: Record<string, unknown>;
  createdAt: Date | any;
  updatedAt: Date | any;
}

// ── Template types ─────────────────────────────────────────────────────────────

export type WaTemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
export type WaTemplateApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAUSED';

export type WaTemplateServiceType =
  | 'food_order'
  | 'ride'
  | 'bus'
  | 'delivery'
  | 'handyman'
  | 'parcel'
  | 'vendor'
  | 'promo'
  | 'admin';

export interface WhatsAppTemplate {
  id: string;
  metaTemplateName: string;
  category: WaTemplateCategory;
  serviceType: WaTemplateServiceType;
  language: string;
  headerText?: string | null;
  bodyText: string;
  footerText?: string | null;
  buttons?: unknown[] | null;
  variables: Record<string, string>;
  isActive: boolean;
  approvalStatus: WaTemplateApprovalStatus;
  createdAt: Date | any;
  updatedAt: Date | any;
}

// ── Contact types ──────────────────────────────────────────────────────────────

export interface WhatsAppContact {
  id: string;
  phoneNumber: string;
  displayName: string;
  userId?: string | null;
  optIn: boolean;
  optInDate?: Date | any | null;
  optOut: boolean;
  optOutDate?: Date | any | null;
  createdAt: Date | any;
  updatedAt: Date | any;
}

// ── Send params ────────────────────────────────────────────────────────────────

export interface TemplateComponent {
  type: 'header' | 'body' | 'button';
  parameters?: Array<{
    type: 'text' | 'image' | 'document' | 'video' | 'currency' | 'date_time';
    text?: string;
    image?: { link: string; caption?: string };
    document?: { link: string; filename?: string };
    [key: string]: unknown;
  }>;
  sub_type?: 'quick_reply' | 'url';
  index?: number;
}

export interface SendTemplateParams {
  to: string;
  templateName: string;
  languageCode?: string;
  components?: TemplateComponent[];
  relatedService?: WaRelatedService;
  relatedId?: string;
  userId?: string;
  sentByAdmin?: boolean;
}

export interface SendTextParams {
  to: string;
  body: string;
  relatedService?: WaRelatedService;
  relatedId?: string;
  userId?: string;
  sentByAdmin?: boolean;
}

export interface SendMediaParams {
  to: string;
  type: 'image' | 'document' | 'video' | 'audio';
  mediaUrl: string;
  caption?: string;
  filename?: string;
  relatedService?: WaRelatedService;
  relatedId?: string;
  userId?: string;
}

// ── Admin alert params ─────────────────────────────────────────────────────────

export interface AdminAlertParams {
  serviceType: string;
  eventType: string;
  referenceId: string;
  userPhone: string;
  amount?: string;
  details: string;
}

// ── Send result ────────────────────────────────────────────────────────────────

export interface WaSendResult {
  success: boolean;
  wamid?: string | null;
  error?: string | null;
}

// ── Webhook payload types ──────────────────────────────────────────────────────

export interface WebhookPayload {
  object: string;
  entry: WebhookEntry[];
}

export interface WebhookEntry {
  id: string;
  changes: WebhookChange[];
}

export interface WebhookChange {
  field: string;
  value: WebhookValue;
}

export interface WebhookValue {
  messaging_product: string;
  metadata?: { display_phone_number: string; phone_number_id: string };
  contacts?: Array<{ profile: { name: string }; wa_id: string }>;
  messages?: WebhookMessage[];
  statuses?: WebhookStatus[];
  errors?: unknown[];
}

export interface WebhookMessage {
  id: string;
  from: string;
  timestamp: string;
  type: string;
  text?: { body: string };
  image?: { id: string; mime_type: string; sha256: string; caption?: string };
  audio?: { id: string; mime_type: string; voice?: boolean };
  document?: { id: string; mime_type: string; filename?: string };
  video?: { id: string; mime_type: string; caption?: string };
  location?: { latitude: number; longitude: number; name?: string; address?: string };
  interactive?: {
    type: 'button_reply' | 'list_reply';
    button_reply?: { id: string; title: string };
    list_reply?: { id: string; title: string };
  };
}

export interface WebhookStatus {
  id: string;
  recipient_id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  errors?: Array<{ code: number; title: string; message?: string }>;
}

// ── Trigger params ─────────────────────────────────────────────────────────────

export interface FoodOrder {
  id: string;
  customer: { phone: string; name: string };
  restaurant: { name: string };
  items: Array<{ qty: number; name: string }>;
  currency: string;
  total: number;
  estimatedMinutes: number;
  deliveryAddress: string;
}

export interface FoodOrderWithAgent extends FoodOrder {
  agent: {
    name: string;
    phone: string;
    photoUrl: string;
    vehicle: string;
    eta: number;
  };
}

export interface Ride {
  bookingId: string;
  passenger: { phone: string; name: string };
  driver: {
    name: string;
    phone: string;
    rating: number;
    vehicle: { make: string; color: string; plate: string };
  };
  pickup: string;
  destination: string;
  currency: string;
  estimatedFare: number;
  eta: number;
}

export interface BusBooking {
  id: string;
  passenger: { phone: string; name: string };
  busRoute: string;
  departureTime: string;
  boardingPoint: string;
  dropoffPoint: string;
  seatNumbers: string;
  totalFare: string;
  operatorName: string;
}

export interface HandymanBooking {
  id: string;
  customer: { phone: string; name: string };
  serviceType: string;
  technician: { name: string; phone: string };
  scheduledDate: string;
  scheduledTime: string;
  serviceAddress: string;
  estimatedCost: string;
}

export interface VendorOrder {
  id: string;
  vendor: { phone: string; name: string };
  customer: { name: string };
  items: Array<{ qty: number; name: string }>;
  total: number;
  currency: string;
  deliveryType: 'pickup' | 'delivery';
  scheduledTime: string;
}

export interface Parcel {
  id: string;
  trackingId: string;
  sender: { phone: string; name: string };
  recipient: { name: string; phone: string };
  pickupAddress: string;
  deliveryAddress: string;
  parcelSize: string;
  estimatedDelivery: string;
  deliveryFee: string;
  currency: string;
}
