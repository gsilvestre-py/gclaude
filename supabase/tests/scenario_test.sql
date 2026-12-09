-- End-to-end scenario for the schema, run on a local PostgreSQL after local_stubs.sql
-- and the migrations. Any failed assertion aborts with an error.
\set ON_ERROR_STOP 1
\o /dev/null

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'outsider@example.com');

do $$ begin
  assert (select count(*) from public.profiles) = 2, 'profiles created by trigger';
end $$;

-- Signed-out visitors (anon) cannot read tables or call the app's functions.
set role anon;
do $$ begin
  begin
    perform 1 from public.groups;
    assert false, 'anon should not read groups';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.get_or_open_match_day(gen_random_uuid(), current_date);
    assert false, 'anon should not call RPCs';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.start_match(gen_random_uuid(), 10);
    assert false, 'anon should not start matches';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Act as the admin user.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';

create temp table ctx (k text primary key, v uuid);

-- Group creation returns the row (insert ... returning must pass the select policy).
with g as (
  insert into public.groups (name, players_per_team, number_of_periods, period_minutes)
  values ('Pelada do Sábado', 3, 2, 10) returning id
)
insert into ctx select 'group', id from g;

do $$ begin
  assert public.is_group_admin((select v from ctx where k = 'group')), 'creator is admin';
end $$;

-- Eight players: two teams of three plus two in the line. P1 is a goalkeeper.
insert into public.players (group_id, name, positions, stars)
select (select v from ctx where k = 'group'), 'P1', array['Goleiro'], 4;
insert into public.players (group_id, name, stars)
select (select v from ctx where k = 'group'), 'P' || i, i % 6
from generate_series(2, 8) as i;

do $$ begin
  assert (select stars from public.players where name = 'P1') = 4, 'stars stored';
  assert (select stars from public.players where name = 'P3') = 3, 'stars stored';
  begin
    insert into public.players (group_id, name, stars) values ((select v from ctx where k = 'group'), 'Too many', 5.5);
    assert false, 'more than 5 stars should fail';
  exception when check_violation then null;
  end;
  begin
    insert into public.players (group_id, name, stars) values ((select v from ctx where k = 'group'), 'Not a half', 3.3);
    assert false, 'stars must be whole or half';
  exception when check_violation then null;
  end;
end $$;

-- Half stars are kept as typed; P8 is rated 3.5 for the rest of the scenario.
update public.players set stars = 3.5 where name = 'P8';
do $$ begin
  assert (select stars from public.players where name = 'P8') = 3.5, 'half star stored';
  assert (select column_default from information_schema.columns
          where table_schema = 'public' and table_name = 'players' and column_name = 'stars') like '3%', 'default 3 stars';
end $$;

insert into ctx select 'p' || substr(name, 2), id from public.players;

-- Open the day and fill the line in arrival order P1..P8.
insert into ctx select 'day', (public.get_or_open_match_day((select v from ctx where k = 'group'), date '2026-12-09')).id;
do $$ begin
  assert (public.get_or_open_match_day((select v from ctx where k = 'group'), date '2026-12-09')).id
       = (select v from ctx where k = 'day'), 'second call returns the same open day';
end $$;
select public.add_to_queue((select v from ctx where k = 'day'), v) from ctx where k ~ '^p[0-9]$' order by k;

do $$ begin
  assert (select array_agg(p.name order by q.position) from public.queue_entries q join public.players p on p.id = q.player_id)
       = array['P1','P2','P3','P4','P5','P6','P7','P8'], 'queue in arrival order';
end $$;

-- Draft: A = P1 P2 P3, B = P4 P5 P6.
insert into ctx select 'match', public.save_draft_match(
  (select v from ctx where k = 'day'),
  array[(select v from ctx where k = 'p1'), (select v from ctx where k = 'p2'), (select v from ctx where k = 'p3')],
  array[(select v from ctx where k = 'p4'), (select v from ctx where k = 'p5'), (select v from ctx where k = 'p6')],
  'white', 'black', 'arrival');

do $$ begin
  assert (select period_minutes from public.matches) = 10, 'rules copied from group';
end $$;

-- Redrawing replaces the draft instead of stacking drafts.
update ctx set v = public.save_draft_match(
  (select v from ctx where k = 'day'),
  array[(select v from ctx where k = 'p1'), (select v from ctx where k = 'p2'), (select v from ctx where k = 'p3')],
  array[(select v from ctx where k = 'p4'), (select v from ctx where k = 'p5'), (select v from ctx where k = 'p6')],
  'white', 'black', 'arrival') where k = 'match';
do $$ begin
  assert (select count(*) from public.matches) = 1, 'only one draft per day';
end $$;

-- The length is chosen when the match starts and becomes the group's default.
do $$ begin
  begin
    perform public.start_match((select v from ctx where k = 'match'), 0);
    assert false, 'a 0-minute match should fail';
  exception when raise_exception then null;
  end;
end $$;
select public.start_match((select v from ctx where k = 'match'), 12);
do $$ begin
  assert (select period_minutes from public.matches where id = (select v from ctx where k = 'match')) = 12,
    'match length chosen at start';
  assert (select period_minutes from public.groups where id = (select v from ctx where k = 'group')) = 12,
    'chosen length saved as the group default';
  assert (select status from public.matches where id = (select v from ctx where k = 'match')) = 'in_progress',
    'match started';
end $$;

-- Goal P2 (assist P3), own goal by P4 (counts for A), yellow for P5.
select public.record_event((select v from ctx where k = 'match'), 'goal', (select v from ctx where k = 'p2'), (select v from ctx where k = 'p3'));
select public.record_event((select v from ctx where k = 'match'), 'own_goal', (select v from ctx where k = 'p4'));
select public.record_event((select v from ctx where k = 'match'), 'yellow_card', (select v from ctx where k = 'p5'));

do $$ begin
  assert (select team_a_score from public.matches) = 2 and (select team_b_score from public.matches) = 0, 'score 2x0';
end $$;

-- An assist from the other team is refused.
do $$ begin
  begin
    perform public.record_event((select v from ctx where k = 'match'), 'goal', (select v from ctx where k = 'p5'), (select v from ctx where k = 'p1'));
    assert false, 'cross-team assist should fail';
  exception when raise_exception then null;
  end;
end $$;

-- P7 (from the line) replaces P6 on team B and scores; the substitute gets a lineup row.
select public.substitute_player((select v from ctx where k = 'match'), (select v from ctx where k = 'p6'), (select v from ctx where k = 'p7'));
select public.record_event((select v from ctx where k = 'match'), 'goal', (select v from ctx where k = 'p7'));
do $$ begin
  assert (select team from public.match_players where player_id = (select v from ctx where k = 'p7')) = 'B', 'sub joins team B';
  assert (select status from public.match_players where player_id = (select v from ctx where k = 'p6')) = 'subbed_out', 'P6 out';
  assert (select position from public.queue_entries where player_id = (select v from ctx where k = 'p6')) = 7, 'P6 takes P7 place in line';
  assert (select team_b_score from public.matches) = 1, 'sub goal counted';
end $$;

-- Undo removes the last goal; red card takes P5 off; undoing it brings P5 back.
select public.undo_last_event((select v from ctx where k = 'match'));
do $$ begin
  assert (select team_b_score from public.matches) = 0, 'undo goal';
end $$;
select public.record_event((select v from ctx where k = 'match'), 'goal', (select v from ctx where k = 'p7'));
select public.record_event((select v from ctx where k = 'match'), 'red_card', (select v from ctx where k = 'p5'));
do $$ begin
  assert (select status from public.match_players where player_id = (select v from ctx where k = 'p5')) = 'sent_off', 'red card';
  assert (select position from public.queue_entries where player_id = (select v from ctx where k = 'p5'))
       = (select max(position) from public.queue_entries), 'sent-off player goes to the end of the line';
end $$;
-- A sent-off player cannot come back as a substitute.
do $$ begin
  begin
    perform public.substitute_player((select v from ctx where k = 'match'), (select v from ctx where k = 'p7'), (select v from ctx where k = 'p5'));
    assert false, 'sent-off player re-entering should fail';
  exception when raise_exception then null;
  end;
end $$;
select public.undo_last_event((select v from ctx where k = 'match'));
do $$ begin
  assert (select status from public.match_players where player_id = (select v from ctx where k = 'p5')) = 'playing', 'undo red card';
end $$;

-- Undoing a substitution: P8 replaces P4, then the undo puts P4 back, drops P8's
-- lineup row and restores the line order.
create temp table line_before as select player_id, position from public.queue_entries;
select public.substitute_player((select v from ctx where k = 'match'), (select v from ctx where k = 'p4'), (select v from ctx where k = 'p8'));
do $$ begin
  assert (select status from public.match_players where player_id = (select v from ctx where k = 'p8')) = 'playing', 'P8 in';
end $$;
select public.undo_last_event((select v from ctx where k = 'match'));
do $$ begin
  assert (select status from public.match_players where player_id = (select v from ctx where k = 'p4')) = 'playing', 'P4 back';
  assert not exists (select 1 from public.match_players where player_id = (select v from ctx where k = 'p8')), 'P8 lineup row removed';
  assert not exists (
    select 1 from public.queue_entries q join line_before b using (player_id) where q.position <> b.position
  ), 'line order restored';
end $$;
-- Undoing the substitution of a player who had been subbed out earlier: P6 comes back
-- for P7 and the undo leaves P6 subbed out again.
select public.substitute_player((select v from ctx where k = 'match'), (select v from ctx where k = 'p7'), (select v from ctx where k = 'p6'));
select public.undo_last_event((select v from ctx where k = 'match'));
do $$ begin
  assert (select status from public.match_players where player_id = (select v from ctx where k = 'p6')) = 'subbed_out', 'P6 subbed out again';
  assert (select status from public.match_players where player_id = (select v from ctx where k = 'p7')) = 'playing', 'P7 back on';
end $$;

-- Clock: pause, resume, second period.
select public.set_match_clock((select v from ctx where k = 'match'), 'pause');
do $$ begin
  assert (select status from public.matches) = 'paused' and (select running_since from public.matches) is null, 'paused';
end $$;
select public.set_match_clock((select v from ctx where k = 'match'), 'next_period');
select public.set_match_clock((select v from ctx where k = 'match'), 'resume');
do $$ begin
  assert (select current_period from public.matches) = 2, 'second period';
  assert (select started_at from public.matches) is not null, 'started_at kept';
end $$;

-- Finish: 2x1 for A. Everyone who played gets a result, the substitute included.
select public.finish_match((select v from ctx where k = 'match'));
do $$ begin
  assert (select status from public.matches) = 'finished', 'finished';
  assert (select count(*) from public.match_players where result = 'win') = 3, 'A wins';
  assert (select count(*) from public.match_players where result = 'loss') = 4, 'B loses, P6 and P7 included';
  assert (select result from public.match_players where player_id = (select v from ctx where k = 'p7')) = 'loss', 'sub has result';
end $$;

-- Stats view sees the substitute's goal and the assist.
do $$ begin
  assert (select goals from public.player_match_stats where player_id = (select v from ctx where k = 'p7')) = 1, 'sub goal in stats';
  assert (select assists from public.player_match_stats where player_id = (select v from ctx where k = 'p3')) = 1, 'assist in stats';
  assert (select own_goals from public.player_match_stats where player_id = (select v from ctx where k = 'p4')) = 1, 'own goal in stats';
end $$;

-- History edit: P2's goal becomes an own goal -> 1x2, results flip.
update public.match_events set type = 'own_goal'
where type = 'goal' and player_id = (select v from ctx where k = 'p2');
do $$ begin
  assert (select team_a_score from public.matches) = 1 and (select team_b_score from public.matches) = 2, 'score recomputed';
  assert (select assists from public.player_match_stats where player_id = (select v from ctx where k = 'p3')) = 0, 'assist dropped with own goal';
  assert (select result from public.match_players where player_id = (select v from ctx where k = 'p7')) = 'win', 'results recomputed';
end $$;

-- Deleting an event in the history also fixes the score.
delete from public.match_events where type = 'own_goal' and player_id = (select v from ctx where k = 'p2');
do $$ begin
  assert (select team_a_score from public.matches) = 1 and (select team_b_score from public.matches) = 1, 'score after delete';
  assert (select count(*) from public.match_players where result = 'draw') = 7, 'draw after delete';
end $$;

-- A player with history cannot be deleted (keeps statistics intact).
do $$ begin
  begin
    delete from public.players where id = (select v from ctx where k = 'p2');
    assert false, 'delete should fail';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Reorder the line: P8 first.
select public.reorder_queue((select v from ctx where k = 'day'), array[(select v from ctx where k = 'p8')]);
do $$ begin
  assert (select position from public.queue_entries where player_id = (select v from ctx where k = 'p8')) = 1, 'P8 first';
  assert (select position from public.queue_entries where player_id = (select v from ctx where k = 'p1')) = 2, 'P1 second';
end $$;

-- Storage: admin may upload into the group folder.
insert into storage.objects (bucket_id, name)
values ('player-photos', (select v from ctx where k = 'group')::text || '/x.jpg');

-- Close the day.
select public.close_match_day((select v from ctx where k = 'day'));
do $$ begin
  assert (select status from public.match_days) = 'closed', 'day closed';
end $$;

-- ---------------------------------------------------------------------------
-- Outsider: sees nothing and can change nothing.
-- ---------------------------------------------------------------------------
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';

do $$ begin
  assert (select count(*) from public.groups) = 0, 'outsider sees no groups';
  assert (select count(*) from public.players) = 0, 'outsider sees no players';
  assert (select count(*) from public.player_match_stats) = 0, 'outsider sees no stats';
  assert (select count(*) from public.profiles) = 1, 'outsider sees only own profile';
end $$;

do $$ begin
  begin
    insert into public.players (group_id, name) values ((select v from ctx where k = 'group'), 'Intruso');
    assert false, 'outsider insert should fail';
  exception when insufficient_privilege then null;
  end;
end $$;

do $$ begin
  begin
    insert into storage.objects (bucket_id, name)
    values ('player-photos', (select v from ctx where k = 'group')::text || '/y.jpg');
    assert false, 'outsider upload should fail';
  exception when insufficient_privilege then null;
  end;
end $$;

do $$ begin
  update public.groups set name = 'hacked';
  delete from public.match_events;
  delete from public.matches;
end $$;

reset role;
do $$ begin
  assert (select name from public.groups) = 'Pelada do Sábado', 'group untouched by outsider';
  assert (select count(*) from public.match_events) > 0, 'events untouched by outsider';
  assert (select count(*) from public.matches) > 0, 'matches untouched by outsider';
end $$;

-- Cleaning up tests.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';

-- A player who was only in a cancelled match (an undone draw) can be deleted, and
-- that match goes with them.
insert into public.players (group_id, name) values ((select v from ctx where k = 'group'), 'Teste');
insert into ctx select 'teste', id from public.players where name = 'Teste';
insert into public.matches (group_id, match_day_id, status)
values ((select v from ctx where k = 'group'), (select v from ctx where k = 'day'), 'cancelled');
insert into ctx select 'cancelled', id from public.matches where status = 'cancelled';
insert into public.match_players (match_id, player_id, team) values
  ((select v from ctx where k = 'cancelled'), (select v from ctx where k = 'teste'), 'A'),
  ((select v from ctx where k = 'cancelled'), (select v from ctx where k = 'p8'), 'B');
delete from public.players where id = (select v from ctx where k = 'teste');
do $$ begin
  assert not exists (select 1 from public.players where name = 'Teste'), 'player of a cancelled match deleted';
  assert not exists (select 1 from public.matches where id = (select v from ctx where k = 'cancelled')), 'cancelled match deleted';
  assert exists (select 1 from public.players where id = (select v from ctx where k = 'p8')), 'other player of it kept';
  assert (select count(*) from public.matches where status = 'finished') = 1, 'finished match kept';
end $$;

-- Deleting a finished match takes its lineup, events and stats with it; its players
-- can then be deleted.
delete from public.matches where id = (select v from ctx where k = 'match');
do $$ begin
  assert (select count(*) from public.matches) = 0, 'match deleted';
  assert (select count(*) from public.match_players) = 0, 'lineup deleted with the match';
  assert (select count(*) from public.match_events) = 0, 'events deleted with the match';
  assert (select count(*) from public.player_match_stats) = 0, 'stats gone with the match';
end $$;
delete from public.players where id = (select v from ctx where k = 'p2');
do $$ begin
  assert not exists (select 1 from public.players where id = (select v from ctx where k = 'p2')), 'player deleted after its matches';
end $$;
reset role;

-- The admin can delete the whole group: everything cascades, history included.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
delete from public.groups where id = (select v from ctx where k = 'group');
reset role;
do $$ begin
  assert (select count(*) from public.groups) = 0, 'group deleted';
  assert (select count(*) from public.players) = 0, 'players deleted with group';
  assert (select count(*) from public.match_days) = 0, 'days deleted with group';
end $$;

\o
\echo 'ALL SCENARIO CHECKS PASSED'
