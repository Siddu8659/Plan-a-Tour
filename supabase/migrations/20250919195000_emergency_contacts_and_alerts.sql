-- Emergency contacts and alert logs
create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  contact_name text not null,
  phone text not null,
  channel text check (channel in ('sms','whatsapp')) default 'sms',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.emergency_contacts enable row level security;

create policy if not exists "Users can manage their own emergency contacts"
on public.emergency_contacts
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Optional alert logs for auditing
create table if not exists public.emergency_alert_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  alert_type text not null,
  lat double precision,
  lng double precision,
  payload jsonb,
  status text,
  created_at timestamptz not null default now()
);

alter table public.emergency_alert_logs enable row level security;

create policy if not exists "Users can read their own alert logs"
on public.emergency_alert_logs
for select
to authenticated
using (auth.uid() = user_id);
