-- Upgrade check for 20261209150000_star_rating.sql on a database that already has
-- players with attributes. run_local.sh applies the initial migration, then the
-- fixture part below, then the remaining migrations, then the check part.
\set ON_ERROR_STOP 1

\if :{?check}
do $$ begin
  assert (select stars from public.players where name = 'Goleiro 8,3') = 4, 'goalkeeper 8.3 -> 4 stars';
  assert (select stars from public.players where name = 'Linha 5,7') = 3, 'outfield 5.7 -> 3 stars';
  assert (select stars from public.players where name = 'Linha 1,0') = 1, 'outfield 1.0 -> 1 star (0.5 rounds up)';
  assert (select stars from public.players where name = 'Linha 10') = 5, 'outfield 10 -> 5 stars';
  assert not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'players'
      and column_name in ('rating', 'pace', 'reach', 'physical')
  ), 'attribute columns dropped';
end $$;
\echo UPGRADE CHECK PASSED
\else
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c3', 'upgrade@example.com');
insert into public.groups (id, name, created_by)
values ('00000000-0000-0000-0000-00000000aaaa', 'Upgrade', '00000000-0000-0000-0000-0000000000c3');
insert into public.players (group_id, name, positions, reach, distribution, positioning, reflexes, elasticity, physical)
values ('00000000-0000-0000-0000-00000000aaaa', 'Goleiro 8,3', array['Goleiro'], 9, 8, 8, 9, 9, 7);
insert into public.players (group_id, name, pace, shooting, passing, dribbling, defending, physical) values
  ('00000000-0000-0000-0000-00000000aaaa', 'Linha 5,7', 6, 6, 6, 5, 6, 5),
  ('00000000-0000-0000-0000-00000000aaaa', 'Linha 1,0', 1, 1, 1, 1, 1, 1),
  ('00000000-0000-0000-0000-00000000aaaa', 'Linha 10', 10, 10, 10, 10, 10, 10);
\endif
