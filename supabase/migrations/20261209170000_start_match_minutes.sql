-- Pelada Pro: the match length is chosen when the match starts.
--
-- start_match takes the minutes of each period. The value is also saved as the
-- group's default, so the next match starts with the same length already filled in.
-- Without minutes, the match keeps the length copied from the group when the teams
-- were drawn.

drop function if exists public.start_match(uuid);

create or replace function public.start_match(p_match uuid, p_period_minutes int default null)
returns void language plpgsql set search_path = '' as $$
declare
  m public.matches;
  v_a int;
  v_b int;
begin
  select * into m from public.matches where id = p_match for update;
  if m.id is null or m.status <> 'draft' then
    raise exception 'Esta partida não pode ser iniciada';
  end if;
  if p_period_minutes is not null and p_period_minutes not between 1 and 90 then
    raise exception 'A duração deve ser de 1 a 90 minutos';
  end if;
  select count(*) filter (where team = 'A'), count(*) filter (where team = 'B')
    into v_a, v_b
  from public.match_players where match_id = p_match;
  if v_a <> m.players_per_team or v_b <> m.players_per_team then
    raise exception 'Os times devem ter % jogadores cada', m.players_per_team;
  end if;
  update public.matches set
    status = 'in_progress',
    started_at = now(),
    running_since = now(),
    current_period = 1,
    period_elapsed_seconds = 0,
    period_minutes = coalesce(p_period_minutes, m.period_minutes)
  where id = p_match;
  if p_period_minutes is not null then
    update public.groups set period_minutes = p_period_minutes
    where id = m.group_id and period_minutes <> p_period_minutes;
  end if;
end;
$$;

-- Signed-in users only, as for the other functions of the app.
revoke execute on function public.start_match(uuid, int) from public, anon;
grant execute on function public.start_match(uuid, int) to authenticated;

-- The app calls the new signature right away.
notify pgrst, 'reload schema';
