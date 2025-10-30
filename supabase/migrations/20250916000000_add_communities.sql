-- Communities feature schema
-- Tables: communities, community_members, community_posts, community_comments
-- This migration adds clean RLS policies that avoid recursive policy evaluation.

BEGIN;

-- Communities table
CREATE TABLE IF NOT EXISTS public.communities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  creator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Memberships
CREATE TABLE IF NOT EXISTS public.community_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin','member')) DEFAULT 'member',
  joined_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(community_id, user_id)
);

-- Posts
CREATE TABLE IF NOT EXISTS public.community_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Comments
CREATE TABLE IF NOT EXISTS public.community_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_comments ENABLE ROW LEVEL SECURITY;

-- Policies
-- Communities: everyone can read, creator can manage
CREATE POLICY "communities_select_all" ON public.communities FOR SELECT USING (true);
CREATE POLICY "communities_insert_creator" ON public.communities FOR INSERT WITH CHECK (auth.uid() = creator_id);
CREATE POLICY "communities_update_creator" ON public.communities FOR UPDATE USING (auth.uid() = creator_id);
CREATE POLICY "communities_delete_creator" ON public.communities FOR DELETE USING (auth.uid() = creator_id);

-- Memberships:
-- Select: visible if user is a member of that community OR public for listing membership counts (basic design: show all memberships). Keep simple: allow select for all.
CREATE POLICY "community_members_select_all" ON public.community_members FOR SELECT USING (true);
-- Insert: user joins any community (no recursion: do NOT reference community_members again)
CREATE POLICY "community_members_insert_self" ON public.community_members FOR INSERT WITH CHECK (auth.uid() = user_id);
-- Update: only admins of that community or the user themself can update their row (role changes restricted to admins)
CREATE POLICY "community_members_update_role" ON public.community_members FOR UPDATE USING (
  auth.uid() = user_id OR (
    -- Is admin of the same community
    EXISTS (
      SELECT 1 FROM public.community_members cm_admin
      WHERE cm_admin.community_id = community_members.community_id
        AND cm_admin.user_id = auth.uid()
        AND cm_admin.role = 'admin'
    )
  )
) WITH CHECK (
  -- Prevent non-admin from elevating themselves
  (auth.uid() = user_id AND role = 'member') OR (
    EXISTS (
      SELECT 1 FROM public.community_members cm_admin
      WHERE cm_admin.community_id = community_members.community_id
        AND cm_admin.user_id = auth.uid()
        AND cm_admin.role = 'admin'
    )
  )
);
-- Delete: user leaves OR admin removes
CREATE POLICY "community_members_delete" ON public.community_members FOR DELETE USING (
  auth.uid() = user_id OR EXISTS (
    SELECT 1 FROM public.community_members cm_admin
    WHERE cm_admin.community_id = community_members.community_id
      AND cm_admin.user_id = auth.uid()
      AND cm_admin.role = 'admin'
  )
);

-- Posts: select all, insert if member, update/delete if owner or admin
CREATE POLICY "community_posts_select_all" ON public.community_posts FOR SELECT USING (true);
CREATE POLICY "community_posts_insert_member" ON public.community_posts FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.community_members cm
    WHERE cm.community_id = community_posts.community_id
      AND cm.user_id = auth.uid()
  )
);
CREATE POLICY "community_posts_modify_owner_or_admin" ON public.community_posts FOR UPDATE USING (
  community_posts.user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.community_members cm
    WHERE cm.community_id = community_posts.community_id
      AND cm.user_id = auth.uid()
      AND cm.role = 'admin'
  )
);
CREATE POLICY "community_posts_delete_owner_or_admin" ON public.community_posts FOR DELETE USING (
  community_posts.user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.community_members cm
    WHERE cm.community_id = community_posts.community_id
      AND cm.user_id = auth.uid()
      AND cm.role = 'admin'
  )
);

-- Comments: similar to posts
CREATE POLICY "community_comments_select_all" ON public.community_comments FOR SELECT USING (true);
CREATE POLICY "community_comments_insert_member" ON public.community_comments FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.community_posts cp
    JOIN public.community_members cm ON cm.community_id = cp.community_id
    WHERE cp.id = community_comments.post_id
      AND cm.user_id = auth.uid()
  )
);
CREATE POLICY "community_comments_modify_owner_or_admin" ON public.community_comments FOR UPDATE USING (
  community_comments.user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.community_posts cp
    JOIN public.community_members cm ON cm.community_id = cp.community_id
    WHERE cp.id = community_comments.post_id
      AND cm.user_id = auth.uid()
      AND cm.role = 'admin'
  )
);
CREATE POLICY "community_comments_delete_owner_or_admin" ON public.community_comments FOR DELETE USING (
  community_comments.user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.community_posts cp
    JOIN public.community_members cm ON cm.community_id = cp.community_id
    WHERE cp.id = community_comments.post_id
      AND cm.user_id = auth.uid()
      AND cm.role = 'admin'
  )
);

COMMIT;
