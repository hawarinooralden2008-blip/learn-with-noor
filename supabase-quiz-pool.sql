-- supabase-quiz-pool.sql
-- امتحن نفسك: كلماتك تتبع الحساب بدل ما تكون على الموبايل بس.
--
-- Run it once in Dashboard → SQL Editor → Run. It is safe to run again.
-- Nothing on the site uses it until the page is updated after this runs.
--
-- What it adds:
--   study_words       one row per (account, word) the person opened or searched,
--                     plus how many times they missed it in «امتحن نفسك».
--   study_sync()      one call saves the words, merges the misses, and returns
--                     the whole list for that account.
-- The table has row level security on and no policies, so a phone can only
-- reach it through these functions, and only for its own rows.

create table if not exists public.study_words (
  user_id  uuid        not null references auth.users (id) on delete cascade,
  word_id  int         not null,
  missed   int         not null default 0,
  seen_at  timestamptz not null default now(),
  primary key (user_id, word_id)
);

alter table public.study_words enable row level security;

create or replace function public.study_sync(
  p_words  int[]  default '{}',
  p_missed jsonb  default '{}'
)
returns table (word_id int, missed int)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_signed_in';
  end if;

  if p_words is not null and array_length(p_words, 1) is not null then
    insert into public.study_words as sw (user_id, word_id)
    select uid, w
    from (select distinct unnest(p_words[1:800]) as w) s
    where w is not null
    on conflict (user_id, word_id) do nothing;
  end if;

  if p_missed is not null and jsonb_typeof(p_missed) = 'object' then
    insert into public.study_words as sw (user_id, word_id, missed)
    select uid, t.k::int, least(6, greatest(0, t.v::int))
    from jsonb_each_text(p_missed) as t(k, v)
    where t.k ~ '^[0-9]+$'
    on conflict (user_id, word_id) do update
      set missed = greatest(sw.missed, excluded.missed);
  end if;

  return query
    select s.word_id, s.missed
    from public.study_words s
    where s.user_id = uid
    order by s.seen_at;
end;
$$;

revoke all on function public.study_sync(int[], jsonb) from anon, public;
grant execute on function public.study_sync(int[], jsonb) to authenticated;

-- ---------- check ----------
-- 1) The table should be there, with row level security on (rls = true).
select c.relname as table_name, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'study_words';

-- 2) The function should be listed with its arguments.
select p.proname, pg_get_function_identity_arguments(p.oid) as args
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname = 'study_sync';

-- 3) It needs a signed-in person, so it returns nothing here; that is normal.
--    These two should both be 0 until the site starts saving.
select count(*) as rows_saved from public.study_words;
