-- Add address columns to trips table for storing geocoded addresses
alter table public.trips add column if not exists origin_address text;
alter table public.trips add column if not exists destination_address text;
