-- Enable RLS on listings (idempotent if already enabled)
ALTER TABLE IF EXISTS public.listings ENABLE ROW LEVEL SECURITY;

-- Optional: drop existing broad select policy if it conflicts
-- DROP POLICY IF EXISTS listings_select_public ON public.listings;

-- Create or replace a policy that only exposes listings of approved partners and available packages
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'listings' AND policyname = 'listings_select_approved_partners_only'
  ) THEN
    CREATE POLICY listings_select_approved_partners_only
    ON public.listings
    FOR SELECT
    USING (
      listings.listing_type = 'package'
      AND listings.availability_status = 'available'
      AND EXISTS (
        SELECT 1 FROM public.partners p
        WHERE p.user_id = listings.partner_id
          AND p.status = 'approved'
      )
    );
  END IF;
END $$;
