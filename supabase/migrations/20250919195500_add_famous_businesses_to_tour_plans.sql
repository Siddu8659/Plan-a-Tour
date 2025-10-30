-- Add famous_businesses field to tour_plans
alter table public.tour_plans add column if not exists famous_businesses jsonb;