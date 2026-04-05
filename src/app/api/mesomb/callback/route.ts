export const runtime = "nodejs";
import { NextRequest } from 'next/server';
import { POST as handlePost } from '@/app/api/webhook/mesomb/route';

/**
 * @fileOverview Legacy Webhook Proxy Node.
 * Redirects traffic to the definitive Vercel-native webhook handler
 * to ensure backward compatibility with older dashboard configurations.
 */

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
    return handlePost(request);
}
