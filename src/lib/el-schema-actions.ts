'use server';

/**
 * EataLyft EL-Schema Server Actions
 *
 * All writes to the new EL-schema collections go through here.
 * The Admin SDK bypasses Firestore security rules, ensuring:
 *   - Custom UID generation is atomic
 *   - /auth_index is always written alongside the role doc
 *   - /counters/sequences is the only place sequence state lives
 *
 * Collections managed: drivers, handymen, dispatchers, sub_agents,
 * agencies, accountants, customers, admins, orders, deliveries, transactions
 */

import { getAdminFirestore } from '@/lib/firebase-admin';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import type { UIDRole } from '@/lib/uid-generator';

function requireFirestore(): FirebaseFirestore.Firestore {
  const fs = getAdminFirestore();
  if (!fs) throw new Error('Firebase Admin not initialised — check FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY env vars.');
  return fs;
}

// ─── UID Generator (Admin SDK version) ───────────────────────────────────────

function datePart(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
}

const PREFIX_MAP: Record<UIDRole, string> = {
  driver:      'DRV',
  handyman:    'HMN',
  dispatcher:  'DSP',
  sub_agent:   'SAG',
  accountant:  'ACC',
  agency:      'AGN',
  customer:    'CST',
  admin:       'ADM',
  transaction: 'TXN',
  order:       'ORD',
  ride:        'RDE',
  delivery:    'DLV',
};

const ROLE_COLLECTION: Record<UIDRole, string> = {
  driver:      'drivers',
  handyman:    'handymen',
  dispatcher:  'dispatchers',
  sub_agent:   'sub_agents',
  accountant:  'accountants',
  agency:      'agencies',
  customer:    'customers',
  admin:       'admins',
  transaction: 'transactions',
  order:       'orders',
  ride:        'rides',
  delivery:    'deliveries',
};

async function generateUID(role: UIDRole): Promise<string> {
  const db = requireFirestore();
  const prefix = PREFIX_MAP[role];
  const counterRef = db.doc('counters/sequences');
  let seq = 1;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef);
    const current = snap.exists ? (snap.data()?.[prefix] ?? 0) : 0;
    seq = current + 1;
    tx.set(counterRef, { [prefix]: seq }, { merge: true });
  });

  return `EL-${prefix}-${datePart()}-${String(seq).padStart(4, '0')}`;
}

// ─── Auth Index ───────────────────────────────────────────────────────────────

async function writeAuthIndex(
  db: FirebaseFirestore.Firestore,
  authUid: string,
  customUid: string,
  role: UIDRole,
) {
  await db.doc(`auth_index/${authUid}`).set({
    auth_uid:   authUid,
    custom_uid: customUid,
    role,
    collection: ROLE_COLLECTION[role],
    status:     'active',
    updated_at: FieldValue.serverTimestamp(),
  });
}

// ─── Generic result type ──────────────────────────────────────────────────────

type ActionResult<T = { custom_uid: string }> =
  | { success: true;  data: T }
  | { success: false; error: string };

// ─── DRIVER ───────────────────────────────────────────────────────────────────

export async function createELDriverAction(payload: {
  auth_uid:       string;
  full_name:      string;
  phone:          string;
  email:          string;
  national_id?:   string;
  license_number?:string;
  vehicle_type?:  string;
  vehicle_plate?: string;
  assigned_zone?: string;
}): Promise<ActionResult> {
  try {
    const db  = requireFirestore();
    const uid = await generateUID('driver');
    const now = FieldValue.serverTimestamp();

    await db.doc(`drivers/${uid}`).set({
      custom_uid:       uid,
      auth_uid:         payload.auth_uid,
      full_name:        payload.full_name,
      phone:            payload.phone,
      email:            payload.email,
      profile_photo:    '',
      national_id:      payload.national_id    || '',
      license_number:   payload.license_number || '',
      vehicle_type:     payload.vehicle_type   || 'car',
      vehicle_plate:    payload.vehicle_plate  || '',
      vehicle_photo:    '',
      status:           'pending_verification',
      online:           false,
      current_location: null,
      rating:           5.0,
      total_rides:      0,
      total_deliveries: 0,
      total_earnings:   0,
      wallet_balance:   0,
      assigned_zone:    payload.assigned_zone  || '',
      created_at:       now,
      updated_at:       now,
    });

    await writeAuthIndex(db, payload.auth_uid, uid, 'driver');
    return { success: true, data: { custom_uid: uid } };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

// ─── HANDYMAN ─────────────────────────────────────────────────────────────────

export async function createELHandymanAction(payload: {
  auth_uid:          string;
  full_name:         string;
  phone:             string;
  email:             string;
  skills?:           string[];
  experience_years?: number;
  service_area?:     string;
}): Promise<ActionResult> {
  try {
    const db  = requireFirestore();
    const uid = await generateUID('handyman');
    const now = FieldValue.serverTimestamp();

    await db.doc(`handymen/${uid}`).set({
      custom_uid:       uid,
      auth_uid:         payload.auth_uid,
      full_name:        payload.full_name,
      phone:            payload.phone,
      email:            payload.email,
      profile_photo:    '',
      national_id:      '',
      skills:           payload.skills           || [],
      experience_years: payload.experience_years ?? 0,
      service_area:     payload.service_area      || '',
      availability:     'offline',
      rating:           5.0,
      total_jobs:       0,
      total_earnings:   0,
      wallet_balance:   0,
      status:           'pending_verification',
      created_at:       now,
      updated_at:       now,
    });

    await writeAuthIndex(db, payload.auth_uid, uid, 'handyman');
    return { success: true, data: { custom_uid: uid } };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

// ─── DISPATCHER ───────────────────────────────────────────────────────────────

export async function createELDispatcherAction(payload: {
  auth_uid:       string;
  full_name:      string;
  phone:          string;
  email:          string;
  assigned_zone?: string;
  shift?:         'morning' | 'afternoon' | 'night';
}): Promise<ActionResult> {
  try {
    const db  = requireFirestore();
    const uid = await generateUID('dispatcher');
    const now = FieldValue.serverTimestamp();

    await db.doc(`dispatchers/${uid}`).set({
      custom_uid:        uid,
      auth_uid:          payload.auth_uid,
      full_name:         payload.full_name,
      phone:             payload.phone,
      email:             payload.email,
      profile_photo:     '',
      assigned_zone:     payload.assigned_zone || '',
      shift:             payload.shift         || 'morning',
      status:            'active',
      drivers_managed:   [],
      active_orders:     0,
      total_dispatched:  0,
      created_at:        now,
      updated_at:        now,
    });

    await writeAuthIndex(db, payload.auth_uid, uid, 'dispatcher');
    return { success: true, data: { custom_uid: uid } };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

// ─── SUB-AGENT ────────────────────────────────────────────────────────────────

export async function createELSubAgentAction(payload: {
  auth_uid:         string;
  full_name:        string;
  phone:            string;
  email:            string;
  agency_id:        string;
  agency_name?:     string;
  zone?:            string;
  commission_rate?: number;
}): Promise<ActionResult> {
  try {
    const db  = requireFirestore();
    const uid = await generateUID('sub_agent');
    const now = FieldValue.serverTimestamp();

    const agentDoc = {
      custom_uid:       uid,
      auth_uid:         payload.auth_uid,
      full_name:        payload.full_name,
      phone:            payload.phone,
      email:            payload.email,
      profile_photo:    '',
      agency_id:        payload.agency_id,
      agency_name:      payload.agency_name     || '',
      zone:             payload.zone            || '',
      status:           'active',
      commission_rate:  payload.commission_rate ?? 10,
      total_referrals:  0,
      total_commission: 0,
      wallet_balance:   0,
      created_at:       now,
      updated_at:       now,
    };

    const batch = db.batch();
    batch.set(db.doc(`sub_agents/${uid}`), agentDoc);
    // Back-reference in the agency's sub_agents sub-collection
    batch.set(db.doc(`agencies/${payload.agency_id}/sub_agents/${uid}`), {
      custom_uid:  uid,
      full_name:   payload.full_name,
      phone:       payload.phone,
      joined_at:   now,
    });
    // Increment agency sub_agent_count
    batch.update(db.doc(`agencies/${payload.agency_id}`), {
      sub_agent_count: FieldValue.increment(1),
      updated_at:      now,
    });
    await batch.commit();

    await writeAuthIndex(db, payload.auth_uid, uid, 'sub_agent');
    return { success: true, data: { custom_uid: uid } };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

// ─── AGENCY ───────────────────────────────────────────────────────────────────

export async function createELAgencyAction(payload: {
  auth_uid:        string;
  agency_name:     string;
  manager_name:    string;
  phone:           string;
  email:           string;
  address?:        string;
  zone?:           string;
  commission_rate?:number;
}): Promise<ActionResult> {
  try {
    const db  = requireFirestore();
    const uid = await generateUID('agency');
    const now = FieldValue.serverTimestamp();

    await db.doc(`agencies/${uid}`).set({
      custom_uid:       uid,
      auth_uid:         payload.auth_uid,
      agency_name:      payload.agency_name,
      manager_name:     payload.manager_name,
      phone:            payload.phone,
      email:            payload.email,
      address:          payload.address          || '',
      zone:             payload.zone             || '',
      logo:             '',
      status:           'pending',
      sub_agent_count:  0,
      total_orders:     0,
      total_commission: 0,
      commission_rate:  payload.commission_rate  ?? 10,
      created_at:       now,
      updated_at:       now,
    });

    await writeAuthIndex(db, payload.auth_uid, uid, 'agency');
    return { success: true, data: { custom_uid: uid } };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

// ─── ACCOUNTANT ───────────────────────────────────────────────────────────────

export async function createELAccountantAction(payload: {
  auth_uid:        string;
  full_name:       string;
  phone:           string;
  email:           string;
  access_level?:   'read_only' | 'read_write' | 'full';
  assigned_scope?: string[];
}): Promise<ActionResult> {
  try {
    const db  = requireFirestore();
    const uid = await generateUID('accountant');
    const now = FieldValue.serverTimestamp();

    await db.doc(`accountants/${uid}`).set({
      custom_uid:      uid,
      auth_uid:        payload.auth_uid,
      full_name:       payload.full_name,
      phone:           payload.phone,
      email:           payload.email,
      profile_photo:   '',
      access_level:    payload.access_level   || 'read_only',
      assigned_scope:  payload.assigned_scope || ['transactions', 'orders', 'rides', 'deliveries'],
      status:          'active',
      created_at:      now,
      updated_at:      now,
    });

    await writeAuthIndex(db, payload.auth_uid, uid, 'accountant');
    return { success: true, data: { custom_uid: uid } };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

// ─── CUSTOMER (EL-schema) ─────────────────────────────────────────────────────

export async function createELCustomerAction(payload: {
  auth_uid:     string;
  full_name:    string;
  phone:        string;
  email:        string;
  referred_by?: string;
}): Promise<ActionResult> {
  try {
    const db  = requireFirestore();
    const uid = await generateUID('customer');
    const now = FieldValue.serverTimestamp();

    await db.doc(`customers/${uid}`).set({
      custom_uid:      uid,
      auth_uid:        payload.auth_uid,
      full_name:       payload.full_name,
      phone:           payload.phone,
      email:           payload.email,
      profile_photo:   '',
      default_address: '',
      wallet_balance:  0,
      loyalty_points:  0,
      referred_by:     payload.referred_by || '',
      total_orders:    0,
      total_rides:     0,
      status:          'active',
      created_at:      now,
      updated_at:      now,
    });

    await writeAuthIndex(db, payload.auth_uid, uid, 'customer');
    return { success: true, data: { custom_uid: uid } };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

// ─── ORDER (EL-ORD-xxx) ───────────────────────────────────────────────────────

export async function createELOrderAction(payload: {
  type:              'food' | 'logistics' | 'package';
  customer_uid:      string;
  pickup_address:    string;
  delivery_address:  string;
  items:             { name: string; qty: number; price: number }[];
  subtotal:          number;
  delivery_fee:      number;
  total_amount:      number;
  payment_method:    string;
  notes?:            string;
}): Promise<ActionResult<{ custom_uid: string }>> {
  try {
    const db  = requireFirestore();
    const uid = await generateUID('order');
    const now = FieldValue.serverTimestamp();

    await db.doc(`orders/${uid}`).set({
      custom_uid:         uid,
      type:               payload.type,
      status:             'pending',
      customer_uid:       payload.customer_uid,
      driver_uid:         '',
      dispatcher_uid:     '',
      sub_agent_uid:      '',
      pickup_address:     payload.pickup_address,
      pickup_location:    null,
      delivery_address:   payload.delivery_address,
      delivery_location:  null,
      items:              payload.items,
      subtotal:           payload.subtotal,
      delivery_fee:       payload.delivery_fee,
      total_amount:       payload.total_amount,
      currency:           'XAF',
      payment_status:     'unpaid',
      transaction_uid:    '',
      estimated_duration: 0,
      actual_duration:    0,
      distance_km:        0,
      notes:              payload.notes || '',
      payment_method:     payload.payment_method,
      created_at:         now,
      updated_at:         now,
      delivered_at:       null,
    });

    return { success: true, data: { custom_uid: uid } };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

// ─── DELIVERY (EL-DLV-xxx) ────────────────────────────────────────────────────

export async function createELDeliveryAction(payload: {
  type:             'food' | 'parcel' | 'cargo' | 'inter_city';
  customer_uid:     string;
  sender_name:      string;
  sender_phone:     string;
  recipient_name:   string;
  recipient_phone:  string;
  pickup_address:   string;
  delivery_address: string;
  cargo_description:string;
  cargo_weight_kg?: number;
  fee:              number;
  payment_method:   string;
  notes?:           string;
}): Promise<ActionResult> {
  try {
    const db  = requireFirestore();
    const uid = await generateUID('delivery');
    const now = FieldValue.serverTimestamp();

    await db.doc(`deliveries/${uid}`).set({
      custom_uid:         uid,
      type:               payload.type,
      status:             'pending',
      customer_uid:       payload.customer_uid,
      driver_uid:         '',
      dispatcher_uid:     '',
      sender_name:        payload.sender_name,
      sender_phone:       payload.sender_phone,
      recipient_name:     payload.recipient_name,
      recipient_phone:    payload.recipient_phone,
      pickup_address:     payload.pickup_address,
      pickup_location:    null,
      delivery_address:   payload.delivery_address,
      delivery_location:  null,
      cargo_description:  payload.cargo_description,
      cargo_weight_kg:    payload.cargo_weight_kg ?? 0,
      cargo_photos:       [],
      fee:                payload.fee,
      payment_method:     payload.payment_method,
      payment_status:     'unpaid',
      transaction_uid:    '',
      proof_of_delivery:  '',
      notes:              payload.notes || '',
      created_at:         now,
      picked_up_at:       null,
      delivered_at:       null,
    });

    return { success: true, data: { custom_uid: uid } };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

// ─── TRANSACTION (EL-TXN-xxx) ────────────────────────────────────────────────

export async function createELTransactionAction(payload: {
  type:               'payment' | 'refund' | 'commission' | 'withdrawal' | 'wallet_topup' | 'driver_earning' | 'agent_commission';
  amount:             number;
  payer_uid:          string;
  payer_role:         string;
  payee_uid:          string;
  payee_role:         string;
  reference_type:     'order' | 'ride' | 'delivery' | 'job' | 'commission' | 'manual';
  reference_id:       string;
  payment_method:     string;
  payment_reference?: string;
  description:        string;
  metadata?:          Record<string, any>;
}): Promise<ActionResult> {
  try {
    const db  = requireFirestore();
    const uid = await generateUID('transaction');
    const now = FieldValue.serverTimestamp();

    await db.doc(`transactions/${uid}`).set({
      custom_uid:         uid,
      type:               payload.type,
      amount:             payload.amount,
      currency:           'XAF',
      status:             'pending',
      payer_uid:          payload.payer_uid,
      payer_role:         payload.payer_role,
      payee_uid:          payload.payee_uid,
      payee_role:         payload.payee_role,
      reference_type:     payload.reference_type,
      reference_id:       payload.reference_id,
      payment_method:     payload.payment_method,
      payment_reference:  payload.payment_reference || '',
      description:        payload.description,
      metadata:           payload.metadata || {},
      created_at:         now,
      updated_at:         now,
    });

    return { success: true, data: { custom_uid: uid } };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

// ─── Generic update helpers ───────────────────────────────────────────────────

export async function updateELDocAction(
  collection: string,
  customUid: string,
  patch: Record<string, any>,
): Promise<ActionResult<void>> {
  try {
    const db = requireFirestore();
    await db.doc(`${collection}/${customUid}`).update({
      ...patch,
      updated_at: FieldValue.serverTimestamp(),
    });
    return { success: true, data: undefined };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

export async function updateELStatusAction(
  collection: string,
  customUid: string,
  status: string,
): Promise<ActionResult<void>> {
  return updateELDocAction(collection, customUid, { status });
}
