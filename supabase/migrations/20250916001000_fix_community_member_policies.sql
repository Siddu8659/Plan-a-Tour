-- Fix recursive community_members policies by replacing EXISTS self-reference
-- Strategy: introduce helper stable functions executed SECURITY DEFINER to evaluate admin status
-- Then simplify policies to direct function calls without subqueries on the protected table

BEGIN;

-- Drop existing problematic policies if they exist
DO $$
DECLARE r record;
BEGIN
  FOR r IN (
    SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='community_members'
  ) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.community_members', r.policyname);
  END LOOP;
END $$;

-- Helper function to test if current user is admin of given community id
CREATE OR REPLACE FUNCTION public.is_community_admin(comm_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.community_members
    WHERE community_id = comm_id AND user_id = auth.uid() AND role = 'admin'
  );
$$;

-- Helper function to test if current user is member of given community
CREATE OR REPLACE FUNCTION public.is_community_member(comm_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.community_members
    WHERE community_id = comm_id AND user_id = auth.uid()
  );
$$;

-- Recreate clean policies
-- SELECT: allow member to see their row, admins see all rows for their communities, and also allow row owner itself
CREATE POLICY community_members_select ON public.community_members
FOR SELECT USING (
  user_id = auth.uid() OR public.is_community_admin(community_id)
);

-- INSERT: user can add themselves (join)
CREATE POLICY community_members_insert ON public.community_members
FOR INSERT WITH CHECK (user_id = auth.uid());

-- UPDATE: only admins (role changes) OR user updating own row (but cannot elevate role to admin unless already admin)
CREATE POLICY community_members_update ON public.community_members
FOR UPDATE USING (
  user_id = auth.uid() OR public.is_community_admin(community_id)
) WITH CHECK (
  -- If user is not admin they must not set role other than existing member
  public.is_community_admin(community_id) OR (user_id = auth.uid() AND role = 'member')
);

-- DELETE: user leaves OR admin removes
CREATE POLICY community_members_delete ON public.community_members
FOR DELETE USING (
  user_id = auth.uid() OR public.is_community_admin(community_id)
);

COMMIT;
