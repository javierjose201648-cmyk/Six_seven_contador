-- Plan 02: friends. In the existing projects it is applied after 0003, 0004 and 0006 (paste it in
-- the SQL editor).
create table public.friend_requests (
  id           uuid primary key default gen_random_uuid(),
  from_user_id uuid not null references public.profiles (id) on delete cascade,
  to_user_id   uuid not null references public.profiles (id) on delete cascade,
  status       text not null check (status in ('pending', 'accepted', 'rejected', 'cancelled')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  check (from_user_id <> to_user_id)
);

-- One pending request per pair, whoever sent it.
create unique index friend_requests_pending_pair_idx on public.friend_requests
  (least(from_user_id, to_user_id), greatest(from_user_id, to_user_id))
  where status = 'pending';
create index friend_requests_from_idx on public.friend_requests (from_user_id);
create index friend_requests_to_idx on public.friend_requests (to_user_id);

-- One row per pair of friends, the lower id first.
create table public.friendships (
  user_low_id  uuid not null references public.profiles (id) on delete cascade,
  user_high_id uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (user_low_id, user_high_id),
  check (user_low_id < user_high_id)
);
create index friendships_high_idx on public.friendships (user_high_id);

-- Like profiles: no policies, only the API reads and writes.
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
