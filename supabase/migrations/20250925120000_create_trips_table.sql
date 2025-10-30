-- Create trips table for trip tracking
create table if not exists public.trips (
  trip_id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  origin_lat double precision,
  origin_long double precision,
  start_time timestamp,
  destination_lat double precision,
  destination_long double precision,
  end_time timestamp,
  mode text,
  distance double precision,
  purpose text,
  companions integer,
  frequency text,
  cost double precision
);

-- Enable Row Level Security
alter table public.trips enable row level security;
