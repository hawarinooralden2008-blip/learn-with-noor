-- ============================================================
-- Learn with Noor — stage 2: 1:1 chat + block + report
-- Run AFTER stage 1 (friends) is in.
-- Paste the whole file once in Supabase → SQL Editor → Run.
-- ============================================================

-- are these two people friends right now?
create or replace function public.are_friends(p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where a_uid = least(p_a, p_b) and b_uid = greatest(p_a, p_b)
  );
$$;

-- is either one blocking the other?
create or replace function public.either_blocked(p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from blocks
    where (blocker = p_a and blocked = p_b) or (blocker = p_b and blocked = p_a)
  );
$$;

create table if not exists public.dm_messages (
  id         uuid primary key default gen_random_uuid(),
  sender     uuid not null references auth.users(id) on delete cascade,
  recipient  uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  read_at    timestamptz
);

create index if not exists dm_pair_idx on public.dm_messages (sender, recipient, created_at desc);

create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter    uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('dm','group')),
  message_id  uuid,
  group_id    uuid,
  reason      text,
  created_at  timestamptz not null default now()
);

alter table public.dm_messages enable row level security;
alter table public.reports     enable row level security;

drop policy if exists dm_read   on public.dm_messages;
drop policy if exists dm_send   on public.dm_messages;
drop policy if exists dm_mark   on public.dm_messages;
drop policy if exists rp_insert on public.reports;

-- you can read only messages you sent or received, only while you are friends and neither blocked the other
create policy dm_read on public.dm_messages
  for select using (
    (sender = auth.uid() or recipient = auth.uid())
    and public.are_friends(sender, recipient)
    and not public.either_blocked(sender, recipient)
  );

-- you can only write as yourself, to a friend, with nobody blocking
create policy dm_send on public.dm_messages
  for insert with check (
    sender = auth.uid()
    and recipient <> auth.uid()
    and public.are_friends(auth.uid(), recipient)
    and not public.either_blocked(auth.uid(), recipient)
  );

-- recipient can mark read; sender can mark their own read state, nothing else changes
create policy dm_mark on public.dm_messages
  for update using (
    (sender = auth.uid() or recipient = auth.uid())
    and public.are_friends(sender, recipient)
    and not public.either_blocked(sender, recipient)
  ) with check (
    (sender = auth.uid() or recipient = auth.uid())
  );

-- anyone can file a report as themselves; nobody can read the reports table from the app
create policy rp_insert on public.reports
  for insert with check (reporter = auth.uid());

revoke all on public.dm_messages, public.reports from anon;
grant select, insert, update on public.dm_messages to authenticated;
grant insert on public.reports to authenticated;

-- my threads: the other person, last message, unread count
create or replace function public.my_threads()
returns table (other_id uuid, name text, last_body text, last_at timestamptz, unread int)
language sql security definer set search_path = public as $$
  with pairs as (
    select case when sender = auth.uid() then recipient else sender end as other,
           body, created_at, read_at, sender
    from dm_messages
    where (sender = auth.uid() or recipient = auth.uid())
      and public.are_friends(sender, recipient)
      and not public.either_blocked(sender, recipient)
  ), last as (
    select distinct on (other) other, body, created_at
    from pairs order by other, created_at desc
  ), unread as (
    select other, count(*)::int as n
    from pairs where sender <> auth.uid() and read_at is null
    group by other
  )
  select l.other,
         coalesce((select b.name from board b where b.id = l.other), 'صاحبك'),
         l.body, l.created_at,
         coalesce(u.n, 0)
  from last l left join unread u on u.other = l.other
  order by l.created_at desc;
$$;

-- send a message (server side check, so a stale tab cannot bypass the block)
create or replace function public.send_dm(p_to uuid, p_body text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_to = me then raise exception 'self'; end if;
  if not public.are_friends(me, p_to) then raise exception 'not_friends'; end if;
  if public.either_blocked(me, p_to) then raise exception 'blocked'; end if;
  if char_length(trim(p_body)) = 0 then raise exception 'empty'; end if;
  insert into dm_messages(sender, recipient, body)
  values (me, p_to, left(trim(p_body), 500))
  returning dm_messages.id into id;
  return id;
end $$;

-- the conversation with one friend, newest last, 200 messages
create or replace function public.dm_thread(p_other uuid)
returns table (id uuid, sender uuid, body text, created_at timestamptz)
language sql security definer set search_path = public as $$
  select m.id, m.sender, m.body, m.created_at
  from dm_messages m
  where ((m.sender = auth.uid() and m.recipient = p_other)
      or (m.sender = p_other and m.recipient = auth.uid()))
    and public.are_friends(m.sender, m.recipient)
    and not public.either_blocked(m.sender, m.recipient)
  order by m.created_at desc
  limit 200;
$$;

create or replace function public.mark_thread_read(p_other uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update dm_messages
     set read_at = now()
   where recipient = auth.uid() and sender = p_other and read_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- report a message: keeps the row for you, tells nobody
create or replace function public.report_dm(p_message uuid, p_reason text)
returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from dm_messages
                 where id = p_message and (sender = me or recipient = me)) then
    return 'not_found';
  end if;
  insert into reports(reporter, kind, message_id, reason)
  values (me, 'dm', p_message, left(coalesce(p_reason, ''), 300));
  return 'reported';
end $$;

revoke all on function public.are_friends(uuid, uuid) from anon, public;
revoke all on function public.either_blocked(uuid, uuid) from anon, public;
revoke all on function public.my_threads() from anon, public;
revoke all on function public.send_dm(uuid, text) from anon, public;
revoke all on function public.dm_thread(uuid) from anon, public;
revoke all on function public.mark_thread_read(uuid) from anon, public;
revoke all on function public.report_dm(uuid, text) from anon, public;

grant execute on function public.are_friends(uuid, uuid) to authenticated;
grant execute on function public.either_blocked(uuid, uuid) to authenticated;
grant execute on function public.my_threads() to authenticated;
grant execute on function public.send_dm(uuid, text) to authenticated;
grant execute on function public.dm_thread(uuid) to authenticated;
grant execute on function public.mark_thread_read(uuid) to authenticated;
grant execute on function public.report_dm(uuid, text) to authenticated;

-- ---------- checks ----------
select table_name from information_schema.tables
where table_schema = 'public' and table_name in ('dm_messages','reports') order by 1;

select proname from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('are_friends','either_blocked','my_threads','send_dm','dm_thread','mark_thread_read','report_dm')
order by 1;

select relname, relrowsecurity from pg_class
where relname in ('dm_messages','reports') and relnamespace = 'public'::regnamespace order by 1;
