/**
 * @fileOverview EataLyft — WhatsApp Contact & Opt-In/Opt-Out Registry
 *
 * Manages the Firestore `whatsapp_contacts` collection.
 * Meta policy: MARKETING templates require explicit opt-in.
 * UTILITY templates (order confirmations, etc.) can be sent without opt-in.
 *
 * Detects STOP / UNSUBSCRIBE messages and auto-opts-out contacts.
 */

import { v4 as uuid } from 'uuid';
import type { WhatsAppContact } from './types';

const COL = 'whatsapp_contacts';

async function getDb() {
  try {
    const { getAdminFirestore, isAdminConfigured } = await import('@/lib/firebase-admin');
    if (!isAdminConfigured()) return null;
    return getAdminFirestore();
  } catch {
    return null;
  }
}

/** Fetch a contact by phone number. Returns null if not found or DB unavailable. */
export async function getWhatsAppContact(phoneNumber: string): Promise<WhatsAppContact | null> {
  const db = await getDb();
  if (!db) return null;
  try {
    const snap = await db.collection(COL).where('phoneNumber', '==', phoneNumber).limit(1).get();
    if (snap.empty) return null;
    return { ...(snap.docs[0].data() as Omit<WhatsAppContact, 'id'>), id: snap.docs[0].id };
  } catch {
    return null;
  }
}

/** Create or update a contact record (upsert by phone number). */
export async function upsertContact(params: {
  phoneNumber: string;
  displayName?: string;
  userId?: string | null;
}): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    const { Timestamp } = await import('firebase-admin/firestore');
    const now = Timestamp.now();
    const existing = await db.collection(COL)
      .where('phoneNumber', '==', params.phoneNumber)
      .limit(1)
      .get();
    if (existing.empty) {
      await db.collection(COL).doc(uuid()).set({
        phoneNumber: params.phoneNumber,
        displayName: params.displayName ?? params.phoneNumber,
        userId: params.userId ?? null,
        optIn: false,
        optInDate: null,
        optOut: false,
        optOutDate: null,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      const updates: Record<string, unknown> = { updatedAt: now };
      if (params.displayName) updates.displayName = params.displayName;
      if (params.userId) updates.userId = params.userId;
      await existing.docs[0].ref.update(updates);
    }
  } catch (e) {
    console.error('[WA Contacts] upsertContact failed:', e);
  }
}

/** Opt a phone number in to WhatsApp notifications. */
export async function optIn(phoneNumber: string, displayName?: string, userId?: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    const { Timestamp } = await import('firebase-admin/firestore');
    const now = Timestamp.now();
    const existing = await db.collection(COL)
      .where('phoneNumber', '==', phoneNumber)
      .limit(1)
      .get();
    if (existing.empty) {
      await db.collection(COL).doc(uuid()).set({
        phoneNumber,
        displayName: displayName ?? phoneNumber,
        userId: userId ?? null,
        optIn: true,
        optInDate: now,
        optOut: false,
        optOutDate: null,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      await existing.docs[0].ref.update({
        optIn: true,
        optInDate: now,
        optOut: false,
        optOutDate: null,
        updatedAt: now,
        ...(displayName ? { displayName } : {}),
        ...(userId ? { userId } : {}),
      });
    }
  } catch (e) {
    console.error('[WA Contacts] optIn failed:', e);
  }
}

/** Opt a phone number out (unsubscribe). All future marketing msgs will be suppressed. */
export async function optOut(phoneNumber: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    const { Timestamp } = await import('firebase-admin/firestore');
    const now = Timestamp.now();
    const existing = await db.collection(COL)
      .where('phoneNumber', '==', phoneNumber)
      .limit(1)
      .get();
    if (existing.empty) {
      await db.collection(COL).doc(uuid()).set({
        phoneNumber,
        displayName: phoneNumber,
        userId: null,
        optIn: false,
        optInDate: null,
        optOut: true,
        optOutDate: now,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      await existing.docs[0].ref.update({ optOut: true, optOutDate: now, updatedAt: now });
    }
  } catch (e) {
    console.error('[WA Contacts] optOut failed:', e);
  }
}

/** True if the message text matches any opt-out keyword. */
export function isOptOutMessage(text: string): boolean {
  const cleaned = text.trim().toUpperCase();
  return ['STOP', 'UNSUBSCRIBE', 'OPTOUT', 'OPT OUT', 'CANCEL', 'QUIT', 'END'].includes(cleaned);
}

/** True if the contact is allowed to receive marketing (MARKETING category) messages. */
export async function canReceiveMarketing(phoneNumber: string): Promise<boolean> {
  const contact = await getWhatsAppContact(phoneNumber);
  if (!contact) return false;
  return contact.optIn === true && contact.optOut !== true;
}
