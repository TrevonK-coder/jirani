-- Real shops, riders and orders, run as separate signed-in people. Any failure stops the run.
-- Everything happens in one transaction that is rolled back.
\set ON_ERROR_STOP on
\set QUIET on
begin;
create schema t;
grant usage on schema t to anon, authenticated;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin if p_ok is not true then raise exception 'FAIL %', p_name; end if; raise notice 'pass %', p_name; end $$;
-- Runs a statement that must be refused, with a message that contains p_like.
create function t.refused(p_name text, p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not ilike '%' || p_like || '%' then raise exception 'FAIL %: refused with "%"', p_name, sqlerrm; end if;
    raise notice 'pass % ("%")', p_name, sqlerrm; return;
  end;
  raise exception 'FAIL %: it was allowed', p_name;
end $$;
create function t.be(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', case when p is null then '' else json_build_object('sub', p)::text end, true); end $$;
create function t.order(p_shop uuid, p_item uuid, p_key text) returns uuid language sql as $$
  select public.place_order(p_shop, jsonb_build_array(jsonb_build_object('item_id', p_item, 'qty', 2)), 'cash', p_key, 'Test Customer', '0712345678', 'Pioneer', 'Blue gate', 0.5, 35.27) $$;
create table t.v (k text primary key, id uuid, txt text);
grant all on t.v to authenticated;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'test-merchant@example.com'), ('00000000-0000-0000-0000-00000000000b', 'test-customer@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'test-rider@example.com'), ('00000000-0000-0000-0000-00000000000d', 'test-stranger@example.com');
\set M '''00000000-0000-0000-0000-00000000000a''::uuid'
\set C '''00000000-0000-0000-0000-00000000000b''::uuid'
\set R '''00000000-0000-0000-0000-00000000000c''::uuid'
\set S '''00000000-0000-0000-0000-00000000000d''::uuid'

-- ---------- Signed out ----------
set local role anon;
select t.be(null);
select t.ok('visitor sees no demo shops', (select count(*) from shops where slug like 'shop-%') = 0);
select t.ok('visitor sees no demo items', (select count(*) from items) = 0);
select t.refused('visitor cannot open a shop', $$select open_shop('X shop','X','mboga','Pioneer','0712345678',0.5,35.27)$$, 'permission denied');
select t.refused('visitor cannot write shops', $$insert into shops (slug,name,owner_name,category,estate,phone,lat,lng) values ('x','x','x','mboga','x','x',0,0)$$, 'permission denied');
select t.refused('visitor cannot edit items', $$update items set price_minor = 1$$, 'permission denied');
select t.refused('visitor cannot order', $$select set_order_status(gen_random_uuid(), 'accepted')$$, 'permission denied');
reset role;
select t.ok('demo rows are kept', (select count(*) from shops where demo) = 6 and (select count(*) from riders where demo) = 11);

-- ---------- Merchant opens a shop ----------
set local role authenticated;
select t.be(:M);
insert into t.v select 'shop', open_shop('  Test  Duka ', 'Test Owner', 'general', 'Pioneer', '+254712 345 678', 0.507, 35.27);
select t.ok('merchant owns the shop', (select owner_id = :M and plan = 'commission' and not is_open and not demo and phone = '0712345678' and name = 'Test Duka' from shops where id = (select id from t.v where k = 'shop')));
select t.ok('double tap gives the same shop', open_shop('test duka', 'Test Owner', 'general', 'Pioneer', '0712345678', 0.507, 35.27) = (select id from t.v where k = 'shop'));
select t.refused('bad phone', $$select open_shop('Another','Test Owner','general','Pioneer','12345',0.507,35.27)$$, 'Kenyan mobile');
select t.refused('pin outside Kenya', $$select open_shop('Another','Test Owner','general','Pioneer','0712345678',43.6,-79.3)$$, 'inside Kenya');
select t.refused('no direct insert', $$insert into shops (slug,name,owner_name,category,estate,phone,lat,lng,owner_id) values ('x','xx','x','mboga','x','x',0,0,'00000000-0000-0000-0000-00000000000a')$$, 'permission denied');
select t.refused('cannot change owner', $$update shops set owner_id = null$$, 'permission denied');
select t.refused('cannot set the demo flag', $$update shops set demo = true$$, 'permission denied');
with i as (insert into items (shop_id, name, unit, price_minor, section) select id, 'Milk', '500ml', 6500, 'Other' from t.v where k = 'shop' returning id) insert into t.v select 'item', id from i;
update shops set is_open = true where id = (select id from t.v where k = 'shop');
select t.ok('pay-per-sale shop opens', (select is_open from shops where id = (select id from t.v where k = 'shop')));
select t.refused('open shop cannot slip to an unpaid pass', $$update shops set plan = 'pass'$$, 'pass first');

-- ---------- The first path: one account does everything (Manuel's way) ----------
insert into t.v select 'o1', t.order((select id from t.v where k = 'shop'), (select id from t.v where k = 'item'), 'test-key-0001');
select t.ok('same checkout key, same order', t.order((select id from t.v where k = 'shop'), (select id from t.v where k = 'item'), 'test-key-0001') = (select id from t.v where k = 'o1'));
select set_order_status((select id from t.v where k = 'o1'), 'accepted');
select set_order_status((select id from t.v where k = 'o1'), 'accepted'); -- second tap
select set_order_status((select id from t.v where k = 'o1'), 'assigned'); -- "I'll deliver it myself"
select set_order_status((select id from t.v where k = 'o1'), 'picked_up');
select set_order_status((select id from t.v where k = 'o1'), 'delivered');
select t.ok('one account: placed to delivered, cash paid', (select status = 'delivered' and payment_status = 'paid' and rider_id is null from orders where id = (select id from t.v where k = 'o1')));
select t.ok('5 steps in the history, no doubles', (select count(*) from order_events where order_id = (select id from t.v where k = 'o1')) = 5);
select t.ok('7% fee booked once (KSh 9)', (select sum(e.debit_minor) from ledger_entries e where account = 'receivable:' || (select id from t.v where k = 'shop')) = 900);
select t.refused('delivered is final', format($$select set_order_status(%L, 'cancelled')$$, (select id from t.v where k = 'o1')), 'already delivered');

-- ---------- Riders ----------
insert into t.v select 'rider', (j ->> 'id')::uuid, j ->> 'code' from add_rider((select id from t.v where k = 'shop'), 'Test Rider', '0722 000 999', 'KMXX 1') j;
select t.refused('same number twice', format($$select add_rider(%L, 'Again', '0722000999')$$, (select id from t.v where k = 'shop')), 'already have');
select t.refused('codes are not readable', $$select * from private.rider_codes$$, 'permission denied');
select t.refused('cannot link a rider by hand', $$insert into riders (kind, shop_id, name, phone, profile_id) select 'shop', id, 'x', 'y', '00000000-0000-0000-0000-00000000000d' from t.v where k = 'shop'$$, 'permission denied');
select t.refused('cannot set a rider''s account', $$update riders set profile_id = '00000000-0000-0000-0000-00000000000d'$$, 'permission denied');
select t.be(:S);
select t.refused('stranger cannot add a rider', format($$select add_rider(%L, 'Bad', '0722000111')$$, (select id from t.v where k = 'shop')), 'owner');
select t.refused('stranger cannot get a code', format($$select rider_code(%L)$$, (select id from t.v where k = 'rider')), 'owner');
select t.refused('stranger cannot remove a rider', format($$select remove_rider(%L)$$, (select id from t.v where k = 'rider')), 'owner');
select t.ok('wrong code', (join_shop('0000-0000') ->> 'ok') = 'false');
select join_shop('bad') from generate_series(1, 9);
select t.ok('11th try is blocked even with the right code', (join_shop((select txt from t.v where k = 'rider')) ->> 'error') like 'Too many%');
select t.be(:R);
select t.ok('rider joins with the code, typed loosely', (join_shop(lower(substr((select txt from t.v where k = 'rider'), 1, 4) || '-' || substr((select txt from t.v where k = 'rider'), 5))) ->> 'ok') = 'true');
select t.ok('code works once', (join_shop((select txt from t.v where k = 'rider')) ->> 'ok') = 'false');
select t.ok('rider sees their own row only', (select count(*) from riders) = 1);

-- ---------- Three people, one order ----------
select t.be(:C);
insert into t.v select 'o2', t.order((select id from t.v where k = 'shop'), (select id from t.v where k = 'item'), 'test-key-0002');
select t.ok('customer sees only their own order', (select count(*) from orders) = 1);
select t.refused('customer cannot accept', format($$select set_order_status(%L, 'accepted')$$, (select id from t.v where k = 'o2')), 'Only the shop');
select t.refused('customer cannot mark delivered', format($$select set_order_status(%L, 'delivered')$$, (select id from t.v where k = 'o2')), 'Only the rider');
update shops set name = 'Hacked'; update items set price_minor = 100;
select t.be(:S);
select t.refused('stranger cannot accept', format($$select set_order_status(%L, 'accepted')$$, (select id from t.v where k = 'o2')), 'not yours');
select t.ok('stranger sees no orders', (select count(*) from orders) = 0 and (select count(*) from order_lines) = 0);
update shops set name = 'Hacked'; update items set price_minor = 100; delete from items;
select t.be(:R);
select t.refused('rider cannot act before being given it', format($$select set_order_status(%L, 'accepted')$$, (select id from t.v where k = 'o2')), 'not yours');
select t.be(:M);
select t.ok('nobody else changed the shop or prices', (select name = 'Test Duka' from shops where id = (select id from t.v where k = 'shop')) and (select price_minor = 6500 from items where id = (select id from t.v where k = 'item')));
select set_order_status((select id from t.v where k = 'o2'), 'accepted');
select set_order_status((select id from t.v where k = 'o2'), 'assigned', (select id from t.v where k = 'rider'));
select t.refused('rider with a delivery stays', format($$select remove_rider(%L)$$, (select id from t.v where k = 'rider')), 'has a delivery');
select t.be(:C);
select t.ok('customer sees the rider of their order', (select name from riders) = 'Test Rider');
select t.refused('customer cannot cancel once packing', format($$select set_order_status(%L, 'cancelled')$$, (select id from t.v where k = 'o2')), 'already started');
select t.be(:R);
select set_order_status((select id from t.v where k = 'o2'), 'picked_up');
select set_order_status((select id from t.v where k = 'o2'), 'delivered');
select t.ok('three people: delivered and paid', (select status = 'delivered' and payment_status = 'paid' from orders where id = (select id from t.v where k = 'o2')));

-- ---------- Cancelling, and a rider swap ----------
select t.be(:C);
insert into t.v select 'o3', t.order((select id from t.v where k = 'shop'), (select id from t.v where k = 'item'), 'test-key-0003');
select set_order_status((select id from t.v where k = 'o3'), 'cancelled');
insert into t.v select 'o4', t.order((select id from t.v where k = 'shop'), (select id from t.v where k = 'item'), 'test-key-0004');
select t.be(:M);
select t.refused('accepting a cancelled order says why', format($$select set_order_status(%L, 'accepted')$$, (select id from t.v where k = 'o3')), 'was cancelled');
select set_order_status((select id from t.v where k = 'o4'), 'accepted');
select set_order_status((select id from t.v where k = 'o4'), 'assigned', (select id from t.v where k = 'rider'));
select set_order_status((select id from t.v where k = 'o4'), 'assigned'); -- rider not answering: deliver it myself
select t.be(:R);
select t.refused('old rider lost the order', format($$select set_order_status(%L, 'picked_up')$$, (select id from t.v where k = 'o4')), 'not yours');
select t.be(:M);
select set_order_status((select id from t.v where k = 'o4'), 'picked_up');
select set_order_status((select id from t.v where k = 'o4'), 'cancelled'); -- customer not home
select t.ok('no fee on a cancelled order', (select count(*) from ledger_transactions) = 2);
select remove_rider((select id from t.v where k = 'rider'));
select t.be(:R);
select t.ok('removed rider sees nothing', (select count(*) from riders) = 0 and (select count(*) from orders) = 0);

-- ---------- What the app never sends, but anyone could ----------
reset role;
create function t.raw(p_key text, p_lines jsonb, p_name text default 'Test Customer', p_mark text default 'Blue gate', p_lat double precision default 0.5, p_tip bigint default 0) returns uuid language sql as $$
  select public.place_order((select id from t.v where k = 'shop'), p_lines, 'cash', p_key, p_name, '0712345678', 'Pioneer', p_mark, p_lat, 35.27, null, p_tip) $$;
create function t.one() returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('item_id', (select id from t.v where k = 'item'), 'qty', 1)) $$;
set local role authenticated;
select t.be(:C);
select t.refused('order with a missing list of items', $$select t.raw('raw-key-0001', null)$$, 'basket is empty');
select t.refused('order with an empty list', $$select t.raw('raw-key-0002', '[]')$$, 'basket is empty');
select t.refused('order without a name', $$select t.raw('raw-key-0003', t.one(), '  ')$$, 'Add your name');
select t.refused('order without a landmark', $$select t.raw('raw-key-0004', t.one(), 'X', '')$$, 'where the rider');
select t.refused('order with a pin in Toronto', $$select t.raw('raw-key-0005', t.one(), 'X', 'gate', 43.7)$$, 'inside Kenya');
select t.refused('order with a pin that is not a number', $$select t.raw('raw-key-0006', t.one(), 'X', 'gate', 'NaN')$$, 'inside Kenya');
select t.refused('order with a silly tip', $$select t.raw('raw-key-0007', t.one(), 'X', 'gate', 0.5, 100000000000)$$, 'tip is too high');
select t.raw('raw-key-0008', t.one(), repeat('n', 5000), repeat('m', 50000));
select t.ok('very long text is cut', (select length(customer_name) = 80 and length(landmark) = 200 from orders where idempotency_key = 'raw-key-0008'));
select t.raw('raw-fill-000' || g, t.one()) from generate_series(1, 10 - (select count(*)::int from orders where status = 'placed')) g;
select t.refused('an 11th order waiting for an answer', $$select t.raw('raw-key-0009', t.one())$$, '10 orders waiting');
select t.ok('the same key still gives the first order back', t.raw('raw-key-0008', t.one()) = (select id from orders where idempotency_key = 'raw-key-0008'));
select set_order_status((select id from orders where idempotency_key = 'raw-key-0008'), 'cancelled');
select t.ok('cancelling one makes room', t.raw('raw-key-0010', t.one()) is not null);
select count(set_order_status(id, 'cancelled')) from orders where status = 'placed';

-- ---------- Demo shops ----------
reset role;
insert into t.v select 'demo', id from shops where slug = 'shop-chebet';
insert into t.v select 'demoitem', id from items where slug = 'shop-chebet-milk';
insert into t.v select 'pool', id from riders where slug = 'pool-kiptoo';
set local role authenticated;
select t.be(:C);
select t.refused('cannot order from a demo shop', format($$select t.order(%L, %L, 'test-key-0005')$$, (select id from t.v where k = 'demo'), (select id from t.v where k = 'demoitem')), 'demo shop');
select t.be(:M);
insert into t.v select 'o6', t.order((select id from t.v where k = 'shop'), (select id from t.v where k = 'item'), 'test-key-0006');
select set_order_status((select id from t.v where k = 'o6'), 'accepted');
select t.refused('no made-up pool riders', format($$select set_order_status(%L, 'assigned', %L)$$, (select id from t.v where k = 'o6'), (select id from t.v where k = 'pool')), 'cannot take');
select t.ok('merchant sees no demo riders', (select count(*) from riders where demo) = 0);
-- ---------- Paying the shop's till ----------
reset role;
create function t.id(p text) returns uuid language sql stable as $$ select id from t.v where k = p $$;
create function t.buy(p_key text, p_pay payment_method, p_tip bigint default 2000, p_shop text default 'shop', p_item text default 'item') returns uuid language sql as $$
  select public.place_order(t.id(p_shop), jsonb_build_array(jsonb_build_object('item_id', t.id(p_item), 'qty', 1)), p_pay, p_key, 'Test Customer', '0712345678', 'Pioneer', 'Blue gate', 0.5, 35.27, null, p_tip) $$;
create function t.pay(p text) returns text language sql stable as $$ select concat_ws(' ', o.status, o.payment_status, o.refund) from public.orders o where o.id = t.id(p) $$;
grant execute on all functions in schema t to authenticated;
insert into user_roles values (:S, 'shop_staff', 'shop', t.id('shop')::text);
set local role authenticated;
select t.be(:C);
select t.refused('no till yet: M-Pesa is refused, cash still works', $$select t.buy('till-key-0000', 'mpesa')$$, 'takes cash for now');
insert into t.v select 'c1', t.buy('till-key-0001', 'cash');
select t.refused('customer cannot set a till', $$select set_shop_till(t.id('shop'), '7654321')$$, 'owner');
select t.be(:S);
select t.refused('shop staff cannot set the till', $$select set_shop_till(t.id('shop'), '7654321')$$, 'owner');
select t.refused('staff cannot write the till into the shop either', $$update shops set mpesa_till = '7654321' where id = t.id('shop')$$, 'permission denied');
update shops set tagline = 'Staff was here' where id = t.id('shop');
select t.ok('staff can still edit the rest of the shop', (select tagline = 'Staff was here' from shops where id = t.id('shop')));
select t.be(:M);
select t.refused('nor can the owner, around the function', $$update shops set mpesa_till = '7654321' where id = t.id('shop')$$, 'permission denied');
select t.refused('a phone number is not a till', $$select set_shop_till(t.id('shop'), '0712 345 678')$$, 'phone number');
select t.refused('4 digits', $$select set_shop_till(t.id('shop'), '1234')$$, '5 to 7 digits');
select t.refused('letters', $$select set_shop_till(t.id('shop'), 'ABC123')$$, '5 to 7 digits');
select set_shop_till(t.id('shop'), ' 111 1111 ');
select t.ok('owner sets the till', (select mpesa_till = '1111111' from shops where id = t.id('shop')));
select t.ok('an order placed before stays cash', (select payment = 'cash' and till is null from orders where id = t.id('c1')));
select set_order_status(t.id('c1'), 'accepted');
select set_order_status(t.id('c1'), 'assigned');
select set_order_status(t.id('c1'), 'picked_up');
select set_order_status(t.id('c1'), 'delivered');
select t.ok('and is finished as before', t.pay('c1') = 'delivered paid');

select t.be(:C);
select t.refused('with a till, cash is refused in plain words', $$select t.buy('till-key-0002', 'cash')$$, 'now takes M-Pesa');
insert into t.v select 't1', t.buy('till-key-0003', 'mpesa');
select t.ok('order keeps the till; the total has delivery and tip', (select till = '1111111' and payment_status = 'pending' and subtotal_minor + delivery_fee_minor + tip_minor = 13500 from orders where id = t.id('t1')));
select t.refused('customer cannot mark it paid', $$select till_payment(t.id('t1'), true)$$, 'Only the shop');
select t.refused('nor write to the order', $$update orders set payment_status = 'paid'$$, 'permission denied');
select t.refused('code too short', $$select send_mpesa_code(t.id('t1'), 'ABC123')$$, '10 letters');
select t.refused('a word is not a code', $$select send_mpesa_code(t.id('t1'), 'ABCDEFGHIJ')$$, '10 letters');
select t.be(:R);
select t.refused('someone else cannot send a code', $$select send_mpesa_code(t.id('t1'), 'TEST00001A')$$, 'not yours');
select t.refused('someone else cannot confirm', $$select till_payment(t.id('t1'), true)$$, 'Only the shop');
select t.be(:M);
select t.refused('plain Accept is refused before the money', $$select set_order_status(t.id('t1'), 'accepted')$$, 'money arrived first');
select t.refused('"not there" needs a code', $$select till_payment(t.id('t1'), false)$$, 'not sent a code');
select set_shop_till(t.id('shop'), '2222222');
select t.ok('changing the till leaves the order on the old one', (select till = '1111111' from orders where id = t.id('t1')));
select t.be(:C);
select send_mpesa_code(t.id('t1'), ' test 00001a ');
select t.ok('a code is only a claim: still pending, not accepted', t.pay('t1') = 'placed pending' and (select mpesa_code = 'TEST00001A' from orders where id = t.id('t1')));
select t.be(:M);
select t.refused('Accept still refused with an unchecked code', $$select set_order_status(t.id('t1'), 'accepted')$$, 'money arrived first');
select till_payment(t.id('t1'), false);
select t.ok('shop: not there', t.pay('t1') = 'placed failed');
select t.be(:C);
select send_mpesa_code(t.id('t1'), 'TEST00001B');
select t.ok('customer corrects the code: back to waiting', t.pay('t1') = 'placed pending');
select t.be(:M);
select till_payment(t.id('t1'), true);
select till_payment(t.id('t1'), true); -- second tap
select t.ok('money there: paid and accepted in one step, once', t.pay('t1') = 'accepted paid' and (select count(*) from order_events where order_id = t.id('t1') and to_status = 'accepted') = 1);
select t.refused('cannot take "it arrived" back', $$select till_payment(t.id('t1'), false)$$, 'already said');

-- One code, one order.
select t.be(:C);
insert into t.v select 't2', t.buy('till-key-0004', 'mpesa');
select t.refused('the same code on a second order', $$select send_mpesa_code(t.id('t2'), 'TEST00001B')$$, 'already on another order');
select t.ok('new orders use the new till', (select till = '2222222' from orders where id = t.id('t2')));
select t.be(:M);
insert into t.v select 'shop2', open_shop('Second Duka', 'Test Owner', 'general', 'Pioneer', '0712345678', 0.507, 35.27);
with i as (insert into items (shop_id, name, unit, price_minor, section) values (t.id('shop2'), 'Tea', 'piece', 5000, 'Other') returning id) insert into t.v select 'item2', id from i;
update shops set is_open = true where id = t.id('shop2');
select set_shop_till(t.id('shop2'), '2222222');
select t.be(:C);
insert into t.v select 't3', t.buy('till-key-0005', 'mpesa', 0, 'shop2', 'item2');
select send_mpesa_code(t.id('t2'), 'TEST00002A');
select t.refused('nor at another shop on the same till', $$select send_mpesa_code(t.id('t3'), 'TEST00002A')$$, 'already on another order');

-- The rider brings a paid order; the shop pays the rider outside the app.
select t.be(:M);
insert into t.v select 'rider2', (j ->> 'id')::uuid, j ->> 'code' from add_rider(t.id('shop'), 'Till Rider', '0722 000 777') j;
reset role;
delete from private.join_attempts;
set local role authenticated;
select t.be(:R);
select join_shop((select txt from t.v where k = 'rider2'));
select t.be(:M);
select set_order_status(t.id('t1'), 'assigned', t.id('rider2'));
select t.be(:R);
select set_order_status(t.id('t1'), 'picked_up');
select set_order_status(t.id('t1'), 'delivered');
select t.ok('rider delivers a paid order', t.pay('t1') = 'delivered paid');
select t.be(:M);
select t.ok('7% on the goods only, not on delivery or tip', (select e.debit_minor = 500 from ledger_transactions x join ledger_entries e on e.transaction_id = x.id and e.debit_minor > 0 where x.order_id = t.id('t1')));

-- Cancelling: the money is on the shop's till, so only the shop can send it back.
select t.be(:C);
select set_order_status(t.id('t2'), 'cancelled');
select t.ok('cancelled with an unchecked code: the shop has to look', t.pay('t2') = 'cancelled pending due');
select t.refused('customer cannot close the refund', $$select till_refund(t.id('t2'), true)$$, 'Only the shop');
select set_order_status(t.id('t3'), 'cancelled');
select t.ok('cancelled before paying: nothing owed', t.pay('t3') = 'cancelled failed');
select send_mpesa_code(t.id('t3'), 'TEST00003A');
select t.ok('had paid after all: the shop is told', t.pay('t3') = 'cancelled pending due');
insert into t.v select 't4', t.buy('till-key-0006', 'mpesa');
insert into t.v select 't5', t.buy('till-key-0007', 'mpesa');
select t.be(:M);
select t.refused('a cancelled order cannot be accepted through the payment', $$select till_payment(t.id('t3'), true)$$, 'was cancelled');
select till_refund(t.id('t2'), false);
select t.ok('no money came', t.pay('t2') = 'cancelled failed');
select till_payment(t.id('t4'), true);
select t.ok('money seen without a code: works too', t.pay('t4') = 'accepted paid');
select set_order_status(t.id('t4'), 'cancelled');
select t.ok('cancelled after paying: money to send back, not "refunded"', t.pay('t4') = 'cancelled paid due');
select t.refused('money the shop confirmed cannot turn into "never came"', $$select till_refund(t.id('t4'), false)$$, 'has to go back');
select till_refund(t.id('t4'), true);
select till_refund(t.id('t4'), true); -- second tap
select t.ok('shop says it sent it back', t.pay('t4') = 'cancelled refunded sent');
select t.refused('a refund only where one is due', $$select till_refund(t.id('t1'), true)$$, 'no money to send back');
select set_shop_till(t.id('shop'), '');
select t.ok('owner can go back to cash', (select mpesa_till is null from shops where id = t.id('shop')));
select t.ok('an open order can still be paid on its till', (select till = '2222222' from orders where id = t.id('t5')));
select till_payment(t.id('t5'), true);
select t.be(:C);
insert into t.v select 'c2', t.buy('till-key-0008', 'cash');
select t.ok('and new orders are cash again', t.pay('c2') = 'placed cash_due');
select set_order_status(t.id('c2'), 'cancelled');
select t.ok('cancelled cash order: as before', t.pay('c2') = 'cancelled cash_due');
reset role;
select t.ok('every change of till is logged', (select count(*) from audit_logs where action like 'till %') = 4);
set local role anon;
select t.be(null);
select t.refused('visitor cannot call any of it', $$select public.set_shop_till(gen_random_uuid(), '1111111')$$, 'permission denied');
reset role;
insert into auth.users (phone, phone_confirmed_at) values ('254712000003', now());
select t.ok('confirming a demo number links nothing', (select owner_id is null from shops where slug = 'shop-chebet'));
rollback;
\echo ALL DATABASE CHECKS PASSED
