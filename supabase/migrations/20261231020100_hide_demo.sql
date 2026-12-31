-- The real app shows nothing made up: demo shops, their items and demo riders are hidden, and
-- nobody can order from a demo shop. Nothing is deleted. To show a demo row again:
--   update shops set demo = false where slug = '...';
-- The app has its own demo (the Demo button), kept on the phone, which never touches the database.

alter policy "anyone reads shops" on public.shops using (not demo);

-- Items are public when their shop is (this looks at shops through the rule above).
alter policy "anyone reads items" on public.items
  using (exists (select 1 from public.shops s where s.id = items.shop_id));

alter policy "shop team sees working pool riders" on public.riders using (
  kind = 'pool' and not demo and verified_at is not null and active and online
  and (
    exists (select 1 from public.shops s where s.owner_id = (select auth.uid()))
    or exists (select 1 from public.user_roles ur
               where ur.user_id = (select auth.uid()) and ur.role in ('shop_owner', 'shop_staff'))
  )
);

create function private.no_demo_orders() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.shops where id = new.shop_id and demo) then
    raise exception 'This is a demo shop. Real orders go to real shops';
  end if;
  return new;
end $$;
revoke all on function private.no_demo_orders() from public, anon, authenticated;
create trigger orders_no_demo before insert on public.orders
  for each row execute function private.no_demo_orders();
