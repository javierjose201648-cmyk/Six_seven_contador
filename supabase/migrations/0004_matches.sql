-- Plan 04: matches. 0002 (friends, phase 8) will be applied after this one.
create table public.matches (
  id              uuid primary key default gen_random_uuid(),
  mode            text not null check (mode in ('friend', 'random')),
  status          text not null check (status in
                    ('waiting_ready', 'countdown', 'playing', 'collecting', 'finished', 'cancelled')),
  player1_id      uuid not null references public.profiles (id) on delete cascade,
  player2_id      uuid not null references public.profiles (id) on delete cascade,
  player1_ready   boolean not null default false,
  player2_ready   boolean not null default false,
  player1_score   integer not null default 0,
  player2_score   integer not null default 0,
  player1_seq     integer not null default 0,
  player2_seq     integer not null default 0,
  player1_seen_at timestamptz,
  player2_seen_at timestamptz,
  player1_final   boolean not null default false,
  player2_final   boolean not null default false,
  player1_left_at timestamptz,
  player2_left_at timestamptz,
  ready_deadline  timestamptz not null,
  starts_at       timestamptz,
  ends_at         timestamptz,
  result          text check (result in ('player1', 'player2', 'draw')),
  end_reason      text check (end_reason in
                    ('time', 'opponent_left', 'ready_timeout', 'cancelled_before_start', 'both_left')),
  flagged         boolean not null default false,
  created_at      timestamptz not null default now(),
  finished_at     timestamptz,
  check (player1_id <> player2_id)
);

-- One unfinished match per user. These cover each seat; the API also locks both profiles before
-- creating a match, which covers a user sitting in different seats.
create unique index matches_active_player1_idx on public.matches (player1_id)
  where status not in ('finished', 'cancelled');
create unique index matches_active_player2_idx on public.matches (player2_id)
  where status not in ('finished', 'cancelled');

-- Like profiles: no policies, only the API reads and writes.
alter table public.matches enable row level security;

-- Realtime rules of match:<id> (see 0003): now its two players may listen and write.
create or replace function public.is_match_player(match_topic text) returns boolean
  language sql stable security definer set search_path = ''
  as $$
    select exists (
      select 1 from public.matches m
      where match_topic = 'match:' || m.id::text
        and (select auth.uid()) in (m.player1_id, m.player2_id)
    )
  $$;
