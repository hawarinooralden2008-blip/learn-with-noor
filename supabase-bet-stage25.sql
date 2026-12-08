-- ============================================================
-- Learn with Noor — stage 2.5: تحدي الستريك (streak bet)
-- Paste this whole file once in Supabase → SQL Editor → Run.
-- It adds 2 tables, their row-level security, and 8 functions.
-- It also updates 2 functions from stage 1 (mark_studied, pair_streak)
-- so that a "day" means Cairo's day, not UTC.
-- The last block prints check rows so you can see it worked.
-- Safe to run more than once.
-- ============================================================

-- ---------- the day boundary ----------
-- A "day" is now Cairo's day, not UTC. Without this, studying between
-- midnight and 2am counted as the day before, which would break a bet.
create or replace function public.today_cairo()
returns date
language sql stable as $$
  select (now() at time zone 'Africa/Cairo')::date;
$$;

-- ---------- tables ----------
create table if not exists public.bets (
  id          uuid primary key default gen_random_uuid(),
  challenger  uuid not null references auth.users(id) on delete cascade,
  opponent    uuid not null references auth.users(id) on delete cascade,
  length_days int  not null check (length_days in (7, 30)),
  status      text not null default 'pending'
              check (status in ('pending','active','finished','declined','canceled')),
  starts_on   date,
  ended_at    timestamptz,
  winner      uuid,
  created_at  timestamptz not null default now(),
  check (challenger <> opponent)
);

-- one open bet per pair, no matter who challenged whom
create unique index if not exists bets_one_open_per_pair
  on public.bets (least(challenger, opponent), greatest(challenger, opponent))
  where status in ('pending','active');

-- a bet ends when BOTH sides agree: this table holds the two yeses
create table if not exists public.bet_end_votes (
  bet_id     uuid not null references public.bets(id) on delete cascade,
  uid        uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (bet_id, uid)
);

-- ---------- row level security ----------
alter table public.bets           enable row level security;
alter table public.bet_end_votes  enable row level security;

drop policy if exists bets_sel on public.bets;
drop policy if exists bev_sel  on public.bet_end_votes;

-- only the two people in the bet can see it; nobody can write directly
create policy bets_sel on public.bets
  for select using (challenger = auth.uid() or opponent = auth.uid());

create policy bev_sel on public.bet_end_votes
  for select using (exists (
    select 1 from public.bets b
    where b.id = bet_end_votes.bet_id
      and (b.challenger = auth.uid() or b.opponent = auth.uid())
  ));

revoke all on public.bets, public.bet_end_votes from anon;
grant select on public.bets, public.bet_end_votes to authenticated;

-- ---------- functions ----------

-- how many days in a row this person studied, counting back from p_until
-- (today still counts if they studied yesterday, same rule as the friend streak)
create or replace function public.bet_run(p_uid uuid, p_from date, p_until date)
returns int
language plpgsql security definer set search_path = public as $$
declare
  d date;
  n int := 0;
begin
  if p_from is null or p_until is null then return 0; end if;
  if exists (select 1 from study_days where uid = p_uid and day = p_until) then
    d := p_until;
  elsif exists (select 1 from study_days where uid = p_uid and day = p_until - 1) then
    d := p_until - 1;
  else
    return 0;
  end if;
  loop
    exit when d < p_from;
    exit when not exists (select 1 from study_days where uid = p_uid and day = d);
    n := n + 1;
    d := d - 1;
  end loop;
  return n;
end $$;

-- challenge a friend: 'sent' | 'not_friends' | 'blocked' | 'busy' | 'self' | 'bad_length'
create or replace function public.challenge_friend(p_uid uuid, p_days int)
returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_uid = me then return 'self'; end if;
  if p_days not in (7, 30) then return 'bad_length'; end if;
  if public.either_blocked(me, p_uid) then return 'blocked'; end if;
  if not public.are_friends(me, p_uid) then return 'not_friends'; end if;
  -- a challenge nobody answered in a week should not block a new one
  update bets
     set status = 'canceled', ended_at = now()
   where status = 'pending'
     and created_at < now() - interval '7 days'
     and least(challenger, opponent) = least(me, p_uid)
     and greatest(challenger, opponent) = greatest(me, p_uid);
  if exists (select 1 from bets
             where status in ('pending','active')
               and least(challenger, opponent) = least(me, p_uid)
               and greatest(challenger, opponent) = greatest(me, p_uid)) then
    return 'busy';
  end if;
  insert into bets(challenger, opponent, length_days) values (me, p_uid, p_days);
  return 'sent';
end $$;

-- the challenger can drop a challenge nobody answered yet
create or replace function public.cancel_bet(p_id uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare b bets; me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into b from bets where id = p_id and status = 'pending';
  if b.id is null then return 'not_found'; end if;
  if b.challenger <> me then return 'only_challenger'; end if;
  update bets set status = 'canceled', ended_at = now() where id = p_id;
  return 'canceled';
end $$;

-- accept or decline: accepting starts the bet today
create or replace function public.respond_bet(p_id uuid, p_accept boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare b bets; me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into b from bets where id = p_id and opponent = me and status = 'pending';
  if b.id is null then return 'not_found'; end if;
  if public.either_blocked(me, b.challenger) or not public.are_friends(me, b.challenger) then
    update bets set status = 'canceled', ended_at = now() where id = p_id;
    return 'blocked';
  end if;
  if p_accept then
    update bets set status = 'active', starts_on = public.today_cairo() where id = p_id;
    return 'accepted';
  end if;
  update bets set status = 'declined', ended_at = now() where id = p_id;
  return 'declined';
end $$;

-- my bets: pending, running, and anything that ended in the last 30 days
create or replace function public.my_bets()
returns table (
  bet_id uuid, opponent_id uuid, name text, length_days int, status text,
  starts_on date, ends_on date, my_run int, their_run int,
  my_today boolean, their_today boolean, days_left int, ahead text,
  my_vote boolean, their_vote boolean, i_challenged boolean, winner_id uuid
)
language sql security definer set search_path = public as $$
  with mine as (
    select t.*,
           case when t.challenger = auth.uid() then t.opponent else t.challenger end as other
    from bets t
    where (t.challenger = auth.uid() or t.opponent = auth.uid())
      and (t.status in ('pending','active') or t.ended_at > now() - interval '30 days')
  ), calc as (
    select m.*,
           case when m.starts_on is not null then m.starts_on + m.length_days - 1 end as last_day,
           case when m.starts_on is not null
                then public.bet_run(m.challenger, m.starts_on,
                                    least(public.today_cairo(), m.starts_on + m.length_days - 1))
                else 0 end as rc,
           case when m.starts_on is not null
                then public.bet_run(m.opponent, m.starts_on,
                                    least(public.today_cairo(), m.starts_on + m.length_days - 1))
                else 0 end as ro
    from mine m
  )
  select c.id,
         c.other,
         coalesce((select bd.name from board bd where bd.id = c.other), 'صاحبك'),
         c.length_days,
         case when c.status = 'active' and public.today_cairo() > c.last_day
              then 'finished' else c.status end,
         c.starts_on,
         c.last_day,
         case when c.challenger = auth.uid() then c.rc else c.ro end,
         case when c.challenger = auth.uid() then c.ro else c.rc end,
         exists (select 1 from study_days s where s.uid = auth.uid() and s.day = public.today_cairo()),
         exists (select 1 from study_days s where s.uid = c.other and s.day = public.today_cairo()),
         case when c.status = 'active' then greatest(0, c.last_day - public.today_cairo()) else 0 end,
         case when c.status <> 'active' then null
              when c.rc > c.ro then case when c.challenger = auth.uid() then 'me' else 'them' end
              when c.ro > c.rc then case when c.challenger = auth.uid() then 'them' else 'me' end
              else 'tie' end,
         exists (select 1 from bet_end_votes v where v.bet_id = c.id and v.uid = auth.uid()),
         exists (select 1 from bet_end_votes v where v.bet_id = c.id and v.uid = c.other),
         c.challenger = auth.uid(),
         case when c.status = 'finished' then c.winner
              when c.status = 'active' and public.today_cairo() > c.last_day
              then case when c.rc > c.ro then c.challenger
                        when c.ro > c.rc then c.opponent else null end
              else null end
  from calc c
  where not public.either_blocked(auth.uid(), c.other)
  order by (c.status = 'active') desc, c.created_at desc;
$$;

-- I want to stop: 'waiting' until the other side also votes, then 'finished'
create or replace function public.vote_end_bet(p_id uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  b bets;
  me uuid := auth.uid();
  votes int;
  rc int;
  ro int;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into b from bets where id = p_id and status = 'active';
  if b.id is null then return 'not_found'; end if;
  if me <> b.challenger and me <> b.opponent then return 'not_found'; end if;
  insert into bet_end_votes(bet_id, uid) values (p_id, me) on conflict do nothing;
  select count(*)::int into votes from bet_end_votes where bet_id = p_id;
  if votes < 2 then return 'waiting'; end if;
  rc := public.bet_run(b.challenger, b.starts_on, public.today_cairo());
  ro := public.bet_run(b.opponent, b.starts_on, public.today_cairo());
  update bets
     set status = 'finished',
         ended_at = now(),
         winner = case when rc > ro then b.challenger
                       when ro > rc then b.opponent else null end
   where id = p_id;
  return 'finished';
end $$;

-- close a bet whose length has run out and store the winner
create or replace function public.settle_bet(p_id uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  b bets;
  me uuid := auth.uid();
  last_day date;
  rc int;
  ro int;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into b from bets where id = p_id;
  if b.id is null then return 'not_found'; end if;
  if me <> b.challenger and me <> b.opponent then return 'not_found'; end if;
  if b.status <> 'active' then return b.status; end if;
  last_day := b.starts_on + b.length_days - 1;
  if public.today_cairo() <= last_day then return 'running'; end if;
  rc := public.bet_run(b.challenger, b.starts_on, last_day);
  ro := public.bet_run(b.opponent, b.starts_on, last_day);
  update bets
     set status = 'finished',
         ended_at = now(),
         winner = case when rc > ro then b.challenger
                       when ro > rc then b.opponent else null end
   where id = p_id;
  return 'finished';
end $$;

-- the study day and the friend streak now use the same Cairo day
create or replace function public.mark_studied()
returns int
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into study_days(uid, day) values (auth.uid(), public.today_cairo()) on conflict do nothing;
  return (select count(*)::int from study_days where uid = auth.uid());
end $$;

create or replace function public.pair_streak(p_a uuid, p_b uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  t date := public.today_cairo();
  d date;
  n int := 0;
begin
  if exists (select 1 from study_days where uid = p_a and day = t)
     and exists (select 1 from study_days where uid = p_b and day = t) then
    d := t;
  elsif exists (select 1 from study_days where uid = p_a and day = t - 1)
     and exists (select 1 from study_days where uid = p_b and day = t - 1) then
    d := t - 1;
  else
    return 0;
  end if;
  loop
    exit when not exists (select 1 from study_days where uid = p_a and day = d)
              or not exists (select 1 from study_days where uid = p_b and day = d);
    n := n + 1;
    d := d - 1;
  end loop;
  return n;
end $$;

revoke all on function public.today_cairo() from anon, public;
revoke all on function public.bet_run(uuid, date, date) from anon, public;
revoke all on function public.challenge_friend(uuid, int) from anon, public;
revoke all on function public.cancel_bet(uuid) from anon, public;
revoke all on function public.respond_bet(uuid, boolean) from anon, public;
revoke all on function public.my_bets() from anon, public;
revoke all on function public.vote_end_bet(uuid) from anon, public;
revoke all on function public.settle_bet(uuid) from anon, public;

grant execute on function public.today_cairo() to authenticated;
grant execute on function public.bet_run(uuid, date, date) to authenticated;
grant execute on function public.challenge_friend(uuid, int) to authenticated;
grant execute on function public.cancel_bet(uuid) to authenticated;
grant execute on function public.respond_bet(uuid, boolean) to authenticated;
grant execute on function public.my_bets() to authenticated;
grant execute on function public.vote_end_bet(uuid) to authenticated;
grant execute on function public.settle_bet(uuid) to authenticated;

-- ============================================================
-- CHECKS — run these and read the output.
-- Expect: 2 rows, then 8 rows, then 2 rows all true, then 0.
-- ============================================================

select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('bets','bet_end_votes')
order by 1;

select proname
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('today_cairo','bet_run','challenge_friend','cancel_bet',
                  'respond_bet','my_bets','vote_end_bet','settle_bet')
order by 1;

select relname, relrowsecurity
from pg_class
where relname in ('bets','bet_end_votes')
  and relnamespace = 'public'::regnamespace
order by 1;

select count(*) as bets_so_far from public.bets;
