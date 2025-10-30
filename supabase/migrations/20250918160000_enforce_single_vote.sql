-- Enforce single vote per user for single-choice polls via trigger
BEGIN;

-- Allow users to delete their own votes (needed for trigger-driven cleanup)
CREATE POLICY IF NOT EXISTS "community_poll_votes_delete_self" ON public.community_poll_votes
FOR DELETE USING (user_id = auth.uid());

-- Trigger function to cleanup previous votes when allow_multiple = false
CREATE OR REPLACE FUNCTION public.community_poll_votes_enforce_single()
RETURNS trigger AS $$
DECLARE
  allow_multi boolean;
BEGIN
  SELECT p.allow_multiple INTO allow_multi FROM public.community_polls p WHERE p.id = NEW.poll_id;
  IF NOT allow_multi THEN
    -- Remove existing votes by this user for the same poll
    DELETE FROM public.community_poll_votes v
    WHERE v.poll_id = NEW.poll_id AND v.user_id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Attach BEFORE INSERT trigger
DROP TRIGGER IF EXISTS trg_poll_votes_enforce_single ON public.community_poll_votes;
CREATE TRIGGER trg_poll_votes_enforce_single
BEFORE INSERT ON public.community_poll_votes
FOR EACH ROW EXECUTE FUNCTION public.community_poll_votes_enforce_single();

COMMIT;
