-- Learn with Noor: owner by account, no key to paste. Run in Supabase SQL Editor.

create table if not exists public.app_owners (
  account    text primary key,
  added_at   timestamptz not null default now()
);
alter table public.app_owners enable row level security;

-- the first account created on the site becomes the owner
insert into public.app_owners (account)
select id::text from auth.users order by created_at limit 1
on conflict (account) do nothing;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_owners where account = auth.uid()::text);
$$;

create or replace function public.owner_whoami() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('signed_in', auth.uid() is not null, 'owner', public.is_owner());
$$;

create or replace function public.owner_generate_code_uid(p_how_many int default 1) returns json
language plpgsql security definer set search_path = public as $$
declare
  n int := greatest(1, least(coalesce(p_how_many,1),20));
  out_codes text[] := '{}';
  i int;
  newcode text;
begin
  if not public.is_owner() then
    return json_build_object('ok', false, 'error', 'not_owner');
  end if;
  for i in 1..n loop
    newcode := 'NOOR-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 4)) || '-' ||
               upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 4));
    insert into public.trial_codes (code) values (newcode);
    out_codes := out_codes || newcode;
  end loop;
  return json_build_object('ok', true, 'codes', to_json(out_codes));
end;
$$;

create or replace function public.owner_list_codes_uid()
returns table (code text, created_at timestamptz, claimed_by text, claimed_at timestamptz, trial_ends_at timestamptz, state text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then
    raise exception 'not_owner';
  end if;
  return query
  select c.code, c.created_at, c.claimed_by, c.claimed_at, c.trial_ends_at,
         case
           when c.voided then 'voided'
           when c.claimed_by is null and c.expires_at < now() then 'expired'
           when c.claimed_by is null then 'unused'
           when c.trial_ends_at > now() then 'active'
           else 'trial ended'
         end
  from public.trial_codes c
  order by c.created_at desc;
end;
$$;

create or replace function public.my_trial() returns json
language sql security definer set search_path = public as $$
  select coalesce(
    (select json_build_object('ok', true, 'trial_ends_at', s.ends_at)
       from public.trial_sessions s
      where s.account = auth.uid()::text),
    json_build_object('ok', false));
$$;

grant execute on function public.is_owner() to anon, authenticated;
grant execute on function public.owner_whoami() to anon, authenticated;
grant execute on function public.owner_generate_code_uid(int) to anon, authenticated;
grant execute on function public.owner_list_codes_uid() to anon, authenticated;
grant execute on function public.my_trial() to anon, authenticated;

-- check: this should show exactly one row, his account
select account from public.app_owners;
