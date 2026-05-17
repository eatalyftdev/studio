import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-hub-signature-256',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Meta webhook verification (GET)
  if (req.method === 'GET') {
    const url    = new URL(req.url);
    const mode   = url.searchParams.get('hub.mode');
    const token  = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');
    const expected  = Deno.env.get('META_VERIFY_TOKEN') || 'eatalyft-verify';
    if (mode === 'subscribe' && token === expected) {
      return new Response(challenge ?? 'ok', { status: 200 });
    }
    return new Response('Forbidden', { status: 403 });
  }

  try {
    const body = await req.json();

    // Persist raw webhook payload
    await admin.from('jarvis_logs').insert({
      event_type: 'meta_webhook',
      payload:    body,
      level:      'info',
    });

    // Process messages
    const entries = body?.entry ?? [];
    for (const entry of entries) {
      for (const change of entry.changes ?? []) {
        if (change.field !== 'messages') continue;
        const messages = change.value?.messages ?? [];
        const contacts = change.value?.contacts ?? [];

        for (const msg of messages) {
          const phone  = msg.from;
          const waId   = msg.id;
          const type   = msg.type;
          const text   = msg.text?.body ?? '';
          const ts     = new Date(Number(msg.timestamp) * 1000).toISOString();

          // Upsert contact
          const contactName = contacts.find((c: {wa_id: string}) => c.wa_id === phone)?.profile?.name ?? null;
          await admin.from('whatsapp_contacts').upsert(
            [{ phone, name: contactName, opted_in: true }],
            { onConflict: 'phone', ignoreDuplicates: false }
          );

          // Upsert jarvis_user
          await admin.from('jarvis_users').upsert(
            [{ phone, name: contactName, updated_at: ts }],
            { onConflict: 'phone', ignoreDuplicates: false }
          );

          // Persist message
          await admin.from('whatsapp_messages').insert({
            wa_id:     waId,
            phone,
            direction: 'inbound',
            type,
            content:   { text, raw: msg },
            status:    'received',
            created_at: ts,
          });

          // Log to jarvis_chat_logs
          await admin.from('jarvis_chat_logs').insert({
            phone,
            direction: 'inbound',
            message:   text,
            data:      msg,
            created_at: ts,
          });

          // Forward to Jarvis AI bridge if configured
          const jarvisUrl = Deno.env.get('JARVIS_BRIDGE_URL');
          if (jarvisUrl) {
            fetch(`${jarvisUrl}/webhook/wa`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-Jarvis-Key': Deno.env.get('JARVIS_API_KEY') ?? '' },
              body: JSON.stringify({ phone, message: text, waId, type }),
            }).catch(() => {});
          }
        }
      }
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    await admin.from('wa_dead_letter').insert({ payload: {}, error: String(err) }).catch(() => {});
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
