-- ============================================================
-- Learn with Noor — ranking stage: friends leaderboard (الترتيب)
-- Paste this whole file once in Supabase → SQL Editor → Run.
-- It adds one read-only function. No tables, no data changes.
-- Points are the ones the site already counts: one point per word opened.
-- ============================================================

create or replace function public.friends_board()
returns table (uid uuid, name text, score int, streak int, is_me boolean, pos int)
language sql
security definer
set search_path = public
as $$
  with me as (
    select auth.uid() as u
  ),
  ppl as (
    -- me
    select m.u as uid, true as is_me
    from me m
    where m.u is not null
    union all
    -- my accepted friends
    select case when f.a_uid = me.u then f.b_uid else f.a_uid end as uid, false as is_me
    from friendships f, me
    where me.u is not null
      and (f.a_uid = me.u or f.b_uid = me.u)
  ),
  scores as (
    -- the same numbers the public leaderboard shows, one row per person
    select b.id,
           max(b.name) as name,
           coalesce(sum(b.score), 0)::int as score,
           coalesce(max(b.streak), 0)::int as streak
    from board b
    group by b.id
  ),
  rows as (
    select p.uid,
           coalesce(s.name, '') as name,
           coalesce(s.score, 0) as score,
           coalesce(s.streak, 0) as streak,
           p.is_me
    from ppl p
    left join scores s on s.id = p.uid
    where not exists (
      select 1 from blocks bl, me
      where (bl.blocker = me.u and bl.blocked = p.uid)
         or (bl.blocker = p.uid and bl.blocked = me.u)
    )
  )
  select r.uid, r.name, r.score, r.streak, r.is_me,
         (row_number() over (order by r.score desc, r.name asc, r.uid asc))::int as pos
  from rows r
  order by pos;
$$;

revoke all on function public.friends_board() from anon, public;
grant execute on function public.friends_board() to authenticated;

-- ---------- check ----------
-- These two lines should print the function and its signature.
select p.proname, pg_get_function_identity_arguments(p.oid) as args
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname = 'friends_board';

-- Nothing else to check here: this function needs a signed-in user, so it returns
-- 0 rows inside the SQL editor. It fills in when the site calls it while you are signed in.
select count(*) as friendships_total from public.friendships;
