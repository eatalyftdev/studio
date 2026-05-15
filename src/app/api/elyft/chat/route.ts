/**
 * POST /api/elyft/chat
 *
 * Elyft AI chat endpoint. Accepts a user message plus optional threadId and
 * panelRole, then generates a response using Google Gemini via Genkit.
 * Falls back to a default system prompt when no active template exists for
 * the requesting role.
 *
 * Auth: requires a valid session cookie (withAuth middleware).
 * CORS: all eatalyft.cm subdomains + Replit dev domains.
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { v4 as uuid } from 'uuid';
import type { ElyftChatRequest, ElyftChatResponse, PanelRole } from '@/types/elyft-ai';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MODEL = process.env.ELYFT_AI_MODEL ?? 'gemini-2.0-flash';
const MAX_TOKENS = parseInt(process.env.ELYFT_MAX_TOKENS ?? '1000', 10);

const DEFAULT_SYSTEM_PROMPT = `You are Elyft AI, the intelligent assistant for the EataLyft platform. 
You help users with rides, food delivery, logistics, and general platform questions. 
Be concise, helpful and professional. Always stay on-topic for the EataLyft ecosystem.`;

/** Load active template's systemPrompt for a given role from Firestore. */
async function loadSystemPrompt(panelRole: PanelRole): Promise<string> {
  try {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_KEY) return DEFAULT_SYSTEM_PROMPT;
    const db = getAdminFirestore();
    if (!db) return DEFAULT_SYSTEM_PROMPT;
    const snap = await db
      .collection('ai_templates')
      .where('role', '==', panelRole)
      .where('isActive', '==', true)
      .orderBy('updatedAt', 'desc')
      .limit(1)
      .get();
    if (!snap.empty) {
      const data = snap.docs[0].data();
      if (data.systemPrompt) return data.systemPrompt as string;
    }
  } catch {}
  return DEFAULT_SYSTEM_PROMPT;
}

async function callGemini(systemPrompt: string, userMessage: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENAI_API_KEY;
  if (!apiKey) {
    return 'Elyft AI is not configured yet. Please set GEMINI_API_KEY in your environment to enable AI responses.';
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
  const body = {
    contents: [{ role: 'user', parts: [{ text: userMessage }] }],
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: { maxOutputTokens: MAX_TOKENS },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => 'unknown');
    console.error('[ElyftAI] Gemini API error:', res.status, err);
    return 'I encountered an error processing your request. Please try again shortly.';
  }

  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'No response generated.';
}

export const POST = withAuth(async (request: NextRequest, decoded) => {
  let body: ElyftChatRequest;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const { message, panelRole = 'customer', systemPrompt: overridePrompt } = body;
  if (!message || typeof message !== 'string' || message.trim().length === 0) {
    return NextResponse.json({ error: 'message_required' }, { status: 400 });
  }
  const safeMessage = message.slice(0, 4096);

  // Resolve system prompt (override > active template > default)
  const systemPrompt = overridePrompt ?? await loadSystemPrompt(panelRole as PanelRole);

  // Generate reply
  const reply = await callGemini(systemPrompt, safeMessage);

  // Persist to Firestore (fire-and-forget — don't block the response)
  const threadId = body.threadId ?? uuid();
  const messageId = uuid();

  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    try {
      const db = getAdminFirestore();
      if (!db) throw new Error('Firestore not initialized');
      const batch = db.batch();

      // User message
      batch.set(db.collection('elyft_messages').doc(), {
        id: uuid(),
        threadId,
        userId: decoded.uid,
        role: 'user',
        panelRole,
        content: safeMessage,
        createdAt: Timestamp.now(),
      });

      // Assistant reply
      batch.set(db.collection('elyft_messages').doc(messageId), {
        id: messageId,
        threadId,
        userId: decoded.uid,
        role: 'assistant',
        panelRole,
        content: reply,
        createdAt: Timestamp.now(),
      });

      // Upsert thread
      batch.set(db.collection('elyft_threads').doc(threadId), {
        userId: decoded.uid,
        panelRole,
        messageCount: FieldValue.increment(2),
        updatedAt: Timestamp.now(),
      }, { merge: true });

      await batch.commit();
    } catch (e) {
      console.error('[ElyftAI] Firestore write failed:', e);
    }
  }

  const response: ElyftChatResponse = {
    ok: true,
    reply,
    threadId,
    messageId,
    model: MODEL,
  };

  return NextResponse.json(response);
});
