/**
 * @fileOverview EataLyft × Jarvis — Job Callback Receiver
 *
 * Jarvis POSTs here when an async job completes, if you included
 * `callback_url` in the job submission payload.
 *
 * POST /api/jarvis/webhook
 * Body: { job_id, job_type, status, output?, error? }
 */

import { NextRequest, NextResponse } from 'next/server';

interface JarvisCallback {
  job_id: string;
  job_type: string;
  status: 'completed' | 'error' | 'queued';
  output?: string;
  error?: string;
  queued_at?: number;
  completed_at?: number;
}

export async function POST(req: NextRequest) {
  let body: JarvisCallback;
  try {
    body = await req.json() as JarvisCallback;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { job_id, job_type, status, output, error } = body;
  console.log('[Jarvis callback]', { job_id, job_type, status });

  if (status === 'completed') {
    if (job_type === 'ai.complete' && output) {
      // TODO: store AI response in DB, push to client via Socket.IO / SSE, etc.
      // Example: io.to(`user:${userId}`).emit('ai:response', { job_id, output });
    }
  }

  if (status === 'error') {
    console.error('[Jarvis job error]', { job_id, job_type, error });
    // TODO: log to error tracking, alert ops team, etc.
  }

  return NextResponse.json({ received: true, job_id, status });
}
