-- Add group_size and family_size to tour_plans
alter table if exists public.tour_plans
  add column if not exists group_size integer check (group_size >= 1),
  add column if not exists family_size integer check (family_size >= 1);

-- Optional: backfill defaults to null (no-op, shown for clarity)
update public.tour_plans set group_size = null where group_size is null;
update public.tour_plans set family_size = null where family_size is null;
