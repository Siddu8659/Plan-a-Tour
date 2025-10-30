-- Community Polls & Q&A
-- Tables: community_polls, community_poll_options, community_poll_votes

BEGIN;

CREATE TABLE IF NOT EXISTS public.community_polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  allow_multiple BOOLEAN NOT NULL DEFAULT false,
  closes_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.community_polls ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.community_poll_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES public.community_polls(id) ON DELETE CASCADE,
  option_text TEXT NOT NULL
);

ALTER TABLE public.community_poll_options ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.community_poll_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES public.community_polls(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES public.community_poll_options(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (poll_id, user_id, option_id)
);

ALTER TABLE public.community_poll_votes ENABLE ROW LEVEL SECURITY;

-- Basic policies
CREATE POLICY "community_polls_select_all" ON public.community_polls FOR SELECT USING (true);
CREATE POLICY "community_poll_options_select_all" ON public.community_poll_options FOR SELECT USING (true);
CREATE POLICY "community_poll_votes_select_all" ON public.community_poll_votes FOR SELECT USING (true);

-- Create polls: community members only
CREATE POLICY "community_polls_insert_member" ON public.community_polls FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.community_members cm
    WHERE cm.community_id = community_polls.community_id AND cm.user_id = auth.uid()
  )
);

-- Options: only allowed when creator/admin is acting; enforce via poll ownership in UPDATE/DELETE
CREATE POLICY "community_poll_options_insert_owner" ON public.community_poll_options FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.community_polls p
    JOIN public.community_members cm ON cm.community_id = p.community_id AND cm.user_id = auth.uid()
    WHERE p.id = community_poll_options.poll_id AND (p.user_id = auth.uid() OR cm.role = 'admin')
  )
);

-- Votes: members of same community, and enforce single vote per option; multiple by allow_multiple respected client-side
CREATE POLICY "community_poll_votes_insert_member" ON public.community_poll_votes FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.community_polls p
    JOIN public.community_members cm ON cm.community_id = p.community_id AND cm.user_id = auth.uid()
    WHERE p.id = community_poll_votes.poll_id
  )
);

-- Update/Delete polls: owner or admin
CREATE POLICY "community_polls_modify_owner_or_admin" ON public.community_polls FOR UPDATE USING (
  community_polls.user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.community_members cm
    WHERE cm.community_id = community_polls.community_id AND cm.user_id = auth.uid() AND cm.role = 'admin'
  )
);
CREATE POLICY "community_polls_delete_owner_or_admin" ON public.community_polls FOR DELETE USING (
  community_polls.user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.community_members cm
    WHERE cm.community_id = community_polls.community_id AND cm.user_id = auth.uid() AND cm.role = 'admin'
  )
);

-- Update/Delete options: owner or admin based on parent poll
CREATE POLICY "community_poll_options_modify_owner_or_admin" ON public.community_poll_options FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.community_polls p
    JOIN public.community_members cm ON cm.community_id = p.community_id AND cm.user_id = auth.uid()
    WHERE p.id = community_poll_options.poll_id AND (p.user_id = auth.uid() OR cm.role = 'admin')
  )
);
CREATE POLICY "community_poll_options_delete_owner_or_admin" ON public.community_poll_options FOR DELETE USING (
  EXISTS (
    SELECT 1 FROM public.community_polls p
    JOIN public.community_members cm ON cm.community_id = p.community_id AND cm.user_id = auth.uid()
    WHERE p.id = community_poll_options.poll_id AND (p.user_id = auth.uid() OR cm.role = 'admin')
  )
);

COMMIT;
