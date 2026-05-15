/**
 * POST /api/elyft/send
 *
 * Admin-only endpoint: send a message through Elyft AI on behalf of any panel.
 * Supports impersonating any userId and any panelRole.
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';
import { Timestamp } from 'firebase-admin/firestore';
import { v4 as uuid } from 'uuid';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withAuth(async (request: NextRequest, decoded) => {
  const isAdmin = ['admin', 'superAdmin', 'super_admin'].includes(decoded.role);
  if (!isAdmin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  let body: { message: string; targetUserId?: string; panelRole?: string; threadId?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }

  const { message, targetUserId = decoded.uid, panelRole = 'admin', threadId = uuid() } = body;
  if (!message?.trim()) return NextResponse.json({ error: 'message required' }, { status: 400 });

  const model = process.env.ELYFT_AI_MODEL ?? 'gemini-2.0-flash';
  const maxTokens = parseInt(process.env.ELYFT_MAX_TOKENS ?? '1000', 10);
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENAI_API_KEY;

  let reply = 'Elyft AI is not configured. Please set GEMINI_API_KEY.';

  if (apiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: message }] }],
          systemInstruction: { parts: [{ text: `You are Elyft AI, the intelligent assistant for EataLyft platform. Current context: ${panelRole} panel. Caller: Admin (${decoded.uid}).` }] },
          generationConfig: { maxOutputTokens: maxTokens },
        }),
      });
      const data = await res.json();
      reply = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'No response generated.';
    } catch (e) {
      reply = 'Error contacting AI service: ' + String(e);
    }
  }

  if (isAdminConfigured()) {
    try {
      const db = getAdminFirestore();
      if (!db) throw new Error('Firestore not initialized');
      const batch = db.batch();
      batch.set(db.collection('elyft_messages').doc(), {
        id: uuid(), threadId, userId: targetUserId, role: 'user', panelRole,
        content: message, sentByAdmin: decoded.uid, createdAt: Timestamp.now(),
      });
      batch.set(db.collection('elyft_messages').doc(), {
        id: uuid(), threadId, userId: targetUserId, role: 'assistant', panelRole,
        content: reply, createdAt: Timestamp.now(),
      });
      await batch.commit();
    } catch (e) {
      console.error('[ElyftAI/send] Firestore write failed:', e);
    }
  }

  return NextResponse.json({ ok: true, reply, threadId, model });
});
