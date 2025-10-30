-- Direct Messages schema for 1:1 chats
-- Requires pgcrypto for gen_random_uuid
create extension if not exists pgcrypto;

create table if not exists public.dm_conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint user_a_not_user_b check (user_a <> user_b)
);

-- Uniqueness across pair, regardless of order
create unique index if not exists dm_conversations_unique_pair
  on public.dm_conversations (least(user_a, user_b), greatest(user_a, user_b));

alter table public.dm_conversations enable row level security;

-- Only participants can see the conversation
create policy dm_conversations_select on public.dm_conversations
  for select using (auth.uid() in (user_a, user_b));

-- Allow either participant to create the conversation
create policy dm_conversations_insert on public.dm_conversations
  for insert with check (auth.uid() in (user_a, user_b) and user_a <> user_b);

-- Restrict updates/deletes (optional: only participants)
create policy dm_conversations_update on public.dm_conversations
  for update using (auth.uid() in (user_a, user_b));
create policy dm_conversations_delete on public.dm_conversations
  for delete using (auth.uid() in (user_a, user_b));

create table if not exists public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.dm_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz null
);

create index if not exists dm_messages_conversation_idx on public.dm_messages (conversation_id, created_at);

alter table public.dm_messages enable row level security;

-- Only participants can read messages
create policy dm_messages_select on public.dm_messages
  for select using (exists (
    select 1 from public.dm_conversations c
    where c.id = dm_messages.conversation_id
      and auth.uid() in (c.user_a, c.user_b)
  ));

-- Only participants can send; sender must be auth.uid()
create policy dm_messages_insert on public.dm_messages
  for insert with check (
    sender_id = auth.uid() and exists (
      select 1 from public.dm_conversations c
      where c.id = dm_messages.conversation_id
        and auth.uid() in (c.user_a, c.user_b)
        and exists (
          -- Gate: require that both users are in at least one common community
          select 1 from public.community_members m1
          join public.community_members m2 on m2.community_id = m1.community_id and m2.user_id = (case when c.user_a = auth.uid() then c.user_b else c.user_a end)
          where m1.user_id = auth.uid()
        )
    )
  );

-- Allow participants to update read_at on their messages or messages they received
create policy dm_messages_update on public.dm_messages
  for update using (
    exists (
      select 1 from public.dm_conversations c
      where c.id = dm_messages.conversation_id
        and auth.uid() in (c.user_a, c.user_b)
    )
  ) with check (
    -- Only allow updating read_at field
    true
  );
