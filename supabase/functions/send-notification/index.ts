import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { user_id, title, body, channel = 'system', data = {}, is_broadcast = false } = await req.json();

    // Persist notification row
    const { error: insertError } = await supabase.from('notifications').insert({
      user_id: is_broadcast ? null : user_id,
      title,
      body,
      channel,
      data,
      is_broadcast,
    });
    if (insertError) throw insertError;

    // Fetch FCM tokens for the user (or all active tokens if broadcast)
    let tokensQuery = supabase.from('device_tokens').select('token, platform').eq('is_active', true);
    if (!is_broadcast && user_id) tokensQuery = tokensQuery.eq('user_id', user_id);

    const { data: tokens } = await tokensQuery;
    if (!tokens?.length) {
      return new Response(JSON.stringify({ ok: true, sent: 0 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const fcmKey = Deno.env.get('FCM_SERVER_KEY');
    if (!fcmKey) {
      return new Response(JSON.stringify({ ok: true, sent: 0, reason: 'FCM_SERVER_KEY not set' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    let sent = 0;
    for (const { token } of tokens) {
      const res = await fetch('https://fcm.googleapis.com/fcm/send', {
        method: 'POST',
        headers: { 'Authorization': `key=${fcmKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: token,
          notification: { title, body },
          data: { ...data, channel },
        }),
      });
      if (res.ok) sent++;
    }

    return new Response(JSON.stringify({ ok: true, sent }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
