-- Allow community creator to upgrade (or re-upgrade) their own membership row to admin
-- Date: 2025-09-16
BEGIN;
-- Add policy permitting creator to UPDATE their own membership row even if not currently admin
-- (Keeps existing strict admin policy intact for other role changes.)
CREATE POLICY IF NOT EXISTS community_members_creator_upgrade ON public.community_members
FOR UPDATE USING (
  auth.uid() = user_id AND EXISTS (
    SELECT 1 FROM public.communities c WHERE c.id = community_id AND c.creator_id = auth.uid()
  )
) WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.communities c WHERE c.id = community_id AND c.creator_id = auth.uid()
  )
);
COMMIT;
