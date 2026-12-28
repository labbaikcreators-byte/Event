-- =====================================================================
-- FULL SECURITY LOCKDOWN + MANDATORY 2FA (AAL2) FOR REUNION 2027
-- নির্দেশনা: নিচের সব জায়গায় YOUR_NEW_ADMIN_EMAIL@gmail.com এর বদলে
-- আপনার নতুন অ্যাডমিন ইমেইলটি বসিয়ে Supabase SQL Editor-এ Run চাপুন।
-- =====================================================================

-- ১. সব টেবিলে Row Level Security (RLS) চালু করুন
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY;

-- ২. ৫টি টেবিলের পুরোনো সব পলিসি একসাথে মুছে ফেলুন
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT policyname, tablename FROM pg_policies
           WHERE schemaname = 'public'
             AND tablename IN ('site_settings','gallery','schedule','batches','registrations')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- ৩. ভিজিটররা শুধু পাবলিক সাইটের তথ্য দেখতে পারবে (কোনো বদল/মুছে ফেলা সম্ভব নয়)
CREATE POLICY "pub_read_settings" ON public.site_settings FOR SELECT USING (true);
CREATE POLICY "pub_read_gallery"  ON public.gallery       FOR SELECT USING (true);
CREATE POLICY "pub_read_schedule" ON public.schedule      FOR SELECT USING (true);
CREATE POLICY "pub_read_batches"  ON public.batches       FOR SELECT USING (true);

-- ৪. শুধুমাত্র আপনার অ্যাডমিন ইমেইল + Google Authenticator 2FA (aal2) ছাড়া কেউই
--    কোনো কিছু এডিট, ডিলিট বা রেজিস্ট্রেশন ডেটা দেখতে পারবে না!
--    (পাসওয়ার্ড চুরি হলেও আপনার ফোনের ৬ ডিজিট কোড ছাড়া ডাটাবেস ব্লক থাকবে)

CREATE POLICY "owner_settings_2fa" ON public.site_settings FOR ALL TO authenticated
  USING (lower(auth.jwt()->>'email') = lower('YOUR_NEW_ADMIN_EMAIL@gmail.com') AND (auth.jwt()->>'aal') = 'aal2')
  WITH CHECK (lower(auth.jwt()->>'email') = lower('YOUR_NEW_ADMIN_EMAIL@gmail.com') AND (auth.jwt()->>'aal') = 'aal2');

CREATE POLICY "owner_gallery_2fa" ON public.gallery FOR ALL TO authenticated
  USING (lower(auth.jwt()->>'email') = lower('YOUR_NEW_ADMIN_EMAIL@gmail.com') AND (auth.jwt()->>'aal') = 'aal2')
  WITH CHECK (lower(auth.jwt()->>'email') = lower('YOUR_NEW_ADMIN_EMAIL@gmail.com') AND (auth.jwt()->>'aal') = 'aal2');

CREATE POLICY "owner_schedule_2fa" ON public.schedule FOR ALL TO authenticated
  USING (lower(auth.jwt()->>'email') = lower('YOUR_NEW_ADMIN_EMAIL@gmail.com') AND (auth.jwt()->>'aal') = 'aal2')
  WITH CHECK (lower(auth.jwt()->>'email') = lower('YOUR_NEW_ADMIN_EMAIL@gmail.com') AND (auth.jwt()->>'aal') = 'aal2');

CREATE POLICY "owner_batches_2fa" ON public.batches FOR ALL TO authenticated
  USING (lower(auth.jwt()->>'email') = lower('YOUR_NEW_ADMIN_EMAIL@gmail.com') AND (auth.jwt()->>'aal') = 'aal2')
  WITH CHECK (lower(auth.jwt()->>'email') = lower('YOUR_NEW_ADMIN_EMAIL@gmail.com') AND (auth.jwt()->>'aal') = 'aal2');

CREATE POLICY "owner_registrations_2fa" ON public.registrations FOR ALL TO authenticated
  USING (lower(auth.jwt()->>'email') = lower('YOUR_NEW_ADMIN_EMAIL@gmail.com') AND (auth.jwt()->>'aal') = 'aal2')
  WITH CHECK (lower(auth.jwt()->>'email') = lower('YOUR_NEW_ADMIN_EMAIL@gmail.com') AND (auth.jwt()->>'aal') = 'aal2');

-- ৫. ডুপ্লিকেট রেজিস্ট্রেশন ডাটাবেস লেভেলেই বন্ধ করুন
CREATE UNIQUE INDEX IF NOT EXISTS uniq_reg_phone ON public.registrations (phone);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_reg_trx   ON public.registrations (trx_id);

-- ৬. Vercel সার্ভারলেস API (/api/register ও /api/check-coupon) এর জন্য service_role পারমিশন
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT ON TABLE public.batches TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.registrations TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
