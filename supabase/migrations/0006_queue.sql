-- Plan 05 B: random battle queue. 0005 (invitations, phase 8) will be applied after this one.
create table public.queue_entries (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  joined_at        timestamptz not null,
  last_seen_at     timestamptz not null,
  last_opponent_id uuid references public.profiles (id) on delete set null
);

-- Like profiles: no policies, only the API reads and writes.
alter table public.queue_entries enable row level security;

-- When each player had joined the queue: if a match is cancelled because the other never said
-- ready, whoever did goes back to that place in the line.
alter table public.matches add column player1_queued_at timestamptz;
alter table public.matches add column player2_queued_at timestamptz;
