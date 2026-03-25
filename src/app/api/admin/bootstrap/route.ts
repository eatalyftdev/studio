import { NextRequest, NextResponse } from 'next/server';
import { bootstrapSuperAdminAction } from '@/app/admin/admin-actions';

export async function POST(req: NextRequest) {
    const result = await bootstrapSuperAdminAction();
    if (result.success) {
        return NextResponse.json({ success: true, message: 'Super admin bootstrapped successfully.' });
    }
    return NextResponse.json({ success: false, error: (result as { error?: string }).error }, { status: 500 });
}
