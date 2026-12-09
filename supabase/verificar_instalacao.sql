-- Dois ou Oito: confere se os scripts do banco (pasta migrations) foram instalados.
-- Rode no SQL Editor do Supabase. A coluna "resultado" diz o que falta, se faltar algo.

with checks as (
  select
    (select count(*) from information_schema.tables
      where table_schema = 'public'
        and table_name in ('profiles', 'groups', 'group_members', 'players', 'match_days',
                           'queue_entries', 'matches', 'match_players', 'match_events',
                           'player_match_stats')) = 10
    and exists (select 1 from pg_proc where proname = 'undo_last_event' and pronamespace = 'public'::regnamespace)
    and exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'Admins delete player photos')
      as initial_ok,
    exists (select 1 from information_schema.columns
            where table_schema = 'public' and table_name = 'players' and column_name = 'stars')
      as stars_ok,
    exists (select 1 from information_schema.columns
            where table_schema = 'public' and table_name = 'players' and column_name = 'stars'
              and data_type = 'numeric')
      as half_stars_ok,
    exists (select 1 from pg_proc
            where proname = 'start_match' and pronamespace = 'public'::regnamespace and pronargs = 2)
      as start_minutes_ok,
    exists (select 1 from pg_trigger where tgname = 'players_delete_cancelled_matches')
      as cleanup_ok,
    exists (select 1 from pg_proc where proname = 'join_match_day' and pronamespace = 'public'::regnamespace)
      as links_ok
)
select
  case
    when not initial_ok then 'INCOMPLETO: falta o script inicial (20261209120000_initial_schema.sql)'
    when not (stars_ok and half_stars_ok) then 'FALTA: rode 20261209160000_half_stars.sql (nível em meia estrela)'
    when not start_minutes_ok then 'FALTA: rode 20261209170000_start_match_minutes.sql (duração ao iniciar a partida)'
    when not cleanup_ok then 'FALTA: rode 20261209180000_delete_players_of_cancelled_matches.sql (excluir jogadores de teste)'
    when not links_ok then 'FALTA: rode 20261209190000_match_links.sql (link da mesa)'
    else 'OK: o banco está completo'
  end as resultado,
  (select string_agg(table_name, ', ' order by table_name)
     from information_schema.tables where table_schema = 'public') as tabelas
from checks;
