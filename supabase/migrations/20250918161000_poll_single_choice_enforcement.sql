-- Robust single-choice enforcement using a per-row flag + partial unique index
BEGIN;

-- Add a flag on votes indicating whether the parent poll is single-choice
ALTER TABLE public.community_poll_votes
ADD COLUMN IF NOT EXISTS single_choice boolean NOT NULL DEFAULT false;

-- Backfill existing rows
UPDATE public.community_poll_votes v
SET single_choice = NOT p.allow_multiple
FROM public.community_polls p
WHERE p.id = v.poll_id;

-- Trigger to keep the flag in sync
CREATE OR REPLACE FUNCTION public.set_vote_single_choice()
RETURNS trigger AS $$
DECLARE am boolean; BEGIN
  SELECT allow_multiple INTO am FROM public.community_polls WHERE id = NEW.poll_id;
  NEW.single_choice := NOT coalesce(am, false);
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_set_vote_single_choice ON public.community_poll_votes;
CREATE TRIGGER trg_set_vote_single_choice
BEFORE INSERT OR UPDATE ON public.community_poll_votes
FOR EACH ROW EXECUTE FUNCTION public.set_vote_single_choice();

-- Cleanup: for polls with allow_multiple = false, keep only one vote per (poll_id, user_id)
WITH dups AS (
  SELECT v.poll_id, v.user_id, MIN(v.ctid) AS keep_ctid
  FROM public.community_poll_votes v
  JOIN public.community_polls p ON p.id = v.poll_id
  WHERE COALESCE(p.allow_multiple, false) = false
  GROUP BY v.poll_id, v.user_id
)
DELETE FROM public.community_poll_votes v
USING public.community_polls p
WHERE p.id = v.poll_id
  AND COALESCE(p.allow_multiple, false) = false
  AND v.ctid NOT IN (
    SELECT keep_ctid FROM dups
  );

-- Unique per (poll_id, user_id) only for single-choice polls
CREATE UNIQUE INDEX IF NOT EXISTS uq_single_vote_per_poll
ON public.community_poll_votes (poll_id, user_id)
WHERE single_choice = true;

COMMIT;