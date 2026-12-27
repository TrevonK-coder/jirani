-- Sign-up without a confirmation email (the "signup" Edge Function creates the account).
-- Supabase's built-in mailer allows only a couple of emails an hour, so email confirmation
-- cannot be used until our own mail sender is set up. This limits how fast accounts can be
-- made instead: 5 an hour from one network address, 300 a day in total.

create table private.signup_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  at timestamptz not null default now()
);
create index signup_attempts_at on private.signup_attempts (at);
alter table private.signup_attempts enable row level security;

create function public.signup_allowed(p_ip text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_ip text := coalesce(nullif(p_ip, ''), 'unknown');
  n_ip int;
  n_all int;
begin
  delete from private.signup_attempts where at < now() - interval '1 day';
  select count(*) filter (where ip = v_ip and at > now() - interval '1 hour'), count(*)
    into n_ip, n_all from private.signup_attempts;
  if n_ip >= 5 or n_all >= 300 then
    return false;
  end if;
  insert into private.signup_attempts (ip) values (v_ip);
  return true;
end $$;

-- Only the Edge Function (service role) may call it; the app cannot.
revoke all on function public.signup_allowed(text) from public, anon, authenticated;
grant execute on function public.signup_allowed(text) to service_role;
