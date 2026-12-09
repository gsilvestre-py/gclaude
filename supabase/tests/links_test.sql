-- "Link da mesa": guests with the day's link run the matches and nothing else.
-- Run on a local PostgreSQL after local_stubs.sql and the migrations.
\set ON_ERROR_STOP 1
\o /dev/null

insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
  ('00000000-0000-0000-0000-00000000aa01', 'dono@example.com', '{"display_name": "Gabriel"}', false),
  ('00000000-0000-0000-0000-00000000cc01', null, '{}', true),
  ('00000000-0000-0000-0000-00000000cc02', null, '{}', true);

create temp table lctx (k text primary key, v text);
grant all on lctx to authenticated, anon;

-- Admin: group, six players, the day open with five arrivals.
set role authenticated;
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000aa01", "is_anonymous": false}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';

with g as (insert into public.groups (name, players_per_team) values ('Pelada da Quinta', 3) returning id)
insert into lctx select 'group', id::text from g;
insert into public.players (group_id, name)
select (select v::uuid from lctx where k = 'group'), 'J' || i from generate_series(1, 6) as i;
insert into lctx select 'day', (public.get_or_open_match_day((select v::uuid from lctx where k = 'group'), current_date)).id::text;
select public.add_to_queue((select v::uuid from lctx where k = 'day'), p.id)
from public.players p where p.name in ('J1', 'J2', 'J3', 'J4', 'J5') order by p.name;

-- Guest before any link: sees nothing, runs nothing, cannot create groups.
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000cc01", "is_anonymous": true}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000cc01';
do $$ begin
  assert (select count(*) from public.players) = 0, 'guest sees no players before joining';
  assert (select count(*) from public.match_days) = 0, 'guest sees no day before joining';
  begin
    perform public.add_to_queue((select v::uuid from lctx where k = 'day'), (select id from public.players limit 1));
    assert false, 'guest without link should not run the day';
  exception when raise_exception then null;
  end;
  begin
    insert into public.groups (name) values ('Grupo anônimo');
    assert false, 'anonymous session should not create groups';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Only admins create links.
do $$ begin
  begin
    perform public.create_match_link((select v::uuid from lctx where k = 'day'));
    assert false, 'guest should not create links';
  exception when raise_exception then null;
  end;
end $$;

set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000aa01", "is_anonymous": false}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
insert into lctx select 'token', (public.create_match_link((select v::uuid from lctx where k = 'day'))).token;
do $$ begin
  assert char_length((select v from lctx where k = 'token')) = 22, 'token has 22 characters';
  assert (select v from lctx where k = 'token') ~ '^[A-Za-z0-9_-]+$', 'token is url-safe';
  assert (public.join_match_day((select v from lctx where k = 'token'), 'Gabriel') ->> 'role') = 'admin', 'admin opening the link stays admin';
end $$;

-- Signed-out visitors may only peek at the link.
reset role;
set role anon;
do $$ begin
  assert (public.peek_match_link((select v from lctx where k = 'token')) ->> 'state') = 'ok', 'peek ok';
  assert (public.peek_match_link((select v from lctx where k = 'token')) ->> 'group_name') = 'Pelada da Quinta', 'peek shows the group';
  assert public.peek_match_link('nao-existe') is null, 'unknown token';
  begin
    perform public.join_match_day((select v from lctx where k = 'token'), 'X');
    assert false, 'anon cannot join without a session';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Guest joins with a name and runs the day.
set role authenticated;
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000cc01", "is_anonymous": true}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000cc01';
do $$ begin
  begin
    perform public.join_match_day((select v from lctx where k = 'token'), '   ');
    assert false, 'a name is required';
  exception when raise_exception then null;
  end;
  begin
    perform public.join_match_day('errado', 'João');
    assert false, 'wrong token refused';
  exception when raise_exception then null;
  end;
  assert (public.join_match_day((select v from lctx where k = 'token'), ' João ') ->> 'role') = 'guest', 'guest joined';
  assert (select display_name from public.match_day_guests) = 'João', 'name trimmed';
  assert (select count(*) from public.groups) = 1, 'guest reads the group';
  assert (select count(*) from public.players) = 6, 'guest reads the players';
  assert (select count(*) from public.queue_entries) = 5, 'guest reads the queue';
  assert (select count(*) from public.match_day_links) = 0, 'guest cannot read the links';
end $$;

-- Arrivals, line, draw with a new team size, colours, kick-off.
select public.add_to_queue((select v::uuid from lctx where k = 'day'), (select id from public.players where name = 'J6'));
select public.remove_from_queue((select v::uuid from lctx where k = 'day'), (select id from public.players where name = 'J5'));
select public.add_to_queue((select v::uuid from lctx where k = 'day'), (select id from public.players where name = 'J5'));
select public.reorder_queue((select v::uuid from lctx where k = 'day'),
  array(select id from public.players where name in ('J2', 'J1') order by name desc));
do $$ begin
  assert (select count(*) from public.queue_entries) = 6, 'six in the line';
  assert (select q.position from public.queue_entries q join public.players p on p.id = q.player_id where p.name = 'J2') = 1, 'J2 first';
end $$;

insert into lctx select 'match', public.save_draft_match(
  (select v::uuid from lctx where k = 'day'),
  array(select id from public.players where name in ('J1', 'J2')),
  array(select id from public.players where name in ('J3', 'J4')),
  'red', 'blue', 'arrival', 2)::text;
do $$ begin
  assert (select players_per_team from public.matches where id = (select v::uuid from lctx where k = 'match')) = 2, 'draft has two per team';
  assert (select players_per_team from public.groups) = 2, 'team size became the group default';
end $$;
select public.set_match_colors((select v::uuid from lctx where k = 'match'), 'white', 'black');
select public.start_match((select v::uuid from lctx where k = 'match'), 7);
select public.record_event((select v::uuid from lctx where k = 'match'), 'goal',
  (select id from public.players where name = 'J1'), (select id from public.players where name = 'J2'));
select public.set_match_clock((select v::uuid from lctx where k = 'match'), 'pause');
select public.set_match_clock((select v::uuid from lctx where k = 'match'), 'resume');
select public.substitute_player((select v::uuid from lctx where k = 'match'),
  (select id from public.players where name = 'J3'), (select id from public.players where name = 'J6'));
select public.undo_last_event((select v::uuid from lctx where k = 'match'));
do $$ begin
  assert (select team_a_color from public.matches where id = (select v::uuid from lctx where k = 'match')) = 'white', 'colours changed';
  assert (select period_minutes from public.matches where id = (select v::uuid from lctx where k = 'match')) = 7, 'started with 7 minutes';
  assert (select team_a_score from public.matches where id = (select v::uuid from lctx where k = 'match')) = 1, 'goal counted';
  assert (select created_by_name from public.match_events where type = 'goal') = 'João', 'goal remembers who recorded it';
  assert not exists (select 1 from public.match_events where type = 'substitution'), 'substitution undone';
end $$;

-- What a guest cannot do: players, settings, history, closing the day, other links.
update public.players set name = 'Hackeado';
update public.groups set name = 'Hackeado';
delete from public.matches;
do $$ begin
  begin
    perform public.close_match_day((select v::uuid from lctx where k = 'day'));
    assert false, 'guest cannot close the day';
  exception when raise_exception then null;
  end;
  begin
    perform public.revoke_match_link((select v::uuid from lctx where k = 'day'));
    assert false, 'guest cannot cancel the link';
  exception when raise_exception then null;
  end;
  begin
    perform public.set_match_guest_blocked((select v::uuid from lctx where k = 'day'), '00000000-0000-0000-0000-00000000cc02', true);
    assert false, 'guest cannot block devices';
  exception when raise_exception then null;
  end;
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.players where name = 'Hackeado'), 'players untouched by guest';
  assert (select name from public.groups) = 'Pelada da Quinta', 'group untouched by guest';
  assert (select count(*) from public.matches) = 1, 'match not deleted by guest';
  assert (select status from public.match_days) = 'open', 'guest cannot close the day';
end $$;

-- The admin's own events carry the admin's name.
set role authenticated;
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000aa01", "is_anonymous": false}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
select public.record_event((select v::uuid from lctx where k = 'match'), 'yellow_card', (select id from public.players where name = 'J3'));
do $$ begin
  assert (select created_by_name from public.match_events where type = 'yellow_card') = 'Gabriel', 'admin event has the admin name';
end $$;

-- The guest finishes the match and sets up the next one.
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000cc01", "is_anonymous": true}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000cc01';
select public.finish_match((select v::uuid from lctx where k = 'match'));
insert into lctx select 'match2', public.save_draft_match(
  (select v::uuid from lctx where k = 'day'),
  array(select id from public.players where name in ('J1', 'J2')),
  array(select id from public.players where name in ('J5', 'J6')),
  'white', 'black', 'rotation', 2)::text;
select public.cancel_match((select v::uuid from lctx where k = 'match2'));
do $$ begin
  assert (select status from public.matches where id = (select v::uuid from lctx where k = 'match')) = 'finished', 'guest finished the match';
  assert (select count(*) from public.match_players where match_id = (select v::uuid from lctx where k = 'match') and result = 'win') = 2, 'results stored';
  assert (select status from public.matches where id = (select v::uuid from lctx where k = 'match2')) = 'cancelled', 'guest undid the teams';
end $$;

-- Admin blocks the device: it loses access and cannot join again.
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000aa01", "is_anonymous": false}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
do $$ begin
  assert (select count(*) from public.match_day_guests) = 1, 'admin sees the device';
end $$;
select public.set_match_guest_blocked((select v::uuid from lctx where k = 'day'), '00000000-0000-0000-0000-00000000cc01', true);
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000cc01", "is_anonymous": true}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000cc01';
do $$ begin
  assert (select count(*) from public.players) = 0, 'blocked device sees nothing';
  begin
    perform public.add_to_queue((select v::uuid from lctx where k = 'day'), (select id from public.players limit 1));
    assert false, 'blocked device cannot run the day';
  exception when raise_exception then null;
  end;
  begin
    perform public.join_match_day((select v from lctx where k = 'token'), 'João');
    assert false, 'blocked device cannot join again';
  exception when raise_exception then null;
  end;
end $$;

-- A second device joins; a new link cuts it off until it opens the new one.
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000cc02", "is_anonymous": true}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000cc02';
select public.join_match_day((select v from lctx where k = 'token'), 'Maria');
do $$ begin
  assert (select count(*) from public.players) = 6, 'second device in';
end $$;
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000aa01", "is_anonymous": false}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
insert into lctx select 'token2', (public.create_match_link((select v::uuid from lctx where k = 'day'))).token;
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000cc02", "is_anonymous": true}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000cc02';
do $$ begin
  assert (select count(*) from public.players) = 0, 'old link no longer works';
  assert (public.peek_match_link((select v from lctx where k = 'token')) ->> 'state') = 'revoked', 'old link revoked';
  begin
    perform public.join_match_day((select v from lctx where k = 'token'), 'Maria');
    assert false, 'cannot join with the old link';
  exception when raise_exception then null;
  end;
  perform public.join_match_day((select v from lctx where k = 'token2'), 'Maria');
  assert (select count(*) from public.players) = 6, 'new link works';
end $$;

-- An expired link stops working.
reset role;
update public.match_day_links set expires_at = now() - interval '1 minute' where token = (select v from lctx where k = 'token2');
set role authenticated;
do $$ begin
  assert (select count(*) from public.players) = 0, 'expired link no longer works';
  assert (public.peek_match_link((select v from lctx where k = 'token2')) ->> 'state') = 'expired', 'peek says expired';
end $$;
reset role;
update public.match_day_links set expires_at = now() + interval '1 hour' where token = (select v from lctx where k = 'token2');

-- Closing the pelada ends every link of the day.
set role authenticated;
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000aa01", "is_anonymous": false}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000aa01';
select public.close_match_day((select v::uuid from lctx where k = 'day'));
set request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000cc02", "is_anonymous": true}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000cc02';
do $$ begin
  assert (select count(*) from public.players) = 0, 'closed day ends the link';
  assert (public.peek_match_link((select v from lctx where k = 'token2')) ->> 'state') = 'closed', 'peek says closed';
  begin
    perform public.join_match_day((select v from lctx where k = 'token2'), 'Maria');
    assert false, 'cannot join a closed day';
  exception when raise_exception then null;
  end;
end $$;
reset role;

\o
\echo 'ALL LINK CHECKS PASSED'
