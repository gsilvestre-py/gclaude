-- Pelada Pro: player level in half-star steps (0, 0.5, 1, ... 5).
-- Runs after 20261209150000_star_rating.sql; existing whole stars keep their value.

alter table public.players drop constraint if exists players_stars_check;

alter table public.players
  alter column stars type numeric(2, 1) using stars::numeric,
  alter column stars set default 3;

alter table public.players
  add constraint players_stars_check check (stars between 0 and 5 and stars * 2 = trunc(stars * 2));
