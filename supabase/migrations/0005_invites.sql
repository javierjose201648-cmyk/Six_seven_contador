-- Plan 05 A: battle invitations between friends. Needs 0004_matches.sql. In the existing projects it
-- is applied after 0006 (paste it in the SQL editor).
create table public.battle_invites (
  id           uuid primary key default gen_random_uuid(),
  from_user_id uuid not null references public.profiles (id) on delete cascade,
  to_user_id   uuid not null references public.profiles (id) on delete cascade,
  status       text not null check (status in
                 ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  expires_at   timestamptz not null,
  match_id     uuid references public.matches (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (from_user_id <> to_user_id)
);

-- One pending invitation sent per user.
create unique index battle_invites_pending_sender_idx on public.battle_invites (from_user_id)
  where status = 'pending';
create index battle_invites_pending_receiver_idx on public.battle_invites (to_user_id)
  where status = 'pending';

-- Like profiles: no policies, only the API reads and writes.
alter table public.battle_invites enable row level security;
