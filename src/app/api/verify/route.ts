import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/api-auth";

// ── Constants ──
const WORKFLOW_ID = "fde07fb0-d987-4283-9ade-dadf446c43d7";
const DIDIT_SESSION_URL = "https://verification.didit.me/v3/session/";

export async function POST(req: NextRequest) {
  // ── User Identification ──
  // Identify the user from auth session first; fallback to body vendorData if provided
  let userId: string | undefined;
  try {
    const authResult = await verifyToken(req);
    if ("decoded" in authResult && authResult.decoded?.uid) {
      userId = authResult.decoded.uid;
    }
  } catch {
    // Unauthenticated or testing call
  }

  const body = await req.json().catch(() => ({}));
  const vendorData = userId || body.vendorData || body.vendor_data || "internal-user-id";
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://eatalyft.cm";
  const callbackUrl = body.callback || `${appUrl}/kyc/return`;

  const apiKey = process.env.DIDIT_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "session_create_failed", detail: "DIDIT_API_KEY is not configured" },
      { status: 503 }
    );
  }

  const res = await fetch(DIDIT_SESSION_URL, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      workflow_id: WORKFLOW_ID,
      vendor_data: vendorData,
      callback: callbackUrl,
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    return NextResponse.json({ error: "session_create_failed", detail }, { status: 502 });
  }

  const session = await res.json();
  // Return ONLY what the client needs
  return NextResponse.json({
    url: session.url,
    session_id: session.session_id,
  });
}
