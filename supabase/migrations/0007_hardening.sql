-- Plan 08: limits against spam and account deletion. Needs 0001 to 0006.

-- Vercel Functions share no memory: the counters live here, one row per key.
create table public.rate_limits (
  key          text primary key,
  window_start timestamptz not null,
  count        integer not null
);

-- Like profiles: no policies, only the API reads and writes.
alter table public.rate_limits enable row level security;

-- Deleting an account keeps the rival's matches: the seat is left empty ("Jugador eliminado").
alter table public.matches alter column player1_id drop not null;
alter table public.matches alter column player2_id drop not null;
alter table public.matches drop constraint matches_player1_id_fkey;
alter table public.matches drop constraint matches_player2_id_fkey;
alter table public.matches add constraint matches_player1_id_fkey
  foreign key (player1_id) references public.profiles (id) on delete set null;
alter table public.matches add constraint matches_player2_id_fkey
  foreign key (player2_id) references public.profiles (id) on delete set null;
