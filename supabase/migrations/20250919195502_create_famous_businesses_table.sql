-- Migration: Create famous_businesses table for storing business data linked to tour plans
create table public.famous_businesses (
  id uuid not null default gen_random_uuid(),
  tour_plan_id uuid null references tour_plans(id) on delete cascade,
  name text not null,
  type text not null,
  description text null,
  image_url text null,
  location text null,
  created_at timestamp with time zone null default now(),
  constraint famous_businesses_pkey primary key (id)
) tablespace pg_default;

-- Index for faster lookup by tour_plan_id
create index if not exists famous_businesses_tour_plan_id_idx on public.famous_businesses (tour_plan_id);
