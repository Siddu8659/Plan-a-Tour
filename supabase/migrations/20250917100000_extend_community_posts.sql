-- Extend community_posts to support images and article types
-- Date: 2025-09-17
BEGIN;
ALTER TABLE public.community_posts
  ADD COLUMN IF NOT EXISTS post_type TEXT NOT NULL DEFAULT 'text' CHECK (post_type IN ('text','image','blog','newsletter')),
  ADD COLUMN IF NOT EXISTS title TEXT NULL,
  ADD COLUMN IF NOT EXISTS media_urls TEXT[] NOT NULL DEFAULT '{}';
COMMIT;
