-- Upgrade check for the star migrations on a database that already has players
-- with attributes. run_local.sh applies the initial migration, then the fixture
-- part below, then the later migrations, then the check part. It does this twice:
-- with every migration (check=whole), and skipping 20261209150000_star_rating.sql,
-- as happens when someone runs only the half-star script (check=half).
\set ON_ERROR_STOP 1

\if :{?check}
select :'check' = 'half' as half \gset
\if :half
do $$ begin
  assert (select stars from public.players where name = 'Goleiro 8,3') = 4, 'goalkeeper 8.3 -> 4 stars';
  assert (select stars from public.players where name = 'Linha 7,0') = 3.5, 'outfield 7.0 -> 3.5 stars';
  assert (select stars from public.players where name = 'Linha 5,7') = 3, 'outfield 5.7 -> 3 stars';
  assert (select stars from public.players where name = 'Linha 1,0') = 0.5, 'outfield 1.0 -> half a star';
  assert (select stars from public.players where name = 'Linha 10') = 5, 'outfield 10 -> 5 stars';
end $$;
\else
do $$ begin
  assert (select stars from public.players where name = 'Goleiro 8,3') = 4, 'goalkeeper 8.3 -> 4 stars';
  assert (select stars from public.players where name = 'Linha 7,0') = 4, 'outfield 7.0 -> 4 stars (3.5 rounds up)';
  assert (select stars from public.players where name = 'Linha 5,7') = 3, 'outfield 5.7 -> 3 stars';
  assert (select stars from public.players where name = 'Linha 1,0') = 1, 'outfield 1.0 -> 1 star (0.5 rounds up)';
  assert (select stars from public.players where name = 'Linha 10') = 5, 'outfield 10 -> 5 stars';
end $$;
\endif
do $$ begin
  assert (select data_type = 'numeric' and is_nullable = 'NO' and column_default like '3%'
          from information_schema.columns
          where table_schema = 'public' and table_name = 'players' and column_name = 'stars'),
    'stars is numeric, not null, default 3';
  assert not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'players'
      and column_name in ('rating', 'pace', 'reach', 'physical')
  ), 'attribute columns dropped';
end $$;
\echo UPGRADE CHECK PASSED (:check)
\else
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c3', 'upgrade@example.com');
insert into public.groups (id, name, created_by)
values ('00000000-0000-0000-0000-00000000aaaa', 'Upgrade', '00000000-0000-0000-0000-0000000000c3');
insert into public.players (group_id, name, positions, reach, distribution, positioning, reflexes, elasticity, physical)
values ('00000000-0000-0000-0000-00000000aaaa', 'Goleiro 8,3', array['Goleiro'], 9, 8, 8, 9, 9, 7);
insert into public.players (group_id, name, pace, shooting, passing, dribbling, defending, physical) values
  ('00000000-0000-0000-0000-00000000aaaa', 'Linha 7,0', 7, 7, 7, 7, 7, 7),
  ('00000000-0000-0000-0000-00000000aaaa', 'Linha 5,7', 6, 6, 6, 5, 6, 5),
  ('00000000-0000-0000-0000-00000000aaaa', 'Linha 1,0', 1, 1, 1, 1, 1, 1),
  ('00000000-0000-0000-0000-00000000aaaa', 'Linha 10', 10, 10, 10, 10, 10, 10);
\endif
