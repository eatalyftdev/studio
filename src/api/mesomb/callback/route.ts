
import { NextRequest } from 'next/server';
import { getDb } from '@/ai/firebase';
import { POST as handlePost } from '@/app/api/mesomb/callback/route';

/**
 * @fileOverview Mirrored MeSomb Callback Route.
 * Ensures compatibility with legacy webhook configurations by proxying
 * to the main app/api handler.
 */

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
    return handlePost(request);
}
