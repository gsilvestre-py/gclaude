-- Pelada Pro: initial schema
--
-- Design notes
-- * Every table carries group_id so row-level security and realtime filters stay cheap.
--   BEFORE triggers derive group_id from the parent row, so a client can never point a
--   row at a group it does not belong to.
-- * Members can read everything in their groups; only admins write. The group creator
--   becomes admin automatically.
-- * The live match state (queue, lineups, clock, events) lives in the database, so every
--   device sees the same match and nothing is lost when a browser is closed.
-- * Scores are recomputed from events by a trigger, so editing or deleting an event in
--   the history can never leave the scoreboard out of sync.
-- * Every player who takes part in a match, substitutes included, gets a match_players
--   row with the final result, so statistics count everyone.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (description is null or char_length(description) <= 500),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  players_per_team smallint not null default 5 check (players_per_team between 1 and 11),
  number_of_periods smallint not null default 1 check (number_of_periods between 1 and 4),
  period_minutes smallint not null default 20 check (period_minutes between 1 and 90),
  goal_limit smallint check (goal_limit is null or goal_limit between 1 and 50),
  count_own_goals boolean not null default true,
  keep_screen_on boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  positions text[] not null default '{}' check (cardinality(positions) <= 3),
  shirt_number smallint check (shirt_number is null or shirt_number between 0 and 999),
  preferred_foot text not null default 'right' check (preferred_foot in ('right', 'left', 'both')),
  is_active boolean not null default true,
  photo_path text,
  -- Outfield attributes (1-10)
  pace smallint not null default 5 check (pace between 1 and 10),
  shooting smallint not null default 5 check (shooting between 1 and 10),
  passing smallint not null default 5 check (passing between 1 and 10),
  dribbling smallint not null default 5 check (dribbling between 1 and 10),
  defending smallint not null default 5 check (defending between 1 and 10),
  physical smallint not null default 5 check (physical between 1 and 10),
  -- Goalkeeper attributes (1-10)
  reach smallint not null default 5 check (reach between 1 and 10),
  distribution smallint not null default 5 check (distribution between 1 and 10),
  positioning smallint not null default 5 check (positioning between 1 and 10),
  reflexes smallint not null default 5 check (reflexes between 1 and 10),
  elasticity smallint not null default 5 check (elasticity between 1 and 10),
  -- Overall rating used by the team draw: average of the six attributes that apply.
  rating numeric(3, 1) generated always as (
    case
      when 'Goleiro' = any (positions)
        then round((reach + distribution + positioning + reflexes + elasticity + physical) / 6.0, 1)
      else round((pace + shooting + passing + dribbling + defending + physical) / 6.0, 1)
    end
  ) stored,
  created_at timestamptz not null default now()
);
create index players_group_idx on public.players (group_id, name);

-- A "match day" is one pelada session: it holds the arrival queue shared by its matches.
create table public.match_days (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  played_on date not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index match_days_one_open_per_group on public.match_days (group_id) where status = 'open';
create index match_days_group_idx on public.match_days (group_id, played_on desc);

-- Arrival queue. position is the order of the line; players currently on the pitch are
-- hidden from the line by the client, and rotation rewrites positions.
create table public.queue_entries (
  id uuid primary key default gen_random_uuid(),
  match_day_id uuid not null references public.match_days (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  position integer not null,
  arrived_at timestamptz not null default now(),
  unique (match_day_id, player_id)
);
create index queue_entries_day_idx on public.queue_entries (match_day_id, position);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  match_day_id uuid references public.match_days (id) on delete set null,
  status text not null default 'draft'
    check (status in ('draft', 'in_progress', 'paused', 'finished', 'cancelled')),
  draw_mode text check (draw_mode in ('arrival', 'balanced', 'technical', 'rotation', 'manual')),
  team_a_color text not null default 'red'
    check (team_a_color in ('white', 'black', 'green', 'red', 'yellow', 'blue', 'orange')),
  team_b_color text not null default 'blue'
    check (team_b_color in ('white', 'black', 'green', 'red', 'yellow', 'blue', 'orange')),
  -- Rules are copied from the group when the match is created (see set_match_defaults).
  players_per_team smallint not null,
  number_of_periods smallint not null,
  period_minutes smallint not null,
  goal_limit smallint,
  -- Clock: seconds already played in the current period, plus the running stretch since
  -- running_since (null while paused). started_at is never rewritten.
  current_period smallint not null default 1,
  period_elapsed_seconds integer not null default 0 check (period_elapsed_seconds >= 0),
  running_since timestamptz,
  team_a_score smallint not null default 0,
  team_b_score smallint not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  check (team_a_color <> team_b_color)
);
create unique index matches_one_active_per_day on public.matches (match_day_id)
  where status in ('draft', 'in_progress', 'paused');
create index matches_group_finished_idx on public.matches (group_id, status, finished_at desc);

create table public.match_players (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  player_id uuid not null references public.players (id),
  team text not null check (team in ('A', 'B')),
  status text not null default 'playing' check (status in ('playing', 'subbed_out', 'sent_off', 'removed')),
  joined_as_sub boolean not null default false,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  result text check (result in ('win', 'draw', 'loss')),
  unique (match_id, player_id)
);
create index match_players_player_idx on public.match_players (player_id);

create table public.match_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  type text not null check (type in ('goal', 'own_goal', 'yellow_card', 'red_card', 'substitution', 'removed')),
  -- Team of player_id. For an own goal the point goes to the other team.
  team text not null check (team in ('A', 'B')),
  player_id uuid not null references public.players (id),
  assist_player_id uuid references public.players (id),
  in_player_id uuid references public.players (id),
  period smallint not null default 1,
  match_second integer not null default 0 check (match_second >= 0),
  -- clock_timestamp keeps "undo last" ordering right even inside one transaction.
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  check (assist_player_id is null or (type = 'goal' and assist_player_id <> player_id)),
  check ((type = 'substitution') = (in_player_id is not null))
);
create index match_events_match_idx on public.match_events (match_id, created_at);
create index match_events_player_idx on public.match_events (player_id);
create index match_events_assist_idx on public.match_events (assist_player_id);
create index match_events_in_player_idx on public.match_events (in_player_id);

-- ---------------------------------------------------------------------------
-- Membership helpers (security definer so policies can call them without recursion)
-- ---------------------------------------------------------------------------

create function public.is_group_member(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group and m.user_id = (select auth.uid())
  );
$$;

create function public.is_group_admin(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group and m.user_id = (select auth.uid()) and m.role = 'admin'
  );
$$;

-- Storage paths start with the group id as text: "<group_id>/<file>".
create function public.is_group_admin_path(p_folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id::text = p_folder and m.user_id = (select auth.uid()) and m.role = 'admin'
  );
$$;

create function public.is_group_member_path(p_folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id::text = p_folder and m.user_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- New auth user -> profile row.
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- New group -> creator becomes admin.
create function public.handle_new_group()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.group_members (group_id, user_id, role) values (new.id, new.created_by, 'admin');
  return new;
end;
$$;
create trigger on_group_created
  after insert on public.groups
  for each row execute function public.handle_new_group();

-- Checks that a player belongs to the given group.
create function public.assert_player_in_group(p_player uuid, p_group uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_player is not null and not exists (
    select 1 from public.players p where p.id = p_player and p.group_id = p_group
  ) then
    raise exception 'Jogador não pertence a este grupo' using errcode = 'P0001';
  end if;
end;
$$;

create function public.prepare_queue_entry()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select d.group_id into new.group_id from public.match_days d where d.id = new.match_day_id;
  if new.group_id is null then
    raise exception 'Dia de pelada não encontrado';
  end if;
  perform public.assert_player_in_group(new.player_id, new.group_id);
  return new;
end;
$$;
create trigger queue_entries_prepare
  before insert or update on public.queue_entries
  for each row execute function public.prepare_queue_entry();

-- New match -> copy the group's rules unless given; keep group_id consistent with the day.
create function public.set_match_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  g public.groups;
begin
  if new.match_day_id is not null then
    select d.group_id into new.group_id from public.match_days d where d.id = new.match_day_id;
  end if;
  select * into g from public.groups where id = new.group_id;
  if g.id is null then
    raise exception 'Grupo não encontrado';
  end if;
  if tg_op = 'INSERT' then
    new.players_per_team := coalesce(new.players_per_team, g.players_per_team);
    new.number_of_periods := coalesce(new.number_of_periods, g.number_of_periods);
    new.period_minutes := coalesce(new.period_minutes, g.period_minutes);
    new.goal_limit := coalesce(new.goal_limit, g.goal_limit);
  end if;
  return new;
end;
$$;
create trigger matches_defaults
  before insert or update of group_id, match_day_id on public.matches
  for each row execute function public.set_match_defaults();

create function public.prepare_match_player()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select m.group_id into new.group_id from public.matches m where m.id = new.match_id;
  if new.group_id is null then
    raise exception 'Partida não encontrada';
  end if;
  perform public.assert_player_in_group(new.player_id, new.group_id);
  return new;
end;
$$;
create trigger match_players_prepare
  before insert or update on public.match_players
  for each row execute function public.prepare_match_player();

-- Events: derive group and team from the match lineup and validate the players involved.
create function public.prepare_match_event()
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
  return new;
end;
$$;
create trigger match_events_prepare
  before insert or update on public.match_events
  for each row execute function public.prepare_match_event();

-- Scores always come from the events.
create function public.refresh_match_score(p_match uuid)
returns void language sql security definer set search_path = '' as $$
  update public.matches m set
    team_a_score = (
      select count(*) from public.match_events e
      where e.match_id = p_match
        and ((e.type = 'goal' and e.team = 'A') or (e.type = 'own_goal' and e.team = 'B'))
    ),
    team_b_score = (
      select count(*) from public.match_events e
      where e.match_id = p_match
        and ((e.type = 'goal' and e.team = 'B') or (e.type = 'own_goal' and e.team = 'A'))
    )
  where m.id = p_match;
$$;

-- A finished match keeps its players' results in line with the (possibly edited) score.
create function public.refresh_match_results(p_match uuid)
returns void language sql security definer set search_path = '' as $$
  update public.match_players mp set result = case
      when m.team_a_score = m.team_b_score then 'draw'
      when (mp.team = 'A') = (m.team_a_score > m.team_b_score) then 'win'
      else 'loss'
    end
  from public.matches m
  where m.id = p_match and mp.match_id = m.id and m.status = 'finished';
$$;

create function public.on_match_event_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.refresh_match_score(new.match_id);
    perform public.refresh_match_results(new.match_id);
  end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.match_id <> new.match_id) then
    perform public.refresh_match_score(old.match_id);
    perform public.refresh_match_results(old.match_id);
  end if;
  return null;
end;
$$;
create trigger match_events_score
  after insert or update or delete on public.match_events
  for each row execute function public.on_match_event_change();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.players enable row level security;
alter table public.match_days enable row level security;
alter table public.queue_entries enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.match_events enable row level security;

create policy "Own profile or group mates" on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.group_members mine
      join public.group_members theirs on theirs.group_id = mine.group_id
      where mine.user_id = (select auth.uid()) and theirs.user_id = profiles.id
    )
  );
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Members read group" on public.groups for select to authenticated
  using (public.is_group_member(id) or created_by = (select auth.uid()));
create policy "Users create groups" on public.groups for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy "Admins update group" on public.groups for update to authenticated
  using (public.is_group_admin(id)) with check (public.is_group_admin(id));
create policy "Admins delete group" on public.groups for delete to authenticated
  using (public.is_group_admin(id));

create policy "Members read members" on public.group_members for select to authenticated
  using (public.is_group_member(group_id));
create policy "Admins add members" on public.group_members for insert to authenticated
  with check (public.is_group_admin(group_id));
create policy "Admins update members" on public.group_members for update to authenticated
  using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));
create policy "Admins remove members" on public.group_members for delete to authenticated
  using (public.is_group_admin(group_id));

-- Same rule for every group-scoped table: members read, admins write.
do $$
declare
  t text;
begin
  foreach t in array array['players', 'match_days', 'queue_entries', 'matches', 'match_players', 'match_events']
  loop
    execute format(
      'create policy "Members read" on public.%I for select to authenticated using (public.is_group_member(group_id))', t);
    execute format(
      'create policy "Admins insert" on public.%I for insert to authenticated with check (public.is_group_admin(group_id))', t);
    execute format(
      'create policy "Admins update" on public.%I for update to authenticated using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id))', t);
    execute format(
      'create policy "Admins delete" on public.%I for delete to authenticated using (public.is_group_admin(group_id))', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Statistics view (one row per player per finished match)
-- ---------------------------------------------------------------------------

create view public.player_match_stats with (security_invoker = true) as
select
  mp.group_id,
  mp.match_id,
  m.match_day_id,
  m.finished_at,
  mp.player_id,
  mp.team,
  mp.result,
  mp.joined_as_sub,
  (select count(*) from public.match_events e
    where e.match_id = mp.match_id and e.player_id = mp.player_id and e.type = 'goal')::int as goals,
  (select count(*) from public.match_events e
    where e.match_id = mp.match_id and e.assist_player_id = mp.player_id and e.type = 'goal')::int as assists,
  (select count(*) from public.match_events e
    where e.match_id = mp.match_id and e.player_id = mp.player_id and e.type = 'own_goal')::int as own_goals,
  (select count(*) from public.match_events e
    where e.match_id = mp.match_id and e.player_id = mp.player_id and e.type = 'yellow_card')::int as yellow_cards,
  (select count(*) from public.match_events e
    where e.match_id = mp.match_id and e.player_id = mp.player_id and e.type = 'red_card')::int as red_cards
from public.match_players mp
join public.matches m on m.id = mp.match_id
where m.status = 'finished';

-- ---------------------------------------------------------------------------
-- Match-day functions (security invoker: row-level security still applies)
-- ---------------------------------------------------------------------------

-- Returns the group's open match day, opening one for p_date if there is none.
create function public.get_or_open_match_day(p_group uuid, p_date date)
returns public.match_days language plpgsql set search_path = '' as $$
declare
  d public.match_days;
begin
  select * into d from public.match_days where group_id = p_group and status = 'open';
  if d.id is null then
    insert into public.match_days (group_id, played_on) values (p_group, p_date)
    on conflict (group_id) where status = 'open' do nothing
    returning * into d;
    if d.id is null then
      select * into d from public.match_days where group_id = p_group and status = 'open';
    end if;
  end if;
  return d;
end;
$$;

-- Adds a player at the end of the line.
create function public.add_to_queue(p_day uuid, p_player uuid)
returns void language plpgsql set search_path = '' as $$
begin
  insert into public.queue_entries (match_day_id, group_id, player_id, position)
  select p_day, d.group_id, p_player,
    coalesce((select max(q.position) from public.queue_entries q where q.match_day_id = p_day), 0) + 1
  from public.match_days d where d.id = p_day;
end;
$$;

-- Rewrites the line: listed players first, in order; the rest keep their relative order.
create function public.reorder_queue(p_day uuid, p_player_ids uuid[])
returns void language plpgsql set search_path = '' as $$
begin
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

-- Replaces the day's draft match (teams drawn but not started) with new lineups.
create function public.save_draft_match(
  p_day uuid,
  p_team_a uuid[],
  p_team_b uuid[],
  p_team_a_color text,
  p_team_b_color text,
  p_draw_mode text
)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_group uuid;
  v_match uuid;
begin
  select group_id into v_group from public.match_days where id = p_day and status = 'open';
  if v_group is null then
    raise exception 'Dia de pelada não encontrado ou encerrado';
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

  insert into public.matches (group_id, match_day_id, status, team_a_color, team_b_color, draw_mode)
  values (v_group, p_day, 'draft', p_team_a_color, p_team_b_color, p_draw_mode)
  returning id into v_match;

  insert into public.match_players (match_id, group_id, player_id, team)
  select v_match, v_group, a, 'A' from unnest(p_team_a) as a
  union all
  select v_match, v_group, b, 'B' from unnest(p_team_b) as b;

  return v_match;
end;
$$;

create function public.start_match(p_match uuid)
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
    period_elapsed_seconds = 0
  where id = p_match;
end;
$$;

-- Clock control using server time, so every device shows the same clock.
-- p_action: 'pause' | 'resume' | 'next_period'
create function public.set_match_clock(p_match uuid, p_action text)
returns void language plpgsql set search_path = '' as $$
declare
  m public.matches;
  v_elapsed int;
begin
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

-- Seconds played in the current period right now.
create function public.match_clock_seconds(m public.matches)
returns int language sql stable set search_path = '' as $$
  select least(
    m.period_elapsed_seconds + coalesce(floor(extract(epoch from (now() - m.running_since)))::int, 0),
    m.period_minutes * 60
  );
$$;

-- Records a goal, own goal, card or removal at the current clock time.
create function public.record_event(
  p_match uuid,
  p_type text,
  p_player uuid,
  p_assist uuid default null
)
returns uuid language plpgsql set search_path = '' as $$
declare
  m public.matches;
  v_id uuid;
begin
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
    -- A player sent off or taken off goes to the end of the line instead of jumping
    -- straight into the next match.
    if m.match_day_id is not null then
      update public.queue_entries q
        set position = (select max(q2.position) + 1 from public.queue_entries q2 where q2.match_day_id = m.match_day_id)
        where q.match_day_id = m.match_day_id and q.player_id = p_player;
    end if;
  end if;
  return v_id;
end;
$$;

-- Removes the most recent goal, own goal, card or removal of a running match.
create function public.undo_last_event(p_match uuid)
returns text language plpgsql set search_path = '' as $$
declare
  m public.matches;
  e public.match_events;
  v_prev text;
  v_out_pos int;
  v_in_pos int;
begin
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
    -- The player who came in goes back to how they were before: out of the match
    -- altogether, or subbed out / removed if they had played earlier in it.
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
    -- Swap the two back in the line.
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

-- Swaps a player on the pitch for one from the line. The substitute gets a match row
-- (so the result counts for them) and takes the leaving player's place in the line.
create function public.substitute_player(p_match uuid, p_out uuid, p_in uuid)
returns void language plpgsql set search_path = '' as $$
declare
  m public.matches;
  v_team text;
  v_out_pos int;
  v_in_pos int;
begin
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

-- Ends the match and stores each participant's result.
create function public.finish_match(p_match uuid)
returns void language plpgsql set search_path = '' as $$
declare
  m public.matches;
begin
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

-- Closes the pelada session. Refuses while a match is running.
create function public.close_match_day(p_day uuid)
returns void language plpgsql set search_path = '' as $$
begin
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

-- Supabase grants anon (signed-out visitors) access to new tables and functions by
-- default. Nothing in the app is public, so only signed-in users get access.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from public, anon;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.player_match_stats to authenticated;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.refresh_match_score(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_match_results(uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_new_group() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: every device watching the group gets live updates
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.players, public.match_days, public.queue_entries,
      public.matches, public.match_players, public.match_events;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Storage: player photos at "<group_id>/<player_id>-<timestamp>.jpg"
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Members read player photos" on storage.objects for select to authenticated
  using (bucket_id = 'player-photos' and public.is_group_member_path((storage.foldername(name))[1]));
create policy "Admins upload player photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'player-photos' and public.is_group_admin_path((storage.foldername(name))[1]));
create policy "Admins update player photos" on storage.objects for update to authenticated
  using (bucket_id = 'player-photos' and public.is_group_admin_path((storage.foldername(name))[1]));
create policy "Admins delete player photos" on storage.objects for delete to authenticated
  using (bucket_id = 'player-photos' and public.is_group_admin_path((storage.foldername(name))[1]));
