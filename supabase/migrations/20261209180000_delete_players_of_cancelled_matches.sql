-- Pelada Pro: a player who only appears in cancelled matches can be deleted.
--
-- Matches deleted from the history take their lineup and events with them (on delete
-- cascade), so test players can then be deleted too. But undone team draws and
-- cancelled matches also keep lineups, which are never shown anywhere and would still
-- block the delete ("has matches in the history"). Deleting a player now first deletes
-- the cancelled matches they were in. Finished matches still block it: those players
-- are marked inactive instead.

create or replace function public.delete_cancelled_matches_of_player()
returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.matches m
  where m.group_id = old.group_id
    and m.status = 'cancelled'
    and exists (select 1 from public.match_players mp where mp.match_id = m.id and mp.player_id = old.id);
  return old;
end;
$$;

drop trigger if exists players_delete_cancelled_matches on public.players;
create trigger players_delete_cancelled_matches
  before delete on public.players
  for each row execute function public.delete_cancelled_matches_of_player();

revoke execute on function public.delete_cancelled_matches_of_player() from public, anon, authenticated;
