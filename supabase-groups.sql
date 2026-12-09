-- supabase-groups.sql
-- الجروبات: جروب بالدعوة، ٢٠ عضو كتير، صاحبه بيشيل ويعمل بلوك، وأي عضو يقدر يبلّغ،
-- والستريك جوه الجروب.
--
-- Run it once in Dashboard → SQL Editor → Run. Safe to run again.
-- Nothing on the site uses it until the page is updated after this runs.
--
-- The rule for the group streak, and it is written on the page too:
--   الستريك بيزيد في اليوم اللي ذاكر فيه اتنين على الأقل من أعضاء الجروب.
-- A day counts when at least two different members marked that day as studied
-- (study_days, the same table the personal streak and the bet use).
-- Cairo days are used through current_date, exactly like mark_studied, so the
-- two never disagree.

-- ---------- tables ----------
create table if not exists public.study_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  code       text not null unique,
  owner      uuid not null references auth.users (id) on delete cascade,
  cap        int  not null default 20,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id  uuid not null references public.study_groups (id) on delete cascade,
  uid       uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, uid)
);

create table if not exists public.group_messages (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.study_groups (id) on delete cascade,
  uid        uuid not null references auth.users (id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.group_blocks (
  group_id uuid not null references public.study_groups (id) on delete cascade,
  uid      uuid not null references auth.users (id) on delete cascade,
  primary key (group_id, uid)
);

create table if not exists public.group_reports (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.study_groups (id) on delete cascade,
  reporter   uuid not null references auth.users (id) on delete cascade,
  reported   uuid references auth.users (id) on delete set null,
  message_id uuid,
  reason     text,
  created_at timestamptz not null default now()
);

create index if not exists group_members_uid_idx on public.group_members (uid);
create index if not exists group_messages_gid_idx on public.group_messages (group_id, created_at desc);

-- ---------- row level security ----------
alter table public.study_groups   enable row level security;
alter table public.group_members  enable row level security;
alter table public.group_messages enable row level security;
alter table public.group_blocks   enable row level security;
alter table public.group_reports  enable row level security;

-- ---------- helpers ----------
create or replace function public.group_is_member(p_group uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members m where m.group_id = p_group and m.uid = auth.uid());
$$;

create or replace function public.group_streak(p_group uuid)
returns int
language plpgsql stable security definer set search_path = public as $$
declare
  d date := current_date;
  n int := 0;
  studiers int;
begin
  loop
    select count(distinct s.uid) into studiers
    from study_days s
    join group_members m on m.uid = s.uid
    where m.group_id = p_group and s.day = d;

    -- today not counted yet does not break the streak; it just has not extended it
    if studiers < 2 then
      if d = current_date then
        d := d - 1;
        continue;
      end if;
      exit;
    end if;

    n := n + 1;
    d := d - 1;
  end loop;
  return n;
end $$;

-- Members may read their own group's rows. There are no insert/update/delete
-- policies at all: every write goes through the functions below. The policies
-- ask a security definer function, never the tables themselves, so a policy can
-- never call itself (that recursion is a real Postgres error).
drop policy if exists sg_member_sel on public.study_groups;
create policy sg_member_sel on public.study_groups for select using (public.group_is_member(id));

drop policy if exists gmsg_member_sel on public.group_messages;
create policy gmsg_member_sel on public.group_messages for select using (public.group_is_member(group_id));

revoke all on public.group_members, public.group_blocks, public.group_reports from anon, public;
grant select on public.study_groups, public.group_messages to authenticated;

create or replace function public.group_code_new()
returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
  i int;
  tries int := 0;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from study_groups g where g.code = c);
    tries := tries + 1;
    if tries > 20 then raise exception 'code_failed'; end if;
  end loop;
  return c;
end $$;

-- ---------- create / join / leave ----------
create or replace function public.create_group(p_name text)
returns table (id uuid, code text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  nm text := btrim(coalesce(p_name, ''));
  gid uuid;
  cd text;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if length(nm) < 2 then raise exception 'name_short'; end if;
  if length(nm) > 30 then raise exception 'name_long'; end if;
  if (select count(*) from study_groups g where g.owner = me) >= 5 then
    raise exception 'too_many_groups';
  end if;

  cd := group_code_new();
  insert into study_groups (name, code, owner) values (nm, cd, me) returning study_groups.id into gid;
  insert into group_members (group_id, uid) values (gid, me);

  return query select gid, cd;
end $$;

create or replace function public.join_group(p_code text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  g record;
  cnt int;
begin
  if me is null then raise exception 'not_signed_in'; end if;

  select * into g from study_groups where code = upper(btrim(coalesce(p_code, '')));
  if g.id is null then return 'no_group'; end if;
  if exists (select 1 from group_blocks b where b.group_id = g.id and b.uid = me) then return 'blocked'; end if;
  if exists (select 1 from group_members m where m.group_id = g.id and m.uid = me) then return 'already'; end if;

  select count(*) into cnt from group_members m where m.group_id = g.id;
  if cnt >= g.cap then return 'full'; end if;

  insert into group_members (group_id, uid) values (g.id, me);
  return 'joined';
end $$;

create or replace function public.group_leave(p_group uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select g.owner into owner from study_groups g where g.id = p_group;
  if owner is null then return 'no_group'; end if;
  if owner = me then return 'owner_leaves'; end if;
  delete from group_members m where m.group_id = p_group and m.uid = me;
  return 'left';
end $$;

-- ---------- reading ----------
create or replace function public.my_groups()
returns table (id uuid, name text, code text, is_owner boolean, members int, cap int,
               streak int, i_today boolean, others_today int)
language sql stable security definer set search_path = public as $$
  select g.id,
         g.name,
         g.code,
         g.owner = auth.uid() as is_owner,
         (select count(*)::int from group_members m where m.group_id = g.id) as members,
         g.cap,
         group_streak(g.id) as streak,
         exists (select 1 from study_days s where s.uid = auth.uid() and s.day = current_date) as i_today,
         (select count(distinct s.uid)::int
            from study_days s join group_members m2 on m2.uid = s.uid
           where m2.group_id = g.id and s.day = current_date) as others_today
  from study_groups g
  join group_members m on m.group_id = g.id and m.uid = auth.uid()
  order by g.created_at desc;
$$;

create or replace function public.group_people(p_group uuid)
returns table (uid uuid, name text, is_owner boolean, studied_today boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not group_is_member(p_group) then raise exception 'not_member'; end if;
  return query
    select m.uid,
           coalesce((select b.name from board b where b.id = m.uid), 'عضو'),
           (g.owner = m.uid) as is_owner,
           exists (select 1 from study_days s where s.uid = m.uid and s.day = current_date) as studied_today
    from group_members m
    join study_groups g on g.id = m.group_id
    where m.group_id = p_group
    order by (g.owner = m.uid) desc, 2 asc;
end $$;

create or replace function public.group_chat(p_group uuid, p_limit int default 60)
returns table (id uuid, uid uuid, name text, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not group_is_member(p_group) then raise exception 'not_member'; end if;
  return query
    select m.id, m.uid,
           coalesce((select b.name from board b where b.id = m.uid), 'عضو'),
           m.body, m.created_at
    from group_messages m
    where m.group_id = p_group
    order by m.created_at desc
    limit least(greatest(coalesce(p_limit, 60), 1), 200);
end $$;

-- ---------- writing ----------
create or replace function public.group_send(p_group uuid, p_body text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  b text := btrim(coalesce(p_body, ''));
  new_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not group_is_member(p_group) then raise exception 'not_member'; end if;
  if length(b) < 1 then raise exception 'empty'; end if;
  if length(b) > 500 then raise exception 'too_long'; end if;
  insert into group_messages (group_id, uid, body) values (p_group, me, b) returning group_messages.id into new_id;
  return new_id;
end $$;

create or replace function public.group_remove(p_group uuid, p_uid uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select g.owner into owner from study_groups g where g.id = p_group;
  if owner is null then return 'no_group'; end if;
  if owner <> me then return 'not_owner'; end if;
  if p_uid = owner then return 'is_owner'; end if;
  delete from group_members m where m.group_id = p_group and m.uid = p_uid;
  return 'removed';
end $$;

create or replace function public.group_block(p_group uuid, p_uid uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select g.owner into owner from study_groups g where g.id = p_group;
  if owner is null then return 'no_group'; end if;
  if owner <> me then return 'not_owner'; end if;
  if p_uid = owner then return 'is_owner'; end if;
  insert into group_blocks (group_id, uid) values (p_group, p_uid) on conflict do nothing;
  delete from group_members m where m.group_id = p_group and m.uid = p_uid;
  return 'blocked';
end $$;

create or replace function public.group_report(p_group uuid, p_message uuid, p_reason text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  who uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not group_is_member(p_group) then raise exception 'not_member'; end if;
  select m.uid into who from group_messages m where m.id = p_message and m.group_id = p_group;
  insert into group_reports (group_id, reporter, reported, message_id, reason)
  values (p_group, me, who, p_message, left(coalesce(p_reason, ''), 300));
  return 'reported';
end $$;

-- ---------- grants ----------
revoke all on function public.create_group(text) from anon, public;
revoke all on function public.join_group(text) from anon, public;
revoke all on function public.group_leave(uuid) from anon, public;
revoke all on function public.my_groups() from anon, public;
revoke all on function public.group_people(uuid) from anon, public;
revoke all on function public.group_chat(uuid, int) from anon, public;
revoke all on function public.group_send(uuid, text) from anon, public;
revoke all on function public.group_remove(uuid, uuid) from anon, public;
revoke all on function public.group_block(uuid, uuid) from anon, public;
revoke all on function public.group_report(uuid, uuid, text) from anon, public;
revoke all on function public.group_streak(uuid) from anon, public;

grant execute on function public.create_group(text) to authenticated;
grant execute on function public.join_group(text) to authenticated;
grant execute on function public.group_leave(uuid) to authenticated;
grant execute on function public.my_groups() to authenticated;
grant execute on function public.group_people(uuid) to authenticated;
grant execute on function public.group_chat(uuid, int) to authenticated;
grant execute on function public.group_send(uuid, text) to authenticated;
grant execute on function public.group_remove(uuid, uuid) to authenticated;
grant execute on function public.group_block(uuid, uuid) to authenticated;
grant execute on function public.group_report(uuid, uuid, text) to authenticated;
grant execute on function public.group_streak(uuid) to authenticated;

-- ---------- check ----------
-- 1) the five tables, each with rls = true
select c.relname as table_name, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('study_groups','group_members','group_messages','group_blocks','group_reports')
order by 1;

-- 2) the functions
select p.proname, pg_get_function_identity_arguments(p.oid) as args
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('create_group','join_group','group_leave','my_groups','group_people',
                    'group_chat','group_send','group_remove','group_block','group_report','group_streak')
order by 1;

-- 3) all zero until the site starts using them
select (select count(*) from public.study_groups)   as groups,
       (select count(*) from public.group_members)  as members,
       (select count(*) from public.group_messages) as messages;
