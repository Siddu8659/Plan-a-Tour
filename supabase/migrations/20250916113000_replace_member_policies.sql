-- Migration: Replace community_members RLS policies with non-recursive, function-based approach
-- Date: 2025-09-16

-- 1. Safety: ensure table exists
DO $$ BEGIN
  PERFORM 1 FROM pg_tables WHERE schemaname='public' AND tablename='community_members';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Table public.community_members does not exist';
  END IF;
END $$;

-- 2. Enable RLS (if not already)
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;

-- 3. Drop legacy policies (ignore if absent)
DROP POLICY IF EXISTS "Admins can remove members"      ON public.community_members;
DROP POLICY IF EXISTS "Admins can update roles (transfer admin)" ON public.community_members;
DROP POLICY IF EXISTS "Community admins manage members" ON public.community_members;
DROP POLICY IF EXISTS "community_members_select"        ON public.community_members;
DROP POLICY IF EXISTS "Members can leave community"     ON public.community_members;
DROP POLICY IF EXISTS "Public can view community members" ON public.community_members;
DROP POLICY IF EXISTS "Users can join communities"      ON public.community_members;
DROP POLICY IF EXISTS "Users can leave communities"     ON public.community_members;

-- 4. Helper functions (SECURITY DEFINER to avoid recursion)
CREATE OR REPLACE FUNCTION public.is_member_of(community uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.community_members
    WHERE community_id = community AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_of(community uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.community_members
    WHERE community_id = community AND user_id = auth.uid() AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_member_of(uuid) FROM public;
REVOKE ALL ON FUNCTION public.is_admin_of(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.is_member_of(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_of(uuid) TO authenticated;

-- 5. New minimal policies
-- Select: any member of a community can see all its members (NOT public at large)
CREATE POLICY community_members_select ON public.community_members
FOR SELECT USING ( is_member_of(community_id) );

-- Insert: authenticated user can insert their own membership (join)
CREATE POLICY community_members_insert ON public.community_members
FOR INSERT WITH CHECK ( auth.uid() = user_id );

-- Update: only admins of that community can update rows (e.g., change role)
CREATE POLICY community_members_update ON public.community_members
FOR UPDATE USING ( is_admin_of(community_id) )
WITH CHECK ( is_admin_of(community_id) );

-- Delete: user can remove self OR admin can remove anyone
CREATE POLICY community_members_delete ON public.community_members
FOR DELETE USING ( auth.uid() = user_id OR is_admin_of(community_id) );

-- 6. (Optional) If you want public read access to member counts without revealing members,
-- create a separate view (NOT included here) exposing aggregated counts only.

-- 7. Verification (will list new policies after migration runs)
-- SELECT policyname, cmd, roles, qual, with_check FROM pg_policies WHERE tablename='community_members';
