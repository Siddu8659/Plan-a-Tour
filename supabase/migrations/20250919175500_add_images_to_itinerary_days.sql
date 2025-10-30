-- Add images array to itinerary_days for per-day photos
alter table if exists public.itinerary_days
  add column if not exists images text[] default '{}'::text[];
