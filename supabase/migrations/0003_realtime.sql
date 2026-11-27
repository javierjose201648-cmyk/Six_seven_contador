-- Plan 03: access rules of the private Realtime channels (RLS on realtime.messages, which Supabase
-- already has enabled). `select` = may listen; `insert` = may write. The API writes with the secret
-- key, which bypasses these rules. 0002 is reserved for friends (phase 8).

-- Whether the signed-in user plays the match of a `match:<id>` topic. There are no matches yet, so
-- nobody does; phase 6 replaces the body with a query on public.matches.
create function public.is_match_player(match_topic text) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select false $$;
revoke execute on function public.is_match_player(text) from public, anon;
grant execute on function public.is_match_player(text) to authenticated;

-- user:<id>: only its owner listens. lobby: any signed-in user. match:<id>: only its two players.
create policy "contador67 listen" on realtime.messages for select to authenticated using (
  extension in ('broadcast', 'presence') and (
    (select realtime.topic()) = 'user:' || (select auth.uid())::text
    or (select realtime.topic()) = 'lobby'
    or ((select realtime.topic()) like 'match:%'
        and public.is_match_player((select realtime.topic())))
  )
);

-- No browser writes in user:<id>. lobby: presence only. match:<id>: its players' score and presence.
create policy "contador67 write" on realtime.messages for insert to authenticated with check (
  ((select realtime.topic()) = 'lobby' and extension = 'presence')
  or ((select realtime.topic()) like 'match:%'
      and extension in ('broadcast', 'presence')
      and public.is_match_player((select realtime.topic())))
);
