-- ============================================================
-- Learn with Noor — stage 1: friends + streak
-- Paste this whole file once in Supabase → SQL Editor → Run.
-- It creates 5 tables, their row-level security, and 9 functions.
-- The last block prints check rows so you can see it worked.
-- ============================================================

-- ---------- tables ----------
create table if not exists public.friend_codes (
  uid        uuid primary key references auth.users(id) on delete cascade,
  code       text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.friend_requests (
  id         uuid primary key default gen_random_uuid(),
  from_uid   uuid not null references auth.users(id) on delete cascade,
  to_uid     uuid not null references auth.users(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  unique (from_uid, to_uid)
);

create table if not exists public.friendships (
  a_uid      uuid not null references auth.users(id) on delete cascade,
  b_uid      uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a_uid, b_uid),
  check (a_uid < b_uid)
);

create table if not exists public.blocks (
  blocker    uuid not null references auth.users(id) on delete cascade,
  blocked    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

create table if not exists public.study_days (
  uid uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (uid, day)
);

-- ---------- row level security ----------
alter table public.friend_codes    enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships     enable row level security;
alter table public.blocks          enable row level security;
alter table public.study_days      enable row level security;

drop policy if exists fc_own      on public.friend_codes;
drop policy if exists fr_mine     on public.friend_requests;
drop policy if exists fs_mine     on public.friendships;
drop policy if exists bl_mine     on public.blocks;
drop policy if exists sd_mine_sel on public.study_days;
drop policy if exists sd_mine_ins on public.study_days;

-- you can see your own code only; there is no way to list other people's codes
create policy fc_own on public.friend_codes
  for select using (uid = auth.uid());

create policy fr_mine on public.friend_requests
  for select using (from_uid = auth.uid() or to_uid = auth.uid());

create policy fs_mine on public.friendships
  for select using (a_uid = auth.uid() or b_uid = auth.uid());

create policy bl_mine on public.blocks
  for select using (blocker = auth.uid());

create policy sd_mine_sel on public.study_days
  for select using (uid = auth.uid());

create policy sd_mine_ins on public.study_days
  for insert with check (uid = auth.uid());

revoke all on public.friend_codes, public.friend_requests, public.friendships, public.blocks, public.study_days from anon;
grant select on public.friend_codes, public.friend_requests, public.friendships, public.blocks, public.study_days to authenticated;

-- ---------- functions ----------

-- your own short friend code, created the first time it is asked for
create or replace function public.my_friend_code()
returns text
language plpgsql security definer set search_path = public as $$
declare
  c text;
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select code into c from friend_codes where uid = auth.uid();
  if c is not null then return c; end if;
  for attempt in 1..20 loop
    c := '';
    for i in 1..6 loop
      c := c || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from friend_codes where code = c);
    c := null;
  end loop;
  if c is null then raise exception 'could_not_make_code'; end if;
  insert into friend_codes(uid, code) values (auth.uid(), c);
  return c;
end $$;

-- streak for one pair: consecutive days where BOTH studied, ending today or yesterday
create or replace function public.pair_streak(p_a uuid, p_b uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  d date;
  n int := 0;
begin
  if exists (select 1 from study_days where uid = p_a and day = current_date)
     and exists (select 1 from study_days where uid = p_b and day = current_date) then
    d := current_date;
  elsif exists (select 1 from study_days where uid = p_a and day = current_date - 1)
     and exists (select 1 from study_days where uid = p_b and day = current_date - 1) then
    d := current_date - 1;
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

-- send a friend request by the other person's code
create or replace function public.add_friend(p_code text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  target uuid;
  a uuid;
  b uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select uid into target from friend_codes where code = upper(trim(p_code));
  if target is null then return 'no_code'; end if;
  if target = me then return 'self'; end if;
  if exists (select 1 from blocks
             where (blocker = me and blocked = target) or (blocker = target and blocked = me)) then
    return 'blocked';
  end if;
  a := least(me, target);
  b := greatest(me, target);
  if exists (select 1 from friendships where a_uid = a and b_uid = b) then return 'already'; end if;
  insert into friend_requests(from_uid, to_uid, status)
  values (me, target, 'pending')
  on conflict (from_uid, to_uid) do update set status = 'pending', created_at = now();
  return 'sent';
end $$;

-- requests waiting for me
create or replace function public.my_requests()
returns table (request_id uuid, from_id uuid, from_name text, created_at timestamptz)
language sql security definer set search_path = public as $$
  select r.id,
         r.from_uid,
         coalesce((select b.name from board b where b.id = r.from_uid), 'صاحبك'),
         r.created_at
  from friend_requests r
  where r.to_uid = auth.uid()
    and r.status = 'pending'
    and not exists (select 1 from blocks
                    where (blocker = auth.uid() and blocked = r.from_uid)
                       or (blocker = r.from_uid and blocked = auth.uid()))
  order by r.created_at desc;
$$;

-- accept or decline
create or replace function public.respond_request(p_id uuid, p_accept boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare
  r friend_requests;
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into r from friend_requests where id = p_id and to_uid = me and status = 'pending';
  if r.id is null then return 'not_found'; end if;
  if p_accept then
    insert into friendships(a_uid, b_uid)
    values (least(r.from_uid, r.to_uid), greatest(r.from_uid, r.to_uid))
    on conflict do nothing;
    update friend_requests set status = 'accepted' where id = p_id;
    return 'accepted';
  else
    update friend_requests set status = 'declined' where id = p_id;
    return 'declined';
  end if;
end $$;

-- my friends, with the streak we share and who studied today
create or replace function public.my_friends()
returns table (friend_id uuid, name text, streak int, me_today boolean, them_today boolean)
language sql security definer set search_path = public as $$
  select f.other,
         coalesce((select b.name from board b where b.id = f.other), 'صاحبك'),
         public.pair_streak(auth.uid(), f.other),
         exists (select 1 from study_days s where s.uid = auth.uid() and s.day = current_date),
         exists (select 1 from study_days s where s.uid = f.other and s.day = current_date)
  from (
    select case when a_uid = auth.uid() then b_uid else a_uid end as other
    from friendships
    where a_uid = auth.uid() or b_uid = auth.uid()
  ) f
  where not exists (select 1 from blocks
                    where (blocker = auth.uid() and blocked = f.other)
                       or (blocker = f.other and blocked = auth.uid()))
  order by 3 desc, 2 asc;
$$;

-- call this the first time the user answers or reveals a word each day
create or replace function public.mark_studied()
returns int
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into study_days(uid, day) values (auth.uid(), current_date) on conflict do nothing;
  return (select count(*)::int from study_days where uid = auth.uid());
end $$;

-- block someone: removes the friendship and any pending request between you
create or replace function public.block_user(p_uid uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_uid = me then return 'self'; end if;
  insert into blocks(blocker, blocked) values (me, p_uid) on conflict do nothing;
  delete from friendships
   where (a_uid = least(me, p_uid) and b_uid = greatest(me, p_uid));
  delete from friend_requests
   where (from_uid = me and to_uid = p_uid) or (from_uid = p_uid and to_uid = me);
  return 'blocked';
end $$;

create or replace function public.unblock_user(p_uid uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  delete from blocks where blocker = me and blocked = p_uid;
  return 'unblocked';
end $$;

revoke all on function public.my_friend_code() from anon, public;
revoke all on function public.pair_streak(uuid, uuid) from anon, public;
revoke all on function public.add_friend(text) from anon, public;
revoke all on function public.my_requests() from anon, public;
revoke all on function public.respond_request(uuid, boolean) from anon, public;
revoke all on function public.my_friends() from anon, public;
revoke all on function public.mark_studied() from anon, public;
revoke all on function public.block_user(uuid) from anon, public;
revoke all on function public.unblock_user(uuid) from anon, public;

grant execute on function public.my_friend_code() to authenticated;
grant execute on function public.pair_streak(uuid, uuid) to authenticated;
grant execute on function public.add_friend(text) to authenticated;
grant execute on function public.my_requests() to authenticated;
grant execute on function public.respond_request(uuid, boolean) to authenticated;
grant execute on function public.my_friends() to authenticated;
grant execute on function public.mark_studied() to authenticated;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;

-- ============================================================
-- CHECKS — run these and read the output.
-- Expect: 5 rows, then 9 rows, then 5 rows all true.
-- ============================================================

select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('friend_codes','friend_requests','friendships','blocks','study_days')
order by 1;

select proname
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('my_friend_code','pair_streak','add_friend','my_requests',
                  'respond_request','my_friends','mark_studied','block_user','unblock_user')
order by 1;

select relname, relrowsecurity
from pg_class
where relname in ('friend_codes','friend_requests','friendships','blocks','study_days')
  and relnamespace = 'public'::regnamespace
order by 1;
