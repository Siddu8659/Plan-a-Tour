-- Community Itinerary Sharing + Suggestions
-- Tables: community_itineraries, community_itinerary_suggestions

BEGIN;

-- Itineraries shared into a community
CREATE TABLE IF NOT EXISTS public.community_itineraries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tour_plan_id UUID NOT NULL REFERENCES public.tour_plans(id) ON DELETE CASCADE,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.community_itineraries ENABLE ROW LEVEL SECURITY;

-- Suggestions on a shared itinerary
CREATE TABLE IF NOT EXISTS public.community_itinerary_suggestions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_id UUID NOT NULL REFERENCES public.community_itineraries(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  suggestion TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.community_itinerary_suggestions ENABLE ROW LEVEL SECURITY;

-- Policies: Anyone can read itineraries/suggestions within communities
CREATE POLICY "community_itineraries_select_all" ON public.community_itineraries FOR SELECT USING (true);
CREATE POLICY "community_itinerary_suggestions_select_all" ON public.community_itinerary_suggestions FOR SELECT USING (true);

-- Insert: only members of the community can share itineraries
CREATE POLICY "community_itineraries_insert_member" ON public.community_itineraries FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.community_members cm
    WHERE cm.community_id = community_itineraries.community_id
      AND cm.user_id = auth.uid()
  )
);

-- Insert suggestions: only members of the same community can comment
CREATE POLICY "community_itinerary_suggestions_insert_member" ON public.community_itinerary_suggestions FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.community_itineraries ci
    JOIN public.community_members cm ON cm.community_id = ci.community_id AND cm.user_id = auth.uid()
    WHERE ci.id = community_itinerary_suggestions.itinerary_id
  )
);

-- Update/Delete itinerary: owner or community admin
CREATE POLICY "community_itineraries_update_owner_or_admin" ON public.community_itineraries FOR UPDATE USING (
  community_itineraries.user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.community_members cm
    WHERE cm.community_id = community_itineraries.community_id AND cm.user_id = auth.uid() AND cm.role = 'admin'
  )
);
CREATE POLICY "community_itineraries_delete_owner_or_admin" ON public.community_itineraries FOR DELETE USING (
  community_itineraries.user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.community_members cm
    WHERE cm.community_id = community_itineraries.community_id AND cm.user_id = auth.uid() AND cm.role = 'admin'
  )
);

-- Update/Delete suggestions: author can edit/delete; admin can delete
CREATE POLICY "community_itinerary_suggestions_update_owner" ON public.community_itinerary_suggestions FOR UPDATE USING (
  community_itinerary_suggestions.user_id = auth.uid()
);
CREATE POLICY "community_itinerary_suggestions_delete_owner_or_admin" ON public.community_itinerary_suggestions FOR DELETE USING (
  community_itinerary_suggestions.user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.community_itineraries ci
    JOIN public.community_members cm ON cm.community_id = ci.community_id AND cm.user_id = auth.uid() AND cm.role = 'admin'
    WHERE ci.id = community_itinerary_suggestions.itinerary_id
  )
);

COMMIT;
