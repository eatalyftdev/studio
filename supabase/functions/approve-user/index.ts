import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Verify the caller is an admin
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    const { data: { user: caller } } = await admin.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!caller) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });

    const { data: callerProfile } = await admin.from('profiles').select('role').eq('id', caller.id).single();
    if (!['admin','superadmin'].includes(callerProfile?.role)) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: corsHeaders });
    }

    const { user_id, action = 'approve' } = await req.json();
    if (!user_id) return new Response(JSON.stringify({ error: 'user_id required' }), { status: 400, headers: corsHeaders });

    const newStatus = action === 'reject' ? 'suspended' : 'active';

    // Update profile status
    const { error: updateError } = await admin
      .from('profiles')
      .update({ status: newStatus })
      .eq('id', user_id);
    if (updateError) throw updateError;

    // Audit log
    await admin.from('audit_logs').insert({
      actor_id: caller.id,
      action: `user_${action}d`,
      target_id: user_id,
      entity_type: 'profiles',
      metadata: { new_status: newStatus },
    });

    // Send notification to the user
    if (action === 'approve') {
      await admin.from('notifications').insert({
        user_id,
        title: '🎉 Account Approved!',
        body: 'Your account has been approved. You can now access all features.',
        channel: 'approval',
        data: { action: 'approved' },
      });
    }

    return new Response(JSON.stringify({ ok: true, user_id, status: newStatus }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
