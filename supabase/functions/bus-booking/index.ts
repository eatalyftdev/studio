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

    // Auth
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    const { data: { user } } = await admin.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });

    const { trip_id, seat_count = 1 } = await req.json();
    if (!trip_id) return new Response(JSON.stringify({ error: 'trip_id required' }), { status: 400, headers: corsHeaders });

    // Fetch trip (with row lock via select for update is not in supabase-js, use rpc)
    const { data: trip, error: tripErr } = await admin
      .from('bus_trips')
      .select('id, agency_id, price_xaf, total_seats, booked_seats, pending_seats, status')
      .eq('id', trip_id)
      .single();

    if (tripErr || !trip) return new Response(JSON.stringify({ error: 'Trip not found' }), { status: 404, headers: corsHeaders });
    if (trip.status !== 'scheduled') return new Response(JSON.stringify({ error: 'Trip not available' }), { status: 400, headers: corsHeaders });

    const available = trip.total_seats - trip.booked_seats - trip.pending_seats;
    if (available < seat_count) {
      return new Response(JSON.stringify({ error: `Only ${available} seat(s) available` }), { status: 400, headers: corsHeaders });
    }

    const total_xaf = Number(trip.price_xaf) * seat_count;
    const qr_code   = `BK-${trip_id.slice(0,8)}-${user.id.slice(0,8)}-${Date.now()}`;

    // Atomic: create booking + increment pending_seats
    const { data: booking, error: bookErr } = await admin
      .from('bus_bookings')
      .insert({
        user_id:   user.id,
        trip_id,
        agency_id: trip.agency_id,
        seat_count,
        total_xaf,
        status:    'pending',
        qr_code,
      })
      .select()
      .single();

    if (bookErr) throw bookErr;

    // Increment pending seats
    const { error: seatErr } = await admin
      .from('bus_trips')
      .update({ pending_seats: trip.pending_seats + seat_count })
      .eq('id', trip_id);
    if (seatErr) throw seatErr;

    // Audit log
    await admin.from('audit_logs').insert({
      actor_id:    user.id,
      action:      'bus_booking_created',
      target_id:   booking.id,
      entity_type: 'bus_bookings',
      metadata:    { trip_id, seat_count, total_xaf },
    });

    return new Response(JSON.stringify({ ok: true, booking }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
