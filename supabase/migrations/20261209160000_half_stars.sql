-- Pelada Pro: player level in half-star steps (0, 0.5, 1, ... 5).
--
-- Normally runs after 20261209150000_star_rating.sql: whole stars keep their value.
-- If that script was skipped, this one does its job as well: the old 1-10 rating
-- becomes the nearest half star (7.0 -> 3.5, 5.7 -> 3) and the attribute columns
-- are removed. Running it again changes nothing.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'players' and column_name = 'stars'
  ) then
    alter table public.players add column stars numeric(2, 1);
    update public.players set stars = least(5, greatest(0, round(rating) / 2.0));
    alter table public.players
      drop column rating,
      drop column pace,
      drop column shooting,
      drop column passing,
      drop column dribbling,
      drop column defending,
      drop column physical,
      drop column reach,
      drop column distribution,
      drop column positioning,
      drop column reflexes,
      drop column elasticity;
  end if;
end $$;

alter table public.players drop constraint if exists players_stars_check;

alter table public.players
  alter column stars type numeric(2, 1) using stars::numeric,
  alter column stars set default 3,
  alter column stars set not null;

alter table public.players
  add constraint players_stars_check check (stars between 0 and 5 and stars * 2 = trunc(stars * 2));
