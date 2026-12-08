-- ============================================================
-- Learn with Noor — full chat (photos, voice notes, typing, seen,
-- reply, delete) on top of the 1:1 chat from stage 2.
-- Paste this whole file once in Supabase → SQL Editor → Run.
-- It is additive: the existing chat keeps working while this runs.
-- Safe to run more than once.
-- The last block prints check rows so you can see it worked.
-- ============================================================

-- ---------- 1. the message table grows ----------
alter table public.dm_messages add column if not exists kind       text not null default 'text';
alter table public.dm_messages add column if not exists media_path text;
alter table public.dm_messages add column if not exists media_mime text;
alter table public.dm_messages add column if not exists media_secs int;
alter table public.dm_messages add column if not exists reply_to   uuid references public.dm_messages(id) on delete set null;
alter table public.dm_messages add column if not exists deleted_at timestamptz;

-- a strict order for messages that arrive in the same instant
alter table public.dm_messages add column if not exists seq bigint generated always as identity;

alter table public.dm_messages drop constraint if exists dm_kind_chk;
alter table public.dm_messages add  constraint dm_kind_chk check (kind in ('text','image','voice'));

-- a photo or a voice note has no text, so the 1..500 rule only applies to text
alter table public.dm_messages drop constraint if exists dm_messages_body_check;
alter table public.dm_messages add  constraint dm_messages_body_check
  check (char_length(body) <= 500 and (char_length(body) >= 1 or kind <> 'text'));

create index if not exists dm_reply_idx on public.dm_messages (reply_to);

-- ---------- 2. who is typing ----------
create table if not exists public.dm_typing (
  uid  uuid not null references auth.users(id) on delete cascade,
  peer uuid not null references auth.users(id) on delete cascade,
  at   timestamptz not null default now(),
  primary key (uid, peer)
);

alter table public.dm_typing enable row level security;
revoke all on public.dm_typing from anon, authenticated;

-- ---------- 3. storage for photos and voice notes ----------
insert into storage.buckets (id, name, public)
values ('dm', 'dm', false)
on conflict (id) do nothing;

drop policy if exists dm_up on storage.objects;
drop policy if exists dm_rd on storage.objects;

-- you can only upload inside your own folder: <your uid>/<file>
create policy dm_up on storage.objects
  for insert to authenticated
  with check (bucket_id = 'dm' and (storage.foldername(name))[1] = auth.uid()::text);

-- you can read a file only if it is attached to a message of yours
create policy dm_rd on storage.objects
  for select to authenticated
  using (
    bucket_id = 'dm' and exists (
      select 1 from public.dm_messages m
      where m.media_path = storage.objects.name
        and (m.sender = auth.uid() or m.recipient = auth.uid())
    )
  );

-- ---------- 4. functions ----------

-- the chat list: every friend, with the last message and the streak
create or replace function public.chat_threads()
returns table (
  other_id uuid, name text, last_body text, last_at timestamptz, unread int,
  last_kind text, last_mine boolean, streak int, me_today boolean, them_today boolean
)
language sql security definer set search_path = public as $$
  with fr as (
    select f.friend_id, f.name, f.streak, f.me_today, f.them_today
    from public.my_friends() f
  ), pairs as (
    select case when m.sender = auth.uid() then m.recipient else m.sender end as other,
           m.body, m.created_at, m.read_at, m.sender, m.kind, m.seq
    from dm_messages m
    where (m.sender = auth.uid() or m.recipient = auth.uid())
      and public.are_friends(m.sender, m.recipient)
      and not public.either_blocked(m.sender, m.recipient)
      and m.deleted_at is null
  ), last as (
    select distinct on (other) other, body, created_at, sender, kind
    from pairs
    order by other, seq desc
  ), unread as (
    select other, count(*)::int as n
    from pairs
    where sender <> auth.uid() and read_at is null
    group by other
  )
  select fr.friend_id,
         fr.name,
         l.body,
         l.created_at,
         coalesce(u.n, 0),
         coalesce(l.kind, ''),
         coalesce(l.sender = auth.uid(), false),
         fr.streak,
         fr.me_today,
         fr.them_today
  from fr
  left join last l   on l.other = fr.friend_id
  left join unread u on u.other = fr.friend_id
  order by l.created_at desc nulls last, fr.name asc;
$$;

-- send text, a photo, or a voice note (optionally as a reply)
create or replace function public.chat_send(
  p_to uuid,
  p_body text default '',
  p_kind text default 'text',
  p_media_path text default null,
  p_media_mime text default null,
  p_media_secs int default null,
  p_reply_to uuid default null
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  new_id uuid;
  b text;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_to = me then raise exception 'self'; end if;
  if not public.are_friends(me, p_to) then raise exception 'not_friends'; end if;
  if public.either_blocked(me, p_to) then raise exception 'blocked'; end if;
  if p_kind not in ('text','image','voice') then raise exception 'bad_kind'; end if;
  b := left(coalesce(trim(p_body), ''), 500);
  if p_kind = 'text' and b = '' then raise exception 'empty'; end if;
  if p_kind <> 'text' then
    if coalesce(p_media_path, '') = '' then raise exception 'no_media'; end if;
    if split_part(p_media_path, '/', 1) <> me::text then raise exception 'bad_path'; end if;
  end if;
  insert into dm_messages(sender, recipient, body, kind, media_path, media_mime, media_secs, reply_to)
  values (me, p_to, b, p_kind, p_media_path, p_media_mime, p_media_secs, p_reply_to)
  returning dm_messages.id into new_id;
  return new_id;
end $$;

-- one conversation, newest first, with what a reply pointed at
create or replace function public.chat_thread(p_other uuid)
returns table (
  id uuid, sender uuid, body text, created_at timestamptz, kind text,
  media_path text, media_mime text, media_secs int,
  reply_to uuid, reply_body text, reply_kind text,
  deleted boolean, read_at timestamptz
)
language sql security definer set search_path = public as $$
  select m.id,
         m.sender,
         case when m.deleted_at is not null then '' else m.body end,
         m.created_at,
         m.kind,
         case when m.deleted_at is not null then null else m.media_path end,
         case when m.deleted_at is not null then null else m.media_mime end,
         case when m.deleted_at is not null then null else m.media_secs end,
         m.reply_to,
         case when r.id is null or r.deleted_at is not null then null else r.body end,
         r.kind,
         m.deleted_at is not null,
         m.read_at
  from dm_messages m
  left join dm_messages r on r.id = m.reply_to
  where ((m.sender = auth.uid() and m.recipient = p_other)
      or (m.sender = p_other and m.recipient = auth.uid()))
    and public.are_friends(m.sender, m.recipient)
    and not public.either_blocked(m.sender, m.recipient)
  order by m.seq desc
  limit 200;
$$;

-- delete one of your own messages (the text and media stop being visible to both sides)
create or replace function public.chat_delete(p_id uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  m dm_messages;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into m from dm_messages where id = p_id;
  if m.id is null then return 'not_found'; end if;
  if m.sender <> me then return 'not_mine'; end if;
  update dm_messages set deleted_at = now() where id = p_id;
  return 'deleted';
end $$;

-- "I am typing to you"
create or replace function public.chat_typing_set(p_to uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.are_friends(me, p_to) then return 'not_friends'; end if;
  if public.either_blocked(me, p_to) then return 'blocked'; end if;
  insert into dm_typing(uid, peer, at) values (me, p_to, now())
  on conflict (uid, peer) do update set at = now();
  return 'ok';
end $$;

-- "is the other person typing right now?" (last 6 seconds)
create or replace function public.chat_typing_get(p_other uuid)
returns boolean
language sql security definer set search_path = public as $$
  select exists (
    select 1 from dm_typing
    where uid = p_other and peer = auth.uid()
      and at > now() - interval '6 seconds'
  );
$$;

revoke all on function public.chat_threads() from anon, public;
revoke all on function public.chat_send(uuid, text, text, text, text, int, uuid) from anon, public;
revoke all on function public.chat_thread(uuid) from anon, public;
revoke all on function public.chat_delete(uuid) from anon, public;
revoke all on function public.chat_typing_set(uuid) from anon, public;
revoke all on function public.chat_typing_get(uuid) from anon, public;

grant execute on function public.chat_threads() to authenticated;
grant execute on function public.chat_send(uuid, text, text, text, text, int, uuid) to authenticated;
grant execute on function public.chat_thread(uuid) to authenticated;
grant execute on function public.chat_delete(uuid) to authenticated;
grant execute on function public.chat_typing_set(uuid) to authenticated;
grant execute on function public.chat_typing_get(uuid) to authenticated;

-- ============================================================
-- CHECKS — run these and read the output.
-- Expect: 6 column rows, then 6 function names, then 1 row
-- (the dm bucket), then 2 policy rows.
-- ============================================================

select column_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'dm_messages'
  and column_name in ('kind','media_path','media_mime','media_secs','reply_to','deleted_at')
order by 1;

select proname
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('chat_threads','chat_send','chat_thread','chat_delete',
                  'chat_typing_set','chat_typing_get')
order by 1;

select id, "public" as is_public from storage.buckets where id = 'dm';

select policyname, cmd
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
  and policyname in ('dm_up','dm_rd')
order by 1;
