-- Pelada Pro: confere se o script do banco foi instalado por completo.
-- Rode no SQL Editor do Supabase. Responde 'OK: o banco está completo' ou 'INCOMPLETO'.

select
  case
    when (select count(*) from information_schema.tables
          where table_schema = 'public'
            and table_name in ('profiles', 'groups', 'group_members', 'players', 'match_days',
                               'queue_entries', 'matches', 'match_players', 'match_events',
                               'player_match_stats')) = 10
     and exists (select 1 from pg_proc where proname = 'undo_last_event' and pronamespace = 'public'::regnamespace)
     and exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'Admins delete player photos')
    then 'OK: o banco está completo'
    else 'INCOMPLETO'
  end as resultado,
  (select string_agg(table_name, ', ' order by table_name)
     from information_schema.tables where table_schema = 'public') as tabelas,
  (select string_agg(column_name, ', ' order by ordinal_position)
     from information_schema.columns where table_schema = 'public' and table_name = 'profiles') as colunas_profiles;
