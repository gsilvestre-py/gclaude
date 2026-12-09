-- Pelada Pro: player level becomes a 0-5 star rating set by the group admins.
--
-- The attribute sheet (pace, shooting, ... and the goalkeeper attributes) and the
-- rating computed from it are removed. Existing players keep their level: the old
-- 1-10 rating is converted to the nearest whole star (5.7 -> 3 stars).

alter table public.players
  add column stars smallint not null default 3 check (stars between 0 and 5);

update public.players set stars = least(5, greatest(0, round(rating / 2)))::smallint;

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
