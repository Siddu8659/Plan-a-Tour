-- Mutes & Blocks for Direct Messages
create extension if not exists pgcrypto;

-- Table: per-user mute setting for a conversation
create table if not exists public.dm_mutes (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.dm_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint dm_mutes_unique unique (conversation_id, user_id)
);

alter table public.dm_mutes enable row level security;

-- Only the participant who muted can read/write their mute rows
create policy dm_mutes_select on public.dm_mutes
  for select using (user_id = auth.uid());
create policy dm_mutes_insert on public.dm_mutes
  for insert with check (
    user_id = auth.uid() and exists (
      select 1 from public.dm_conversations c
      where c.id = dm_mutes.conversation_id
        and auth.uid() in (c.user_a, c.user_b)
    )
  );
create policy dm_mutes_delete on public.dm_mutes
  for delete using (user_id = auth.uid());

-- Table: user blocks (directional)
create table if not exists public.dm_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint dm_blocks_directional_unique unique (blocker_id, blocked_id),
  constraint dm_blocks_no_self check (blocker_id <> blocked_id)
);

alter table public.dm_blocks enable row level security;

-- Both parties can see that a block exists
create policy dm_blocks_select on public.dm_blocks
  for select using (auth.uid() in (blocker_id, blocked_id));
-- Only the blocker can create/delete their block rows
create policy dm_blocks_insert on public.dm_blocks
  for insert with check (blocker_id = auth.uid());
create policy dm_blocks_delete on public.dm_blocks
  for delete using (blocker_id = auth.uid());

-- Update dm_messages insert policy to prevent sending when either user has blocked the other
drop policy if exists dm_messages_insert on public.dm_messages;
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
        and not exists (
          -- Disallow sending if a block exists in either direction between the two users
          select 1 from public.dm_blocks b
          where (
            b.blocker_id = auth.uid()
            and b.blocked_id = (case when c.user_a = auth.uid() then c.user_b else c.user_a end)
          ) or (
            b.blocker_id = (case when c.user_a = auth.uid() then c.user_b else c.user_a end)
            and b.blocked_id = auth.uid()
          )
        )
    )
  );
