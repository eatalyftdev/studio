-- ============================================================
-- EataLyft — RLS Policies (011)
-- Faithfully translates every Firestore security rule into
-- PostgreSQL Row Level Security policies.
-- Depends on: 010_rls_helpers.sql
-- ============================================================

-- ── PROFILES ─────────────────────────────────────────────────
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin() OR public.is_accountant() OR public.is_dispatch());

CREATE POLICY "profiles_insert" ON public.profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "profiles_update" ON public.profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin() OR public.is_dispatch());

CREATE POLICY "profiles_delete" ON public.profiles FOR DELETE
  USING (public.is_admin());

-- ── DRIVER PROFILES ──────────────────────────────────────────
CREATE POLICY "driver_profiles_select" ON public.driver_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "driver_profiles_insert" ON public.driver_profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "driver_profiles_update" ON public.driver_profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "driver_profiles_delete" ON public.driver_profiles FOR DELETE
  USING (public.is_admin());

-- ── HANDYMAN PROFILES ────────────────────────────────────────
CREATE POLICY "handyman_profiles_select" ON public.handyman_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "handyman_profiles_insert" ON public.handyman_profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "handyman_profiles_update" ON public.handyman_profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "handyman_profiles_delete" ON public.handyman_profiles FOR DELETE
  USING (public.is_admin());

-- ── NANNY PROFILES ───────────────────────────────────────────
CREATE POLICY "nanny_profiles_select" ON public.nanny_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "nanny_profiles_insert" ON public.nanny_profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "nanny_profiles_update" ON public.nanny_profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "nanny_profiles_delete" ON public.nanny_profiles FOR DELETE
  USING (public.is_admin());

-- ── MAID PROFILES ────────────────────────────────────────────
CREATE POLICY "maid_profiles_select" ON public.maid_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "maid_profiles_insert" ON public.maid_profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "maid_profiles_update" ON public.maid_profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "maid_profiles_delete" ON public.maid_profiles FOR DELETE
  USING (public.is_admin());

-- ── HOTEL PROFILES ───────────────────────────────────────────
CREATE POLICY "hotel_profiles_select" ON public.hotel_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "hotel_profiles_insert" ON public.hotel_profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "hotel_profiles_update" ON public.hotel_profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "hotel_profiles_delete" ON public.hotel_profiles FOR DELETE
  USING (public.is_admin());

-- ── AGENCY PROFILES ──────────────────────────────────────────
CREATE POLICY "agency_profiles_select" ON public.agency_profiles FOR SELECT
  USING (TRUE);  -- public read

CREATE POLICY "agency_profiles_insert" ON public.agency_profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "agency_profiles_update" ON public.agency_profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "agency_profiles_delete" ON public.agency_profiles FOR DELETE
  USING (public.is_admin());

-- ── AGENT PROFILES ───────────────────────────────────────────
CREATE POLICY "agent_profiles_select" ON public.agent_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "agent_profiles_insert" ON public.agent_profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "agent_profiles_update" ON public.agent_profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "agent_profiles_delete" ON public.agent_profiles FOR DELETE
  USING (public.is_admin());

-- ── SUB-AGENT PROFILES ───────────────────────────────────────
CREATE POLICY "sub_agent_profiles_select" ON public.sub_agent_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin() OR
         public.is_agency_staff(agency_id));

CREATE POLICY "sub_agent_profiles_insert" ON public.sub_agent_profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "sub_agent_profiles_update" ON public.sub_agent_profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "sub_agent_profiles_delete" ON public.sub_agent_profiles FOR DELETE
  USING (public.is_admin());

-- ── ACCOUNTANT / DISPATCHER / ADMIN PROFILES ─────────────────
CREATE POLICY "accountant_profiles_select" ON public.accountant_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_superadmin());

CREATE POLICY "accountant_profiles_write" ON public.accountant_profiles FOR ALL
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

CREATE POLICY "dispatcher_profiles_select" ON public.dispatcher_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "dispatcher_profiles_write" ON public.dispatcher_profiles FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "admin_profiles_select" ON public.admin_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_superadmin());

CREATE POLICY "admin_profiles_write" ON public.admin_profiles FOR ALL
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- ── INFLUENCER PROFILES ──────────────────────────────────────
CREATE POLICY "influencer_profiles_select" ON public.influencer_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin() OR public.is_accountant());

CREATE POLICY "influencer_profiles_insert" ON public.influencer_profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "influencer_profiles_update" ON public.influencer_profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "influencer_profiles_delete" ON public.influencer_profiles FOR DELETE
  USING (public.is_admin());

-- ── WALLETS ──────────────────────────────────────────────────
CREATE POLICY "wallets_select" ON public.wallets FOR SELECT
  USING (user_id = public.app_uid() OR public.is_finance_role());

-- Balance updates go through server-side RPCs only
CREATE POLICY "wallets_insert" ON public.wallets FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "wallets_update" ON public.wallets FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "wallets_delete" ON public.wallets FOR DELETE
  USING (public.is_admin());

-- ── WALLET TRANSACTIONS ──────────────────────────────────────
CREATE POLICY "wallet_tx_select" ON public.wallet_transactions FOR SELECT
  USING (
    user_id = public.app_uid() OR
    public.is_finance_role() OR
    public.is_influencer()
  );

-- Transactions are immutable — only server writes via superuser
CREATE POLICY "wallet_tx_insert" ON public.wallet_transactions FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "wallet_tx_no_update" ON public.wallet_transactions FOR UPDATE
  USING (FALSE);

CREATE POLICY "wallet_tx_delete" ON public.wallet_transactions FOR DELETE
  USING (public.is_superadmin());

-- ── RIDES ────────────────────────────────────────────────────
CREATE POLICY "rides_select" ON public.rides FOR SELECT
  USING (
    user_id   = public.app_uid() OR
    driver_id = public.app_uid() OR
    public.is_admin() OR
    public.is_accountant() OR
    public.is_dispatch()
  );

CREATE POLICY "rides_insert" ON public.rides FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "rides_update" ON public.rides FOR UPDATE
  USING (
    user_id   = public.app_uid() OR
    driver_id = public.app_uid() OR
    public.is_admin() OR
    public.is_dispatch()
  );

CREATE POLICY "rides_delete" ON public.rides FOR DELETE
  USING (public.is_admin());

-- ── DRIVER REQUESTS ──────────────────────────────────────────
CREATE POLICY "driver_requests_select" ON public.driver_requests FOR SELECT
  USING (driver_id = public.app_uid() OR public.is_admin() OR public.is_dispatch());

CREATE POLICY "driver_requests_insert" ON public.driver_requests FOR INSERT
  WITH CHECK (driver_id = public.app_uid() OR public.is_admin());

CREATE POLICY "driver_requests_update" ON public.driver_requests FOR UPDATE
  USING (driver_id = public.app_uid() OR public.is_admin() OR public.is_dispatch());

CREATE POLICY "driver_requests_delete" ON public.driver_requests FOR DELETE
  USING (public.is_admin());

-- ── PARCELS ──────────────────────────────────────────────────
CREATE POLICY "parcels_select" ON public.parcels FOR SELECT
  USING (
    user_id  = public.app_uid() OR
    agent_id = public.app_uid() OR
    public.is_admin() OR
    public.is_accountant() OR
    public.is_dispatch()
  );

CREATE POLICY "parcels_insert" ON public.parcels FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "parcels_update" ON public.parcels FOR UPDATE
  USING (
    user_id  = public.app_uid() OR
    agent_id = public.app_uid() OR
    public.is_admin() OR
    public.is_dispatch()
  );

CREATE POLICY "parcels_delete" ON public.parcels FOR DELETE
  USING (public.is_admin());

-- ── ORDERS & DELIVERIES ──────────────────────────────────────
CREATE POLICY "orders_select" ON public.orders FOR SELECT
  USING (
    customer_uid = public.app_uid() OR
    public.is_admin() OR
    public.is_dispatch()
  );

CREATE POLICY "orders_insert" ON public.orders FOR INSERT
  WITH CHECK (public.is_authenticated());

CREATE POLICY "orders_update" ON public.orders FOR UPDATE
  USING (public.is_admin() OR public.is_dispatch());

CREATE POLICY "orders_delete" ON public.orders FOR DELETE
  USING (public.is_admin());

CREATE POLICY "deliveries_select" ON public.deliveries FOR SELECT
  USING (
    customer_uid = public.app_uid() OR
    public.is_admin() OR
    public.is_dispatch()
  );

CREATE POLICY "deliveries_insert" ON public.deliveries FOR INSERT
  WITH CHECK (public.is_authenticated());

CREATE POLICY "deliveries_update" ON public.deliveries FOR UPDATE
  USING (public.is_admin() OR public.is_dispatch());

CREATE POLICY "deliveries_delete" ON public.deliveries FOR DELETE
  USING (public.is_admin());

-- ── BUS TRIPS ────────────────────────────────────────────────
CREATE POLICY "bus_trips_select" ON public.bus_trips FOR SELECT
  USING (TRUE);  -- public read (schedules visible to all)

CREATE POLICY "bus_trips_insert" ON public.bus_trips FOR INSERT
  WITH CHECK (public.is_agency_staff(agency_id) OR public.is_admin());

CREATE POLICY "bus_trips_update" ON public.bus_trips FOR UPDATE
  USING (public.is_agency_staff(agency_id) OR public.is_admin());

CREATE POLICY "bus_trips_delete" ON public.bus_trips FOR DELETE
  USING (public.is_admin());

-- ── BUS BOOKINGS ─────────────────────────────────────────────
CREATE POLICY "bus_bookings_select" ON public.bus_bookings FOR SELECT
  USING (
    user_id = public.app_uid() OR
    public.is_agency_staff(agency_id) OR
    public.is_admin() OR
    public.is_accountant()
  );

CREATE POLICY "bus_bookings_insert" ON public.bus_bookings FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "bus_bookings_update" ON public.bus_bookings FOR UPDATE
  USING (
    user_id = public.app_uid() OR
    public.is_agency_staff(agency_id) OR
    public.is_admin()
  );

CREATE POLICY "bus_bookings_delete" ON public.bus_bookings FOR DELETE
  USING (public.is_admin());

-- ── VENDORS (FOOD) ────────────────────────────────────────────
CREATE POLICY "vendors_select" ON public.vendors FOR SELECT
  USING (TRUE);  -- public listing

CREATE POLICY "vendors_insert" ON public.vendors FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "vendors_update" ON public.vendors FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin() OR public.is_dispatch());

CREATE POLICY "vendors_delete" ON public.vendors FOR DELETE
  USING (public.is_admin());

-- ── VENDOR PROFILES (alias table from init-db) ───────────────
CREATE POLICY "vendor_profiles_select" ON public.vendor_profiles FOR SELECT
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "vendor_profiles_insert" ON public.vendor_profiles FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "vendor_profiles_update" ON public.vendor_profiles FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin() OR public.is_dispatch());

CREATE POLICY "vendor_profiles_delete" ON public.vendor_profiles FOR DELETE
  USING (public.is_admin());

-- ── MENU ITEMS ────────────────────────────────────────────────
CREATE POLICY "menu_items_select" ON public.menu_items FOR SELECT
  USING (TRUE);  -- public read

CREATE POLICY "menu_items_insert" ON public.menu_items FOR INSERT
  WITH CHECK (
    vendor_id = public.app_uid() OR public.is_admin()
  );

CREATE POLICY "menu_items_update" ON public.menu_items FOR UPDATE
  USING (vendor_id = public.app_uid() OR public.is_admin());

CREATE POLICY "menu_items_delete" ON public.menu_items FOR DELETE
  USING (vendor_id = public.app_uid() OR public.is_admin());

-- ── FOOD ORDERS ───────────────────────────────────────────────
CREATE POLICY "food_orders_select" ON public.food_orders FOR SELECT
  USING (
    user_id   = public.app_uid() OR
    vendor_id = public.app_uid() OR
    agent_id  = public.app_uid() OR
    public.is_admin() OR
    public.is_dispatch()
  );

CREATE POLICY "food_orders_insert" ON public.food_orders FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "food_orders_update" ON public.food_orders FOR UPDATE
  USING (
    user_id   = public.app_uid() OR
    vendor_id = public.app_uid() OR
    agent_id  = public.app_uid() OR
    public.is_admin() OR
    public.is_dispatch()
  );

CREATE POLICY "food_orders_delete" ON public.food_orders FOR DELETE
  USING (public.is_admin());

-- ── HOTELS ───────────────────────────────────────────────────
CREATE POLICY "hotels_select" ON public.hotels FOR SELECT
  USING (TRUE);  -- public listing

CREATE POLICY "hotels_insert" ON public.hotels FOR INSERT
  WITH CHECK (id = public.app_uid() OR public.is_admin());

CREATE POLICY "hotels_update" ON public.hotels FOR UPDATE
  USING (id = public.app_uid() OR public.is_admin());

CREATE POLICY "hotels_delete" ON public.hotels FOR DELETE
  USING (public.is_admin());

-- ── HOTEL ROOMS ───────────────────────────────────────────────
CREATE POLICY "hotel_rooms_select" ON public.hotel_rooms FOR SELECT
  USING (TRUE);  -- public listing

CREATE POLICY "hotel_rooms_insert" ON public.hotel_rooms FOR INSERT
  WITH CHECK (hotel_id = public.app_uid() OR public.is_admin());

CREATE POLICY "hotel_rooms_update" ON public.hotel_rooms FOR UPDATE
  USING (hotel_id = public.app_uid() OR public.is_admin());

CREATE POLICY "hotel_rooms_delete" ON public.hotel_rooms FOR DELETE
  USING (hotel_id = public.app_uid() OR public.is_admin());

-- ── HOTEL BOOKINGS ────────────────────────────────────────────
CREATE POLICY "hotel_bookings_select" ON public.hotel_bookings FOR SELECT
  USING (
    user_id  = public.app_uid() OR
    hotel_id = public.app_uid() OR
    public.is_admin() OR
    public.is_dispatch() OR
    public.is_accountant()
  );

CREATE POLICY "hotel_bookings_insert" ON public.hotel_bookings FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "hotel_bookings_update" ON public.hotel_bookings FOR UPDATE
  USING (
    user_id  = public.app_uid() OR
    hotel_id = public.app_uid() OR
    public.is_admin() OR
    public.is_dispatch()
  );

CREATE POLICY "hotel_bookings_delete" ON public.hotel_bookings FOR DELETE
  USING (public.is_admin());

-- ── SERVICE JOBS ──────────────────────────────────────────────
CREATE POLICY "service_jobs_select" ON public.service_jobs FOR SELECT
  USING (TRUE);  -- public listings (providers discover jobs)

CREATE POLICY "service_jobs_insert" ON public.service_jobs FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "service_jobs_update" ON public.service_jobs FOR UPDATE
  USING (
    user_id     = public.app_uid() OR
    provider_id = public.app_uid() OR
    public.is_admin() OR
    public.is_dispatch()
  );

CREATE POLICY "service_jobs_delete" ON public.service_jobs FOR DELETE
  USING (public.is_admin());

-- ── USER ADDRESSES ────────────────────────────────────────────
CREATE POLICY "user_addresses_select" ON public.user_addresses FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "user_addresses_insert" ON public.user_addresses FOR INSERT
  WITH CHECK (user_id = public.app_uid());

CREATE POLICY "user_addresses_update" ON public.user_addresses FOR UPDATE
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "user_addresses_delete" ON public.user_addresses FOR DELETE
  USING (user_id = public.app_uid() OR public.is_admin());

-- ── PAYMENT METHODS ───────────────────────────────────────────
CREATE POLICY "payment_methods_all" ON public.payment_methods FOR ALL
  USING (user_id = public.app_uid() OR public.is_admin())
  WITH CHECK (user_id = public.app_uid() OR public.is_admin());

-- ── CHATS ─────────────────────────────────────────────────────
CREATE POLICY "chats_select" ON public.chats FOR SELECT
  USING (
    public.app_uid() = ANY(participants) OR
    public.is_admin() OR
    public.is_dispatch() OR
    public.is_accountant()
  );

CREATE POLICY "chats_insert" ON public.chats FOR INSERT
  WITH CHECK (public.app_uid() = ANY(participants));

CREATE POLICY "chats_update" ON public.chats FOR UPDATE
  USING (
    public.is_admin() OR
    public.is_dispatch() OR
    public.app_uid() = ANY(participants)
  );

CREATE POLICY "chats_delete" ON public.chats FOR DELETE
  USING (public.is_superadmin());

-- ── CHAT MESSAGES ─────────────────────────────────────────────
CREATE POLICY "chat_messages_select" ON public.chat_messages FOR SELECT
  USING (
    sender_id = public.app_uid() OR
    public.is_admin() OR
    public.is_dispatch() OR
    public.is_accountant() OR
    EXISTS (
      SELECT 1 FROM public.chats
      WHERE id = chat_id AND public.app_uid() = ANY(participants)
    )
  );

CREATE POLICY "chat_messages_insert" ON public.chat_messages FOR INSERT
  WITH CHECK (
    sender_id = public.app_uid() AND
    EXISTS (
      SELECT 1 FROM public.chats
      WHERE id = chat_id AND public.app_uid() = ANY(participants)
    )
  );

CREATE POLICY "chat_messages_update" ON public.chat_messages FOR UPDATE
  USING (public.is_admin() OR sender_id = public.app_uid());

CREATE POLICY "chat_messages_delete" ON public.chat_messages FOR DELETE
  USING (public.is_superadmin());

-- ── SUPPORT TICKETS ───────────────────────────────────────────
CREATE POLICY "support_tickets_select" ON public.support_tickets FOR SELECT
  USING (
    user_id = public.app_uid() OR
    public.is_admin() OR
    public.is_accountant()
  );

CREATE POLICY "support_tickets_insert" ON public.support_tickets FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "support_tickets_update" ON public.support_tickets FOR UPDATE
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "support_tickets_delete" ON public.support_tickets FOR DELETE
  USING (public.is_admin());

-- ── TICKET REPLIES ────────────────────────────────────────────
CREATE POLICY "ticket_replies_select" ON public.ticket_replies FOR SELECT
  USING (
    author_id = public.app_uid() OR
    public.is_admin() OR
    public.is_accountant() OR
    EXISTS (
      SELECT 1 FROM public.support_tickets
      WHERE id = ticket_id AND user_id = public.app_uid()
    )
  );

CREATE POLICY "ticket_replies_insert" ON public.ticket_replies FOR INSERT
  WITH CHECK (
    author_id = public.app_uid() AND (
      public.is_admin() OR
      EXISTS (
        SELECT 1 FROM public.support_tickets
        WHERE id = ticket_id AND user_id = public.app_uid()
      )
    )
  );

CREATE POLICY "ticket_replies_delete" ON public.ticket_replies FOR DELETE
  USING (public.is_admin());

-- ── PROMO CODES ───────────────────────────────────────────────
CREATE POLICY "promo_codes_select" ON public.promo_codes FOR SELECT
  USING (TRUE);  -- public read

CREATE POLICY "promo_codes_insert" ON public.promo_codes FOR INSERT
  WITH CHECK (
    (public.is_influencer() AND creator_id = public.app_uid()) OR
    public.is_admin()
  );

CREATE POLICY "promo_codes_update" ON public.promo_codes FOR UPDATE
  USING (
    (public.is_influencer() AND creator_id = public.app_uid()) OR
    public.is_admin()
  );

CREATE POLICY "promo_codes_delete" ON public.promo_codes FOR DELETE
  USING (
    (public.is_influencer() AND creator_id = public.app_uid()) OR
    public.is_admin()
  );

-- ── PROMO USAGE ───────────────────────────────────────────────
CREATE POLICY "promo_usage_select" ON public.promo_usage FOR SELECT
  USING (
    user_id = public.app_uid() OR
    public.is_admin() OR
    public.is_accountant() OR
    EXISTS (
      SELECT 1 FROM public.promo_codes
      WHERE id = promo_id AND creator_id = public.app_uid()
    )
  );

CREATE POLICY "promo_usage_insert" ON public.promo_usage FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "promo_usage_update" ON public.promo_usage FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "promo_usage_delete" ON public.promo_usage FOR DELETE
  USING (public.is_admin());

-- ── AGENCY STATIONS ───────────────────────────────────────────
CREATE POLICY "agency_stations_select" ON public.agency_stations FOR SELECT
  USING (public.is_agency_staff(agency_id) OR public.is_admin());

CREATE POLICY "agency_stations_insert" ON public.agency_stations FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "agency_stations_update" ON public.agency_stations FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "agency_stations_delete" ON public.agency_stations FOR DELETE
  USING (public.is_admin());

-- ── AGENCY INVITES ────────────────────────────────────────────
CREATE POLICY "agency_invites_select" ON public.agency_invites FOR SELECT
  USING (
    public.is_admin() OR
    public.is_agency_staff(agency_id) OR
    accepted_by = public.app_uid()
  );

CREATE POLICY "agency_invites_insert" ON public.agency_invites FOR INSERT
  WITH CHECK (public.is_admin() OR public.is_agency_owner(agency_id));

CREATE POLICY "agency_invites_update" ON public.agency_invites FOR UPDATE
  USING (
    public.is_admin() OR
    public.is_agency_owner(agency_id) OR
    accepted_by = public.app_uid()
  );

CREATE POLICY "agency_invites_delete" ON public.agency_invites FOR DELETE
  USING (public.is_admin() OR public.is_agency_owner(agency_id));

-- ── FLEET & FLEET ASSETS ──────────────────────────────────────
CREATE POLICY "fleet_select" ON public.fleet FOR SELECT
  USING (TRUE);  -- public read

CREATE POLICY "fleet_insert" ON public.fleet FOR INSERT
  WITH CHECK (public.is_agency_staff(agency_id) OR public.is_admin());

CREATE POLICY "fleet_update" ON public.fleet FOR UPDATE
  USING (public.is_agency_staff(agency_id) OR public.is_admin());

CREATE POLICY "fleet_delete" ON public.fleet FOR DELETE
  USING (public.is_admin());

CREATE POLICY "fleet_assets_select" ON public.fleet_assets FOR SELECT
  USING (TRUE);  -- public read

CREATE POLICY "fleet_assets_insert" ON public.fleet_assets FOR INSERT
  WITH CHECK (public.is_agency_staff(agency_id) OR public.is_admin());

CREATE POLICY "fleet_assets_update" ON public.fleet_assets FOR UPDATE
  USING (public.is_agency_staff(agency_id) OR public.is_admin());

CREATE POLICY "fleet_assets_delete" ON public.fleet_assets FOR DELETE
  USING (public.is_admin());

-- ── NOTIFICATIONS ─────────────────────────────────────────────
CREATE POLICY "notifications_select" ON public.notifications FOR SELECT
  USING (user_id = public.app_uid() OR is_broadcast = TRUE OR public.is_admin());

CREATE POLICY "notifications_update" ON public.notifications FOR UPDATE
  USING (user_id = public.app_uid());  -- mark as read

-- Insert/delete = service role (admin) only
CREATE POLICY "notifications_insert" ON public.notifications FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "notifications_delete" ON public.notifications FOR DELETE
  USING (user_id = public.app_uid() OR public.is_admin());

-- ── DEVICE TOKENS ─────────────────────────────────────────────
CREATE POLICY "device_tokens_all" ON public.device_tokens FOR ALL
  USING (user_id = public.app_uid() OR public.is_admin())
  WITH CHECK (user_id = public.app_uid() OR public.is_admin());

-- ── AUDIT LOGS ────────────────────────────────────────────────
CREATE POLICY "audit_logs_select" ON public.audit_logs FOR SELECT
  USING (public.is_superadmin() OR (public.is_admin() AND public.admin_has_permission('settings')));

CREATE POLICY "audit_logs_insert" ON public.audit_logs FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "audit_logs_no_update" ON public.audit_logs FOR UPDATE
  USING (FALSE);

CREATE POLICY "audit_logs_no_delete" ON public.audit_logs FOR DELETE
  USING (FALSE);

-- ── AUDITS ────────────────────────────────────────────────────
CREATE POLICY "audits_select" ON public.audits FOR SELECT
  USING (
    public.is_admin() OR
    public.is_accountant() OR
    (agency_id IS NOT NULL AND public.is_agency_staff(agency_id))
  );

-- Write: server only (admin)
CREATE POLICY "audits_insert" ON public.audits FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "audits_no_update" ON public.audits FOR UPDATE
  USING (FALSE);

-- ── SERVER LOGS ───────────────────────────────────────────────
CREATE POLICY "server_logs_select" ON public.server_logs FOR SELECT
  USING (public.is_admin() OR public.is_accountant());

CREATE POLICY "server_logs_insert" ON public.server_logs FOR INSERT
  WITH CHECK (public.is_authenticated());

CREATE POLICY "server_logs_no_update" ON public.server_logs FOR UPDATE
  USING (FALSE);

CREATE POLICY "server_logs_no_delete" ON public.server_logs FOR DELETE
  USING (FALSE);

-- ── DISPATCH LOGS ─────────────────────────────────────────────
CREATE POLICY "dispatch_logs_select" ON public.dispatch_logs FOR SELECT
  USING (public.is_dispatch() OR public.is_admin() OR public.is_accountant());

CREATE POLICY "dispatch_logs_insert" ON public.dispatch_logs FOR INSERT
  WITH CHECK (public.is_dispatch() OR public.is_admin());

CREATE POLICY "dispatch_logs_no_update" ON public.dispatch_logs FOR UPDATE
  USING (FALSE);

-- ── JARVIS / AI TABLES ────────────────────────────────────────
CREATE POLICY "jarvis_users_select" ON public.jarvis_users FOR SELECT
  USING (public.is_admin());

CREATE POLICY "jarvis_users_no_write" ON public.jarvis_users FOR INSERT
  WITH CHECK (FALSE);

CREATE POLICY "jarvis_chat_logs_select" ON public.jarvis_chat_logs FOR SELECT
  USING (public.is_admin());

CREATE POLICY "jarvis_chat_logs_no_write" ON public.jarvis_chat_logs FOR INSERT
  WITH CHECK (FALSE);

CREATE POLICY "jarvis_logs_select" ON public.jarvis_logs FOR SELECT
  USING (public.is_admin() OR public.is_accountant());

CREATE POLICY "jarvis_logs_no_write" ON public.jarvis_logs FOR INSERT
  WITH CHECK (FALSE);

CREATE POLICY "jarvis_metrics_select" ON public.jarvis_metrics FOR SELECT
  USING (public.is_admin() OR public.is_accountant());

CREATE POLICY "jarvis_metrics_no_write" ON public.jarvis_metrics FOR INSERT
  WITH CHECK (FALSE);

CREATE POLICY "whatsapp_bookings_select" ON public.whatsapp_bookings FOR SELECT
  USING (public.is_admin());

CREATE POLICY "whatsapp_bookings_no_write" ON public.whatsapp_bookings FOR INSERT
  WITH CHECK (FALSE);

-- ── ELYFT THREADS ─────────────────────────────────────────────
CREATE POLICY "elyft_threads_select" ON public.elyft_threads FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "elyft_threads_insert" ON public.elyft_threads FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "elyft_threads_update" ON public.elyft_threads FOR UPDATE
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "elyft_threads_delete" ON public.elyft_threads FOR DELETE
  USING (public.is_admin());

-- ── ELYFT MESSAGES ────────────────────────────────────────────
CREATE POLICY "elyft_messages_select" ON public.elyft_messages FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "elyft_messages_insert" ON public.elyft_messages FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "elyft_messages_update" ON public.elyft_messages FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "elyft_messages_delete" ON public.elyft_messages FOR DELETE
  USING (public.is_admin());

-- ── AI TEMPLATES ──────────────────────────────────────────────
CREATE POLICY "ai_templates_select" ON public.ai_templates FOR SELECT
  USING (public.is_authenticated());

CREATE POLICY "ai_templates_write" ON public.ai_templates FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── WHATSAPP TABLES ───────────────────────────────────────────
CREATE POLICY "whatsapp_messages_select" ON public.whatsapp_messages FOR SELECT
  USING (public.is_admin());

CREATE POLICY "whatsapp_messages_no_write" ON public.whatsapp_messages FOR INSERT
  WITH CHECK (FALSE);

CREATE POLICY "whatsapp_templates_select" ON public.whatsapp_templates FOR SELECT
  USING (public.is_authenticated());

CREATE POLICY "whatsapp_templates_write" ON public.whatsapp_templates FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "whatsapp_contacts_select" ON public.whatsapp_contacts FOR SELECT
  USING (public.is_admin());

CREATE POLICY "whatsapp_contacts_no_write" ON public.whatsapp_contacts FOR INSERT
  WITH CHECK (FALSE);

CREATE POLICY "wa_dead_letter_select" ON public.wa_dead_letter FOR SELECT
  USING (public.is_admin());

CREATE POLICY "wa_dead_letter_no_write" ON public.wa_dead_letter FOR INSERT
  WITH CHECK (FALSE);

-- ── CREATOR HUB ───────────────────────────────────────────────
CREATE POLICY "creator_stats_select" ON public.creator_stats FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "creator_stats_write" ON public.creator_stats FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "creator_leaderboard_select" ON public.creator_leaderboard FOR SELECT
  USING (public.is_influencer() OR public.is_admin());

CREATE POLICY "creator_leaderboard_write" ON public.creator_leaderboard FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "creator_milestones_select" ON public.creator_milestones FOR SELECT
  USING (public.is_influencer() OR public.is_admin());

CREATE POLICY "creator_milestones_write" ON public.creator_milestones FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "creator_progress_select" ON public.creator_progress FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "creator_progress_write" ON public.creator_progress FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "creator_payouts_select" ON public.creator_payouts FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "creator_payouts_insert" ON public.creator_payouts FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_influencer());

CREATE POLICY "creator_payouts_update" ON public.creator_payouts FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "creator_payouts_delete" ON public.creator_payouts FOR DELETE
  USING (public.is_admin());

CREATE POLICY "creator_requests_select" ON public.creator_requests FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "creator_requests_insert" ON public.creator_requests FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_influencer());

CREATE POLICY "creator_requests_update" ON public.creator_requests FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "creator_requests_delete" ON public.creator_requests FOR DELETE
  USING (public.is_admin());

CREATE POLICY "creator_reward_catalog_select" ON public.creator_reward_catalog FOR SELECT
  USING (public.is_influencer() OR public.is_admin());

CREATE POLICY "creator_reward_catalog_write" ON public.creator_reward_catalog FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "creator_referrals_select" ON public.creator_referrals FOR SELECT
  USING (referrer_id = public.app_uid() OR public.is_admin());

CREATE POLICY "creator_referrals_write" ON public.creator_referrals FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── APP SETTINGS ──────────────────────────────────────────────
CREATE POLICY "app_settings_select" ON public.app_settings FOR SELECT
  USING (public.is_authenticated());

CREATE POLICY "app_settings_write" ON public.app_settings FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── SYSTEM ROLES ──────────────────────────────────────────────
CREATE POLICY "system_roles_select" ON public.system_roles FOR SELECT
  USING (public.is_admin());

CREATE POLICY "system_roles_insert" ON public.system_roles FOR INSERT
  WITH CHECK (public.is_superadmin());

CREATE POLICY "system_roles_update" ON public.system_roles FOR UPDATE
  USING (public.is_superadmin() AND NOT is_system);

CREATE POLICY "system_roles_delete" ON public.system_roles FOR DELETE
  USING (public.is_superadmin() AND NOT is_system);

-- ── SUBSCRIPTION PLANS ────────────────────────────────────────
CREATE POLICY "subscription_plans_select" ON public.subscription_plans FOR SELECT
  USING (TRUE);  -- public read

CREATE POLICY "subscription_plans_write" ON public.subscription_plans FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── RIDE SUBSCRIPTIONS ────────────────────────────────────────
CREATE POLICY "ride_subscriptions_select" ON public.ride_subscriptions FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin() OR public.is_accountant());

CREATE POLICY "ride_subscriptions_insert" ON public.ride_subscriptions FOR INSERT
  WITH CHECK (user_id = public.app_uid());

CREATE POLICY "ride_subscriptions_update" ON public.ride_subscriptions FOR UPDATE
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "ride_subscriptions_delete" ON public.ride_subscriptions FOR DELETE
  USING (public.is_admin());

-- ── PLATFORM FEES & WEBHOOK LOGS ─────────────────────────────
CREATE POLICY "platform_fees_select" ON public.platform_fees FOR SELECT
  USING (public.is_admin() OR public.is_accountant());

CREATE POLICY "platform_fees_no_write" ON public.platform_fees FOR INSERT
  WITH CHECK (FALSE);

CREATE POLICY "webhook_logs_select" ON public.webhook_logs FOR SELECT
  USING (public.is_admin() OR public.is_accountant());

CREATE POLICY "webhook_logs_no_write" ON public.webhook_logs FOR INSERT
  WITH CHECK (FALSE);

-- ── PAYOUT REQUESTS ───────────────────────────────────────────
CREATE POLICY "payout_requests_select" ON public.payout_requests FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin() OR public.is_accountant());

CREATE POLICY "payout_requests_insert" ON public.payout_requests FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "payout_requests_update" ON public.payout_requests FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "payout_requests_delete" ON public.payout_requests FOR DELETE
  USING (public.is_admin());

-- ── PAYMENT REQUESTS ──────────────────────────────────────────
CREATE POLICY "payment_requests_select" ON public.payment_requests FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin() OR public.is_accountant());

CREATE POLICY "payment_requests_insert" ON public.payment_requests FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "payment_requests_update" ON public.payment_requests FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "payment_requests_delete" ON public.payment_requests FOR DELETE
  USING (public.is_admin());

-- ── SYSTEM ASSETS ─────────────────────────────────────────────
CREATE POLICY "system_assets_select" ON public.system_assets FOR SELECT
  USING (owner_id = public.app_uid() OR public.is_admin() OR public.is_accountant());

CREATE POLICY "system_assets_write" ON public.system_assets FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── PUBLIC CONTENT TABLES ─────────────────────────────────────
DO $$ DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'destinations','aviators','flights','partners','faqs',
    'blog_posts','travel_deals'
  ]) LOOP
    EXECUTE format(
      'CREATE POLICY "%s_select" ON public.%I FOR SELECT USING (TRUE);
       CREATE POLICY "%s_write"  ON public.%I FOR ALL
         USING (public.is_admin()) WITH CHECK (public.is_admin());',
      t, t, t, t
    );
  END LOOP;
END $$;

-- ── TESTIMONIALS & REVIEWS ────────────────────────────────────
CREATE POLICY "testimonials_select" ON public.testimonials FOR SELECT
  USING (TRUE);

CREATE POLICY "testimonials_insert" ON public.testimonials FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "testimonials_update" ON public.testimonials FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "testimonials_delete" ON public.testimonials FOR DELETE
  USING (public.is_admin());

CREATE POLICY "reviews_select" ON public.reviews FOR SELECT
  USING (TRUE);

CREATE POLICY "reviews_insert" ON public.reviews FOR INSERT
  WITH CHECK (user_id = public.app_uid() AND public.is_authenticated());

CREATE POLICY "reviews_update" ON public.reviews FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "reviews_delete" ON public.reviews FOR DELETE
  USING (public.is_admin());

-- ── REMAINING TABLES (no direct client access — admin only) ───
CREATE POLICY "uid_counters_select" ON public.uid_counters FOR SELECT
  USING (public.is_admin());

CREATE POLICY "uid_counters_write" ON public.uid_counters FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "role_permissions_select" ON public.role_permissions FOR SELECT
  USING (public.is_authenticated());

CREATE POLICY "role_permissions_write" ON public.role_permissions FOR ALL
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

CREATE POLICY "auth_sessions_select" ON public.auth_sessions FOR SELECT
  USING (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "auth_sessions_insert" ON public.auth_sessions FOR INSERT
  WITH CHECK (user_id = public.app_uid() OR public.is_admin());

CREATE POLICY "auth_sessions_delete" ON public.auth_sessions FOR DELETE
  USING (user_id = public.app_uid() OR public.is_admin());
