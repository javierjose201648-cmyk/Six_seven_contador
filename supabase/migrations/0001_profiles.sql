-- Plan 01: profiles. One row per Supabase Auth user.
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  username       text not null,
  username_lower text not null unique,
  wins           integer not null default 0,
  losses         integer not null default 0,
  draws          integer not null default 0,
  created_at     timestamptz not null default now()
);

-- Prefix search (Plan 02).
create index profiles_username_prefix_idx on public.profiles (username_lower text_pattern_ops);

-- RLS on and no policies: the browser (anon / authenticated roles) can neither read nor write.
-- Everything goes through the API, which connects with the database role and bypasses RLS.
alter table public.profiles enable row level security;
