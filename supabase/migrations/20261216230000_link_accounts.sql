-- Link a person to their shop or rider row by phone number, once they have proved the
-- number with the sign-in code. Bill (or the app) registers a shop or rider with a phone
-- number; when that person signs in with it, they become the shop owner or that rider.
-- Never takes over a shop or rider row that is already linked to someone else.

create function private.kenya_local(p text) returns text
language sql immutable set search_path = '' as $$
  -- '+254712345678', '254712345678' or '0712345678' -> '0712345678'
  select case
    when p is null then null
    when regexp_replace(p, '\D', '', 'g') ~ '^254[17][0-9]{8}$' then '0' || substr(regexp_replace(p, '\D', '', 'g'), 4)
    else regexp_replace(p, '\D', '', 'g')
  end
$$;

create function private.link_by_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := private.kenya_local(new.phone);
begin
  if new.phone_confirmed_at is null or v_phone is null or v_phone = '' then
    return new;
  end if;
  update public.profiles set phone = v_phone where id = new.id and phone is distinct from v_phone;
  update public.shops set owner_id = new.id where owner_id is null and private.kenya_local(phone) = v_phone;
  update public.riders set profile_id = new.id where profile_id is null and private.kenya_local(phone) = v_phone;
  return new;
end $$;

-- Named so it runs after on_auth_user_created (triggers fire in name order): the profile must exist first.
create trigger on_auth_user_verified
  after insert or update of phone_confirmed_at on auth.users
  for each row execute function private.link_by_phone();

revoke all on function private.kenya_local, private.link_by_phone from public, anon, authenticated;

-- handle_new_user stored the raw sign-in number; keep profiles in the app's 07… format.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), nullif(private.kenya_local(new.phone), ''));
  return new;
end $$;

-- A shop can see the checked Jirani pool riders who are working, so it can send an order
-- with one when its own riders are busy.
create policy "shop team sees working pool riders" on riders for select to authenticated
  using (
    kind = 'pool' and verified_at is not null and active and online
    and (
      exists (select 1 from public.shops s where s.owner_id = (select auth.uid()))
      or exists (select 1 from public.user_roles ur
                 where ur.user_id = (select auth.uid()) and ur.role in ('shop_owner', 'shop_staff'))
    )
  );
