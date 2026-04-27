/**
 * @fileOverview Jarvis — V1 Stub Helper
 *
 * Most `/api/v1/*` routes ship as Phase-1 stubs: they validate the Bearer
 * key, echo what they received in the contract-defined shape, and return 501.
 * This helper keeps each route file under ~25 lines.
 */

import { NextResponse } from 'next/server';

export interface StubOptions {
  /** Short uppercase intent id, e.g. 'BOOK_RIDE'. */
  intent: string;
  /** Echo of inputs (sanitised — no secrets, no full tokens). */
  received?: Record<string, unknown>;
  /** Free-form note for the Jarvis developer reading the response. */
  todo?: string;
}

/** 501 response with the contract-shape envelope all Jarvis stubs share. */
export function jarvisStub(opts: StubOptions): NextResponse {
  return NextResponse.json(
    {
      success: false,
      stub: true,
      intent: opts.intent,
      message:
        opts.todo ||
        `Endpoint accepted. Executor not yet implemented (Phase 1 stub).`,
      received: opts.received ?? {},
    },
    { status: 501 },
  );
}

/** 400 helper for missing/invalid params. */
export function jarvisBadRequest(error: string): NextResponse {
  return NextResponse.json({ success: false, error }, { status: 400 });
}
