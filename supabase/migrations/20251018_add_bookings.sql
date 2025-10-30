-- Bookings table
create table if not exists public.bookings (
  id uuid not null default gen_random_uuid(),
  partner_id uuid not null,
  customer_id uuid not null,
  booking_date timestamp with time zone null default now(),
  status text null default 'pending',
  details jsonb null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint bookings_pkey primary key (id),
  constraint bookings_customer_id_fkey foreign key (customer_id) references public.profiles (id) on delete cascade,
  constraint bookings_status_check check (status = any (array['pending','confirmed','cancelled']))
);

-- Helpful index
create index if not exists bookings_partner_id_booking_date_idx on public.bookings using btree (partner_id, booking_date desc, created_at desc);

-- Updated_at trigger
create trigger if not exists update_bookings_updated_at
before update on public.bookings for each row execute function public.update_updated_at_column();

-- Ensure RLS is enabled
alter table public.bookings enable row level security;

-- Policies
-- Generic read (public) - optional; we will constrain below with per-user rules;
-- Commenting out a blanket public read; we define scoped policies instead to avoid leakage.
-- create policy bookings_auth_read on public.bookings for select to public using (true);

-- Customers can create bookings (authenticated users)
create policy if not exists bookings_customer_insert on public.bookings
for insert to authenticated
with check (auth.uid() = customer_id);

-- Customer can view own bookings
create policy if not exists bookings_customer_select on public.bookings
for select to authenticated
using (auth.uid() = customer_id);

-- Partners can view their bookings
-- Assumes partners are authenticated users whose profile id equals auth.uid()
create policy if not exists bookings_partner_select on public.bookings
for select to authenticated
using (auth.uid() = partner_id);

-- Partners can update their booking status
create policy if not exists bookings_partner_update on public.bookings
for update to authenticated
using (auth.uid() = partner_id)
with check (auth.uid() = partner_id);

-- Optional: Allow service role to read/write all (server-side ops)
grant select, insert, update, delete on public.bookings to service_role;
