-- Route B: no Edge Function. Sends the trial email from Postgres with pg_net.
-- Two pastes in Supabase SQL Editor:
--   (1) once: store the Resend key in Supabase Vault (replace PASTE_KEY_HERE with your key)
--   (2) this whole file
-- Note: this never exposes the key to the site. The site only calls claim_trial_code().

-- (1) run this line alone first, once:
-- select vault.create_secret('PASTE_KEY_HERE', 'resend_api_key', 'Resend key for trial emails');

-- (2) then run everything below
create extension if not exists pg_net;  -- Supabase installs it in schema net

create or replace function public.notify_trial_email()
returns trigger
language plpgsql
security definer
set search_path = public, net
as $$
declare
  k text;
  mail text;
  nm text;
  when_txt text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_api_key';
  if k is null then
    return new;
  end if;

  select u.email, coalesce(u.raw_user_meta_data->>'name', '')
    into mail, nm
    from auth.users u
   where u.id::text = new.account;

  if mail is null then
    return new;
  end if;

  when_txt := to_char(new.ends_at, 'DD-MM-YYYY');

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || k,
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object(
      'from', 'onboarding@resend.dev',
      'to', jsonb_build_array(mail),
      'subject', 'تجربتك في Learn with Noor اتفعلت',
      'html',
        '<div dir="rtl" style="font-family:system-ui,Tahoma,sans-serif;background:#fff7e8;padding:24px;border-radius:16px;color:#2a1d14">' ||
        '<div style="font-size:22px;font-weight:900;margin-bottom:12px">Learn with Noor 🍿</div>' ||
        '<p style="font-size:16px;line-height:1.9">أهلاً ' || coalesce(nullif(nm, ''), 'بيك') || '،</p>' ||
        '<p style="font-size:16px;line-height:1.9">تجربتك اتفعلت، وشغالة لحد <b>' || when_txt || '</b>. كل كلمات الموقع مفتوحة لك الفترة دي.</p>' ||
        '<p style="font-size:16px;line-height:1.9">ابدأ من هنا: افتح الموقع، دوس على أي كلمة تسمع نطقها، والكلمة اللي عليها اسم فيلم دوس «🎬 شوف المشهد».</p>' ||
        '<p style="font-size:13px;color:#6b5544">لو مش لاقي كلمة، ابعتلنا من «مش لاقي كلمة؟» جوه صفحتك.</p>' ||
        '</div>'
    ),
    timeout_milliseconds := 8000
  );

  return new;
end;
$$;

drop trigger if exists trial_email on public.trial_sessions;
create trigger trial_email
  after insert on public.trial_sessions
  for each row execute function public.notify_trial_email();

-- check: after the next scratch, this should show one request with a 200
-- select id, status_code, content from net._http_response order by id desc limit 3;
