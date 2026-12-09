-- Dois ou Oito: "link da mesa".
--
-- An admin shares a link for the day's pelada. Whoever opens it gets an anonymous
-- Supabase session (no account to create), says their name, and can run the day's
-- matches: arrivals, draw, clock, goals, cards, substitutions, finishing and the
-- next match. They cannot touch players, settings, history or other days.
--
-- * The link is a long random code, valid for 12 hours, until the admin cancels it or
--   until the pelada is closed, whichever comes first. A new link cancels the old one.
-- * Guests only read what the day needs (group, players, the day's queue and
--   matches). All their writes go through the functions below, which check that the
--   caller is an admin of the group or a guest of that day.
-- * Every event stores the name of whoever recorded it ("marcado por João").
-- * Anonymous sessions cannot create groups.
--
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.match_day_links (
  id uuid primary key default gen_random_uuid(),
  match_day_id uuid not null references public.match_days (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  token text not null unique,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create unique index if not exists match_day_links_one_active
  on public.match_day_links (match_day_id) where revoked_at is null;

-- One row per device (anonymous session) that joined the day through a link.
create table if not exists public.match_day_guests (
  match_day_id uuid not null references public.match_days (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  link_id uuid not null references public.match_day_links (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  joined_at timestamptz not null default now(),
  blocked_at timestamptz,
  primary key (match_day_id, user_id)
);
create index if not exists match_day_guests_user_idx on public.match_day_guests (user_id);
create index if not exists match_day_guests_group_idx on public.match_day_guests (group_id);

alter table public.match_events add column if not exists created_by_name text;

-- ---------------------------------------------------------------------------
-- Permission helpers
-- ---------------------------------------------------------------------------

-- True when the caller joined this open day through its current, valid link.
create or replace function public.is_day_guest(p_day uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.match_day_guests g
    join public.match_day_links l on l.id = g.link_id
    join public.match_days d on d.id = g.match_day_id
    where g.match_day_id = p_day
      and g.user_id = (select auth.uid())
      and g.blocked_at is null
      and l.revoked_at is null
      and l.expires_at > now()
      and d.status = 'open'
  );
$$;

-- True when the caller is a guest of the group's open day.
create or replace function public.is_group_guest(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.match_day_guests g
    join public.match_day_links l on l.id = g.link_id
    join public.match_days d on d.id = g.match_day_id
    where g.group_id = p_group
      and g.user_id = (select auth.uid())
      and g.blocked_at is null
      and l.revoked_at is null
      and l.expires_at > now()
      and d.status = 'open'
  );
$$;

create or replace function public.is_match_guest(p_match uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_day_guest((select m.match_day_id from public.matches m where m.id = p_match)), false);
$$;

-- Admins of the group, or guests of that day, may run the day.
create or replace function public.assert_can_run_day(p_day uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  v_group uuid;
begin
  select d.group_id into v_group from public.match_days d where d.id = p_day;
  if v_group is null then
    raise exception 'Dia de pelada não encontrado';
  end if;
  if public.is_group_admin(v_group) or public.is_day_guest(p_day) then
    return;
  end if;
  raise exception 'Sem permissão para controlar esta pelada. Se você entrou por um link, ele foi cancelado ou expirou.';
end;
$$;

create or replace function public.assert_can_run_match(p_match uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  v_group uuid;
  v_day uuid;
begin
  select m.group_id, m.match_day_id into v_group, v_day from public.matches m where m.id = p_match;
  if v_group is null then
    return; -- the calling function reports the missing match
  end if;
  if public.is_group_admin(v_group) or (v_day is not null and public.is_day_guest(v_day)) then
    return;
  end if;
  raise exception 'Sem permissão para controlar esta partida. Se você entrou por um link, ele foi cancelado ou expirou.';
end;
$$;

-- 22 url-safe characters (122 random bits).
create or replace function public.new_link_token()
returns text language sql volatile set search_path = '' as $$
  select rtrim(translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/', '-_'), '=');
$$;

-- ---------------------------------------------------------------------------
-- Row-level security: guests read only what the day needs
-- ---------------------------------------------------------------------------

alter table public.match_day_links enable row level security;
alter table public.match_day_guests enable row level security;

drop policy if exists "Admins read links" on public.match_day_links;
create policy "Admins read links" on public.match_day_links for select to authenticated
  using (public.is_group_admin(group_id));

drop policy if exists "Admins read guests, guests read themselves" on public.match_day_guests;
create policy "Admins read guests, guests read themselves" on public.match_day_guests for select to authenticated
  using (public.is_group_admin(group_id) or user_id = (select auth.uid()));

drop policy if exists "Guests read group" on public.groups;
create policy "Guests read group" on public.groups for select to authenticated
  using (public.is_group_guest(id));
drop policy if exists "Guests read players" on public.players;
create policy "Guests read players" on public.players for select to authenticated
  using (public.is_group_guest(group_id));
drop policy if exists "Guests read day" on public.match_days;
create policy "Guests read day" on public.match_days for select to authenticated
  using (public.is_day_guest(id));
drop policy if exists "Guests read queue" on public.queue_entries;
create policy "Guests read queue" on public.queue_entries for select to authenticated
  using (public.is_day_guest(match_day_id));
drop policy if exists "Guests read matches" on public.matches;
create policy "Guests read matches" on public.matches for select to authenticated
  using (public.is_day_guest(match_day_id));
drop policy if exists "Guests read lineups" on public.match_players;
create policy "Guests read lineups" on public.match_players for select to authenticated
  using (public.is_match_guest(match_id));
drop policy if exists "Guests read events" on public.match_events;
create policy "Guests read events" on public.match_events for select to authenticated
  using (public.is_match_guest(match_id));

-- Anonymous sessions exist only to run a shared pelada: they cannot create groups.
drop policy if exists "Users create groups" on public.groups;
create policy "Users create groups" on public.groups for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );

-- ---------------------------------------------------------------------------
-- Link management (admins) and joining (anyone with the link)
-- ---------------------------------------------------------------------------

-- Creates the day's link, cancelling the previous one.
create or replace function public.create_match_link(p_day uuid)
returns public.match_day_links language plpgsql security definer set search_path = '' as $$
declare
  d public.match_days;
  l public.match_day_links;
begin
  select * into d from public.match_days where id = p_day;
  if d.id is null or not public.is_group_admin(d.group_id) then
    raise exception 'Só um administrador do grupo pode compartilhar o controle.';
  end if;
  if d.status <> 'open' then
    raise exception 'Esta pelada já foi encerrada.';
  end if;
  update public.match_day_links set revoked_at = now() where match_day_id = p_day and revoked_at is null;
  insert into public.match_day_links (match_day_id, group_id, token, expires_at)
  values (p_day, d.group_id, public.new_link_token(), now() + interval '12 hours')
  returning * into l;
  return l;
end;
$$;

create or replace function public.revoke_match_link(p_day uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid;
begin
  select group_id into v_group from public.match_days where id = p_day;
  if v_group is null or not public.is_group_admin(v_group) then
    raise exception 'Só um administrador do grupo pode cancelar o link.';
  end if;
  update public.match_day_links set revoked_at = now() where match_day_id = p_day and revoked_at is null;
end;
$$;

-- Blocks (or lets back in) one device of the day.
create or replace function public.set_match_guest_blocked(p_day uuid, p_user uuid, p_blocked boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid;
begin
  select group_id into v_group from public.match_days where id = p_day;
  if v_group is null or not public.is_group_admin(v_group) then
    raise exception 'Só um administrador do grupo pode remover aparelhos.';
  end if;
  update public.match_day_guests
    set blocked_at = case when p_blocked then coalesce(blocked_at, now()) end
    where match_day_id = p_day and user_id = p_user;
end;
$$;

-- What the link page shows before joining. Open to signed-out visitors: it only
-- tells the group name, the date and whether the link still works.
create or replace function public.peek_match_link(p_token text)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'group_name', g.name,
    'played_on', d.played_on,
    'state', case
      when l.revoked_at is not null then 'revoked'
      when d.status <> 'open' then 'closed'
      when l.expires_at <= now() then 'expired'
      else 'ok'
    end
  )
  from public.match_day_links l
  join public.match_days d on d.id = l.match_day_id
  join public.groups g on g.id = l.group_id
  where l.token = p_token;
$$;

-- Joins the day through its link. Admins of the group are told to use the app as usual.
create or replace function public.join_match_day(p_token text, p_name text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  l public.match_day_links;
  d public.match_days;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if (select auth.uid()) is null then
    raise exception 'Sessão não encontrada. Abra o link de novo.';
  end if;
  select * into l from public.match_day_links where token = p_token;
  if l.id is null then
    raise exception 'Link inválido. Confira se ele foi copiado inteiro.';
  end if;
  select * into d from public.match_days where id = l.match_day_id;
  if l.revoked_at is not null then
    raise exception 'Este link foi cancelado. Peça um novo ao responsável pela pelada.';
  end if;
  if d.status <> 'open' then
    raise exception 'Esta pelada já foi encerrada.';
  end if;
  if l.expires_at <= now() then
    raise exception 'Este link expirou. Peça um novo ao responsável pela pelada.';
  end if;
  if public.is_group_admin(d.group_id) then
    return json_build_object('group_id', d.group_id, 'match_day_id', d.id, 'role', 'admin');
  end if;
  if exists (
    select 1 from public.match_day_guests
    where match_day_id = d.id and user_id = (select auth.uid()) and blocked_at is not null
  ) then
    raise exception 'Este celular foi tirado da mesa pelo responsável pela pelada.';
  end if;
  if char_length(v_name) not between 1 and 40 then
    raise exception 'Diga seu nome (até 40 letras).';
  end if;
  insert into public.match_day_guests (match_day_id, user_id, group_id, link_id, display_name)
  values (d.id, (select auth.uid()), d.group_id, l.id, v_name)
  on conflict (match_day_id, user_id) do update
    set link_id = excluded.link_id, display_name = excluded.display_name;
  return json_build_object('group_id', d.group_id, 'match_day_id', d.id, 'role', 'guest');
end;
$$;

-- ---------------------------------------------------------------------------
-- Events remember who recorded them
-- ---------------------------------------------------------------------------

create or replace function public.prepare_match_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_assist_team text;
begin
  select m.group_id, m.status into new.group_id, v_status from public.matches m where m.id = new.match_id;
  if new.group_id is null then
    raise exception 'Partida não encontrada';
  end if;
  if v_status in ('draft', 'cancelled') then
    raise exception 'A partida não está em andamento';
  end if;

  select mp.team into new.team
  from public.match_players mp
  where mp.match_id = new.match_id and mp.player_id = new.player_id;
  if new.team is null then
    raise exception 'O jogador não participou desta partida';
  end if;

  if new.type <> 'goal' then
    new.assist_player_id := null;
  end if;
  if new.assist_player_id is not null then
    select mp.team into v_assist_team
    from public.match_players mp
    where mp.match_id = new.match_id and mp.player_id = new.assist_player_id;
    if v_assist_team is distinct from new.team then
      raise exception 'A assistência precisa ser de um jogador do mesmo time';
    end if;
  end if;
  perform public.assert_player_in_group(new.in_player_id, new.group_id);

  if tg_op = 'INSERT' and new.created_by_name is null then
    new.created_by_name := coalesce(
      (select g.display_name
         from public.match_day_guests g
         join public.matches mm on mm.match_day_id = g.match_day_id
        where mm.id = new.match_id and g.user_id = (select auth.uid())),
      (select p.display_name from public.profiles p where p.id = (select auth.uid()))
    );
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Match-day functions: run with the owner's rights after checking the caller
-- ---------------------------------------------------------------------------

create or replace function public.add_to_queue(p_day uuid, p_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_can_run_day(p_day);
  insert into public.queue_entries (match_day_id, group_id, player_id, position)
  select p_day, d.group_id, p_player,
    coalesce((select max(q.position) from public.queue_entries q where q.match_day_id = p_day), 0) + 1
  from public.match_days d where d.id = p_day and d.status = 'open';
end;
$$;

create or replace function public.remove_from_queue(p_day uuid, p_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_can_run_day(p_day);
  delete from public.queue_entries where match_day_id = p_day and player_id = p_player;
end;
$$;

create or replace function public.reorder_queue(p_day uuid, p_player_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_can_run_day(p_day);
  with listed as (
    select player_id, ord::int as pos
    from unnest(p_player_ids) with ordinality as u(player_id, ord)
  ),
  others as (
    select q.player_id,
      cardinality(p_player_ids) + row_number() over (order by q.position)::int as pos
    from public.queue_entries q
    where q.match_day_id = p_day and q.player_id <> all (p_player_ids)
  ),
  new_order as (
    select * from listed union all select * from others
  )
  update public.queue_entries q set position = n.pos
  from new_order n
  where q.match_day_id = p_day and q.player_id = n.player_id and q.position <> n.pos;
end;
$$;

-- Players per team now travels with the draft; it also becomes the group's default.
drop function if exists public.save_draft_match(uuid, uuid[], uuid[], text, text, text);
create or replace function public.save_draft_match(
  p_day uuid,
  p_team_a uuid[],
  p_team_b uuid[],
  p_team_a_color text,
  p_team_b_color text,
  p_draw_mode text,
  p_players_per_team int default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid;
  v_match uuid;
begin
  perform public.assert_can_run_day(p_day);
  select group_id into v_group from public.match_days where id = p_day and status = 'open';
  if v_group is null then
    raise exception 'Dia de pelada não encontrado ou encerrado';
  end if;
  if p_players_per_team is not null and p_players_per_team not between 1 and 11 then
    raise exception 'Cada time deve ter de 1 a 11 jogadores';
  end if;
  if exists (
    select 1 from public.matches
    where match_day_id = p_day and status in ('in_progress', 'paused')
  ) then
    raise exception 'Finalize a partida atual antes de montar novos times';
  end if;
  if p_team_a && p_team_b then
    raise exception 'Um jogador não pode estar nos dois times';
  end if;

  delete from public.matches where match_day_id = p_day and status = 'draft';

  insert into public.matches (group_id, match_day_id, status, team_a_color, team_b_color, draw_mode, players_per_team)
  values (v_group, p_day, 'draft', p_team_a_color, p_team_b_color, p_draw_mode, p_players_per_team)
  returning id into v_match;

  insert into public.match_players (match_id, group_id, player_id, team)
  select v_match, v_group, a, 'A' from unnest(p_team_a) as a
  union all
  select v_match, v_group, b, 'B' from unnest(p_team_b) as b;

  if p_players_per_team is not null then
    update public.groups set players_per_team = p_players_per_team
    where id = v_group and players_per_team <> p_players_per_team;
  end if;
  return v_match;
end;
$$;

create or replace function public.set_match_colors(p_match uuid, p_team_a_color text, p_team_b_color text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_can_run_match(p_match);
  update public.matches set team_a_color = p_team_a_color, team_b_color = p_team_b_color
  where id = p_match and status in ('draft', 'in_progress', 'paused');
end;
$$;

-- Undoes drawn teams, or calls off a running match (it does not count anywhere).
create or replace function public.cancel_match(p_match uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_can_run_match(p_match);
  update public.matches set status = 'cancelled', running_since = null
  where id = p_match and status in ('draft', 'in_progress', 'paused');
end;
$$;

create or replace function public.start_match(p_match uuid, p_period_minutes int default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  v_a int;
  v_b int;
begin
  perform public.assert_can_run_match(p_match);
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

create or replace function public.set_match_clock(p_match uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  v_elapsed int;
begin
  perform public.assert_can_run_match(p_match);
  select * into m from public.matches where id = p_match for update;
  if m.id is null or m.status not in ('in_progress', 'paused') then
    raise exception 'A partida não está em andamento';
  end if;
  v_elapsed := m.period_elapsed_seconds
    + coalesce(floor(extract(epoch from (now() - m.running_since)))::int, 0);
  v_elapsed := least(v_elapsed, m.period_minutes * 60);

  if p_action = 'pause' then
    update public.matches
      set status = 'paused', running_since = null, period_elapsed_seconds = v_elapsed
      where id = p_match;
  elsif p_action = 'resume' then
    if m.running_since is null then
      update public.matches set status = 'in_progress', running_since = now() where id = p_match;
    end if;
  elsif p_action = 'next_period' then
    if m.current_period >= m.number_of_periods then
      raise exception 'Esta já é a última etapa da partida';
    end if;
    update public.matches set
      status = 'paused',
      running_since = null,
      current_period = m.current_period + 1,
      period_elapsed_seconds = 0
    where id = p_match;
  else
    raise exception 'Ação inválida: %', p_action;
  end if;
end;
$$;

create or replace function public.record_event(
  p_match uuid,
  p_type text,
  p_player uuid,
  p_assist uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  v_id uuid;
begin
  perform public.assert_can_run_match(p_match);
  select * into m from public.matches where id = p_match for update;
  if m.id is null or m.status not in ('in_progress', 'paused') then
    raise exception 'A partida não está em andamento';
  end if;
  if p_type not in ('goal', 'own_goal', 'yellow_card', 'red_card', 'removed') then
    raise exception 'Tipo de lance inválido';
  end if;
  if not exists (
    select 1 from public.match_players
    where match_id = p_match and player_id = p_player and status = 'playing'
  ) then
    raise exception 'O jogador não está em campo';
  end if;

  insert into public.match_events (match_id, group_id, type, team, player_id, assist_player_id, period, match_second)
  values (p_match, m.group_id, p_type, 'A', p_player, p_assist, m.current_period, public.match_clock_seconds(m))
  returning id into v_id;

  if p_type in ('red_card', 'removed') then
    update public.match_players
      set status = case when p_type = 'red_card' then 'sent_off' else 'removed' end, left_at = now()
      where match_id = p_match and player_id = p_player;
    if m.match_day_id is not null then
      update public.queue_entries q
        set position = (select max(q2.position) + 1 from public.queue_entries q2 where q2.match_day_id = m.match_day_id)
        where q.match_day_id = m.match_day_id and q.player_id = p_player;
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.undo_last_event(p_match uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  e public.match_events;
  v_prev text;
  v_out_pos int;
  v_in_pos int;
begin
  perform public.assert_can_run_match(p_match);
  select * into m from public.matches where id = p_match and status in ('in_progress', 'paused') for update;
  if m.id is null then
    raise exception 'A partida não está em andamento';
  end if;
  select * into e from public.match_events where match_id = p_match order by created_at desc limit 1;
  if e.id is null then
    raise exception 'Nenhum lance para desfazer';
  end if;
  delete from public.match_events where id = e.id;

  if e.type in ('red_card', 'removed') then
    update public.match_players set status = 'playing', left_at = null
      where match_id = p_match and player_id = e.player_id;
  elsif e.type = 'substitution' then
    select case when ev.type = 'removed' then 'removed' else 'subbed_out' end into v_prev
      from public.match_events ev
      where ev.match_id = p_match and ev.player_id = e.in_player_id and ev.type in ('substitution', 'removed')
      order by ev.created_at desc limit 1;
    if v_prev is null then
      delete from public.match_players where match_id = p_match and player_id = e.in_player_id;
    else
      update public.match_players set status = v_prev, left_at = coalesce(left_at, now())
        where match_id = p_match and player_id = e.in_player_id;
    end if;
    update public.match_players set status = 'playing', left_at = null
      where match_id = p_match and player_id = e.player_id;
    if m.match_day_id is not null then
      select position into v_out_pos from public.queue_entries where match_day_id = m.match_day_id and player_id = e.player_id;
      select position into v_in_pos from public.queue_entries where match_day_id = m.match_day_id and player_id = e.in_player_id;
      if v_out_pos is not null and v_in_pos is not null then
        update public.queue_entries set position = v_in_pos where match_day_id = m.match_day_id and player_id = e.player_id;
        update public.queue_entries set position = v_out_pos where match_day_id = m.match_day_id and player_id = e.in_player_id;
      end if;
    end if;
  end if;
  return e.type;
end;
$$;

create or replace function public.substitute_player(p_match uuid, p_out uuid, p_in uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  v_team text;
  v_out_pos int;
  v_in_pos int;
begin
  perform public.assert_can_run_match(p_match);
  select * into m from public.matches where id = p_match for update;
  if m.id is null or m.status not in ('in_progress', 'paused') then
    raise exception 'A partida não está em andamento';
  end if;
  select team into v_team from public.match_players
    where match_id = p_match and player_id = p_out and status = 'playing';
  if v_team is null then
    raise exception 'O jogador que sai não está em campo';
  end if;
  if exists (select 1 from public.match_players where match_id = p_match and player_id = p_in and status = 'playing') then
    raise exception 'O jogador que entra já está em campo';
  end if;
  if exists (select 1 from public.match_players where match_id = p_match and player_id = p_in and status = 'sent_off') then
    raise exception 'Jogador expulso não pode voltar nesta partida';
  end if;

  update public.match_players set status = 'subbed_out', left_at = now()
    where match_id = p_match and player_id = p_out;

  insert into public.match_players (match_id, group_id, player_id, team, status, joined_as_sub)
  values (p_match, m.group_id, p_in, v_team, 'playing', true)
  on conflict (match_id, player_id) do update
    set status = 'playing', team = excluded.team, left_at = null;

  insert into public.match_events (match_id, group_id, type, team, player_id, in_player_id, period, match_second)
  values (p_match, m.group_id, 'substitution', v_team, p_out, p_in, m.current_period, public.match_clock_seconds(m));

  if m.match_day_id is not null then
    select position into v_out_pos from public.queue_entries where match_day_id = m.match_day_id and player_id = p_out;
    select position into v_in_pos from public.queue_entries where match_day_id = m.match_day_id and player_id = p_in;
    if v_out_pos is not null and v_in_pos is not null then
      update public.queue_entries set position = v_in_pos where match_day_id = m.match_day_id and player_id = p_out;
      update public.queue_entries set position = v_out_pos where match_day_id = m.match_day_id and player_id = p_in;
    end if;
  end if;
end;
$$;

create or replace function public.finish_match(p_match uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
begin
  perform public.assert_can_run_match(p_match);
  select * into m from public.matches where id = p_match for update;
  if m.id is null or m.status not in ('in_progress', 'paused') then
    raise exception 'A partida não está em andamento';
  end if;
  update public.matches set
    status = 'finished',
    finished_at = now(),
    period_elapsed_seconds = public.match_clock_seconds(m),
    running_since = null
  where id = p_match;
  update public.match_players mp set result = case
      when mm.team_a_score = mm.team_b_score then 'draw'
      when (mp.team = 'A') = (mm.team_a_score > mm.team_b_score) then 'win'
      else 'loss'
    end
  from public.matches mm
  where mm.id = p_match and mp.match_id = mm.id;
end;
$$;

-- Closing the pelada stays with the admins (it also ends the day's link).
create or replace function public.close_match_day(p_day uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid;
begin
  select group_id into v_group from public.match_days where id = p_day;
  if v_group is null or not public.is_group_admin(v_group) then
    raise exception 'Só um administrador do grupo pode encerrar a pelada.';
  end if;
  if exists (select 1 from public.matches where match_day_id = p_day and status in ('in_progress', 'paused')) then
    raise exception 'Finalize a partida em andamento antes de encerrar o dia';
  end if;
  update public.matches set status = 'cancelled' where match_day_id = p_day and status = 'draft';
  update public.match_days set status = 'closed', closed_at = now() where id = p_day and status = 'open';
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on public.match_day_links, public.match_day_guests from anon, authenticated;
grant select on public.match_day_links, public.match_day_guests to authenticated;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.is_day_guest(uuid)',
    'public.is_group_guest(uuid)',
    'public.is_match_guest(uuid)',
    'public.assert_can_run_day(uuid)',
    'public.assert_can_run_match(uuid)',
    'public.create_match_link(uuid)',
    'public.revoke_match_link(uuid)',
    'public.set_match_guest_blocked(uuid, uuid, boolean)',
    'public.join_match_day(text, text)',
    'public.add_to_queue(uuid, uuid)',
    'public.remove_from_queue(uuid, uuid)',
    'public.reorder_queue(uuid, uuid[])',
    'public.save_draft_match(uuid, uuid[], uuid[], text, text, text, int)',
    'public.set_match_colors(uuid, text, text)',
    'public.cancel_match(uuid)',
    'public.start_match(uuid, int)',
    'public.set_match_clock(uuid, text)',
    'public.record_event(uuid, text, uuid, uuid)',
    'public.undo_last_event(uuid)',
    'public.substitute_player(uuid, uuid, uuid)',
    'public.finish_match(uuid)',
    'public.close_match_day(uuid)'
  ]
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

revoke execute on function public.new_link_token() from public, anon, authenticated;
revoke execute on function public.prepare_match_event() from public, anon, authenticated;
-- The link page asks about the link before the visitor has a session.
revoke execute on function public.peek_match_link(text) from public;
grant execute on function public.peek_match_link(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: admins see devices join; links update on every admin device
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_day_guests'
    ) then
      alter publication supabase_realtime add table public.match_day_guests;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_day_links'
    ) then
      alter publication supabase_realtime add table public.match_day_links;
    end if;
  end if;
end;
$$;

notify pgrst, 'reload schema';
