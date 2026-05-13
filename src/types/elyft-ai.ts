/**
 * @fileOverview EataLyft — Elyft AI (formerly Jarvis) TypeScript Types
 *
 * Shared type definitions for the Elyft AI module, templates, voice
 * preferences, and panel routing.
 */

// ── Panel / Role Types ────────────────────────────────────────────────────────

export type PanelRole =
  | 'admin'
  | 'driver'
  | 'restaurant'
  | 'customer'
  | 'dispatcher'
  | 'vendor'
  | 'agency'
  | 'creator';

export interface SubdomainConfig {
  path: string;
  roles: readonly string[];
  label: string;
  loginPath: string;
  authPaths?: readonly string[];
}

// ── Voice Preferences ─────────────────────────────────────────────────────────

export type ElyftVoiceId = 'elyft_male' | 'elyft_female';

export interface VoiceOption {
  id: ElyftVoiceId;
  label: string;
  pitch: number;   // 0.0 – 2.0
  rate: number;    // 0.1 – 10.0
  genderHint: 'male' | 'female';
}

export const ELYFT_VOICES: VoiceOption[] = [
  {
    id: 'elyft_male',
    label: 'Elyft (Male)',
    pitch: 0.85,
    rate: 1.0,
    genderHint: 'male',
  },
  {
    id: 'elyft_female',
    label: 'Elyft (Female)',
    pitch: 1.15,
    rate: 1.05,
    genderHint: 'female',
  },
];

export interface VoicePreference {
  voiceId: ElyftVoiceId;
  enabled: boolean;
}

export const DEFAULT_VOICE_PREFERENCE: VoicePreference = {
  voiceId: 'elyft_female',
  enabled: false,
};

// ── AI Templates ──────────────────────────────────────────────────────────────

export interface AITemplate {
  id: string;
  name: string;
  role: PanelRole;
  systemPrompt: string;
  /** SEO meta title (max 60 chars) */
  metaTitle: string;
  /** SEO meta description (max 160 chars) */
  metaDescription: string;
  metaKeywords?: string;
  ogImage?: string;
  isActive: boolean;
  createdAt: Date | any;
  updatedAt: Date | any;
}

export type AITemplateInput = Omit<AITemplate, 'id' | 'createdAt' | 'updatedAt'>;

// ── Elyft AI Messages ─────────────────────────────────────────────────────────

export type ElyftMessageRole = 'user' | 'assistant' | 'system';

export interface ElyftMessage {
  id: string;
  threadId: string;
  userId: string;
  role: ElyftMessageRole;
  panelRole: PanelRole;
  content: string;
  createdAt: Date | any;
  isDeleted?: boolean;
}

export interface ElyftThread {
  id: string;
  userId: string;
  panelRole: PanelRole;
  title?: string;
  systemPrompt?: string;
  messageCount: number;
  createdAt: Date | any;
  updatedAt: Date | any;
}

// ── Chat API Request / Response ───────────────────────────────────────────────

export interface ElyftChatRequest {
  message: string;
  threadId?: string;
  panelRole?: PanelRole;
  systemPrompt?: string;
}

export interface ElyftChatResponse {
  ok: boolean;
  reply: string;
  threadId: string;
  messageId: string;
  model: string;
}

// ── Default Meta Tags (fallback when no template is active) ──────────────────

export const DEFAULT_META: Record<PanelRole, { title: string; description: string; keywords: string }> = {
  admin:      { title: 'EataLyft Admin Panel', description: 'Administration dashboard for EataLyft platform management.', keywords: 'eatalyft, admin, dashboard' },
  driver:     { title: 'EataLyft Driver Panel', description: 'Driver dashboard for managing rides, earnings and missions.', keywords: 'eatalyft, driver, rides' },
  restaurant: { title: 'EataLyft Restaurant Panel', description: 'Vendor dashboard for managing menus, orders and payouts.', keywords: 'eatalyft, restaurant, vendor' },
  customer:   { title: 'EataLyft Customer Panel', description: 'Your personal dashboard for rides, orders and wallet.', keywords: 'eatalyft, customer, orders' },
  dispatcher: { title: 'EataLyft Dispatch Center', description: 'Real-time dispatch dashboard for mission management.', keywords: 'eatalyft, dispatch, logistics' },
  vendor:     { title: 'EataLyft Vendor Panel', description: 'Vendor dashboard for managing menus, orders and payouts.', keywords: 'eatalyft, vendor' },
  agency:     { title: 'EataLyft Agency Panel', description: 'Agency management dashboard.', keywords: 'eatalyft, agency' },
  creator:    { title: 'EataLyft Creator Panel', description: 'Creator and influencer dashboard.', keywords: 'eatalyft, creator' },
};
