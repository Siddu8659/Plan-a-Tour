-- Relax member select policy to avoid claim/remove inconsistencies
-- Date: 2025-09-16
BEGIN;
-- Drop membership select policy relying on is_member_of if present
DROP POLICY IF EXISTS community_members_select ON public.community_members;
-- Replace with simpler public read (or adjust to your preference)
CREATE POLICY community_members_select_all_simple ON public.community_members
FOR SELECT USING ( true );
COMMIT;
