-- Demo data: the same Eldoret shops, items and riders as src/data/seed.ts (made-up names, numbers and tills).
-- Generated from the app's seed file. Shops have no owner account yet (owner_id is set when the owner signs up).

insert into shops (slug, owner_name, name, tagline, category, plan, estate, phone, mpesa_till, delivery_fee_minor, min_order_minor, prep_mins, hours, is_open, lat, lng) values
  ('shop-wanjiku', 'Wanjiku', 'Mama Wanjiku''s Mboga', 'Fresh greens picked every morning', 'mboga', 'pass', 'Elgon View', '0712000001', '5123401', 5000, 10000, 8, '6:30am – 8:30pm', true, 0.487311, 35.272715),
  ('shop-baraka', 'Baraka', 'Baraka Butchery', 'Beef, goat and kienyeji chicken', 'butchery', 'pass', 'Elgon View', '0712000004', '5123404', 6000, 30000, 12, '7am – 9pm', true, 0.483886, 35.276141),
  ('shop-chebet', 'Chebet', 'Chebet General Shop', 'Unga, milk, bread and daily needs', 'general', 'commission', 'Pioneer', '0712000003', '5123403', 6000, 10000, 6, '6am – 10pm', true, 0.507156, 35.270867),
  ('shop-kimani', 'Kimani', 'Kimani Gas Point', 'Gas refills and drinking water', 'gas', 'pass', 'Oasis', '0712000005', '5123405', 10000, 20000, 10, '7am – 8pm', true, 0.474771, 35.294361),
  ('shop-kiprop', 'Kiprop', 'Kiprop Hardware', 'Tools, plumbing, electricals and cement', 'hardware', 'pass', 'Annex', '0712000002', '5123402', 12000, 20000, 15, '8am – 6pm', false, 0.478856, 35.30592),
  ('shop-akinyi', 'Akinyi', 'Akinyi''s Fruit Corner', 'Sweet mangoes, bananas and pawpaw', 'mboga', 'commission', 'Kapsoya', '0712000006', '5123406', 7000, 10000, 7, '7am – 7pm', false, 0.523744, 35.302223);

insert into items (slug, shop_id, name, emoji, popular, section, unit, price_minor, image_url, in_stock)
select v.slug, s.id, v.name, v.emoji, v.popular, v.section, v.unit, v.price_minor, v.image_url, v.in_stock from (values
  ('shop-wanjiku-sukuma-wiki', 'shop-wanjiku', 'Sukuma wiki', '🥬', true, 'Greens', 'bunch', 2000, 'img/items/shop-wanjiku-sukuma-wiki.webp', true),
  ('shop-wanjiku-spinach', 'shop-wanjiku', 'Spinach', '🥬', false, 'Greens', 'bunch', 3000, 'img/items/shop-wanjiku-spinach.webp', true),
  ('shop-wanjiku-managu', 'shop-wanjiku', 'Managu', '🌿', false, 'Greens', 'bunch', 4000, 'img/items/shop-wanjiku-managu.webp', false),
  ('shop-wanjiku-terere', 'shop-wanjiku', 'Terere', '🌿', false, 'Greens', 'bunch', 3000, 'img/items/shop-wanjiku-terere.webp', true),
  ('shop-wanjiku-dhania', 'shop-wanjiku', 'Dhania', '🌱', true, 'Greens', 'bunch', 1000, 'img/items/shop-wanjiku-dhania.webp', true),
  ('shop-wanjiku-tomatoes', 'shop-wanjiku', 'Tomatoes', '🍅', true, 'Vegetables', 'kg', 12000, 'img/items/shop-wanjiku-tomatoes.webp', true),
  ('shop-wanjiku-onions', 'shop-wanjiku', 'Onions', '🧅', true, 'Vegetables', 'kg', 14000, 'img/items/shop-wanjiku-onions.webp', true),
  ('shop-wanjiku-carrots', 'shop-wanjiku', 'Carrots', '🥕', false, 'Vegetables', 'kg', 10000, 'img/items/shop-wanjiku-carrots.webp', true),
  ('shop-wanjiku-cabbage', 'shop-wanjiku', 'Cabbage', '🥬', false, 'Vegetables', 'head', 6000, 'img/items/shop-wanjiku-cabbage.webp', true),
  ('shop-wanjiku-potatoes', 'shop-wanjiku', 'Potatoes', '🥔', false, 'Vegetables', '2kg', 16000, 'img/items/shop-wanjiku-potatoes.webp', true),
  ('shop-wanjiku-hoho', 'shop-wanjiku', 'Hoho', '🫑', false, 'Vegetables', 'piece', 2000, 'img/items/shop-wanjiku-hoho.webp', true),
  ('shop-wanjiku-avocado', 'shop-wanjiku', 'Avocado', '🥑', true, 'Fruits', 'piece', 2000, 'img/items/shop-wanjiku-avocado.webp', true),
  ('shop-wanjiku-bananas', 'shop-wanjiku', 'Bananas', '🍌', false, 'Fruits', 'bunch of 6', 6000, 'img/items/shop-wanjiku-bananas.webp', true),
  ('shop-wanjiku-lemons', 'shop-wanjiku', 'Lemons', '🍋', false, 'Fruits', '3 pieces', 3000, 'img/items/shop-wanjiku-lemons.webp', true),
  ('shop-baraka-beef-with-bones-', 'shop-baraka', 'Beef (with bones)', '🥩', true, 'Beef', 'kg', 65000, 'img/items/shop-baraka-beef-with-bones-.webp', true),
  ('shop-baraka-steak-boneless-', 'shop-baraka', 'Steak (boneless)', '🥩', false, 'Beef', 'kg', 75000, 'img/items/shop-baraka-steak-boneless-.webp', true),
  ('shop-baraka-minced-beef', 'shop-baraka', 'Minced beef', '🍖', false, 'Beef', '500g', 40000, 'img/items/shop-baraka-minced-beef.webp', true),
  ('shop-baraka-goat-meat', 'shop-baraka', 'Goat meat', '🍖', true, 'Goat', 'kg', 80000, 'img/items/shop-baraka-goat-meat.webp', true),
  ('shop-baraka-kienyeji-chicken', 'shop-baraka', 'Kienyeji chicken', '🍗', false, 'Chicken', 'whole', 120000, 'img/items/shop-baraka-kienyeji-chicken.webp', true),
  ('shop-baraka-broiler-chicken', 'shop-baraka', 'Broiler chicken', '🍗', false, 'Chicken', 'whole', 75000, 'img/items/shop-baraka-broiler-chicken.webp', false),
  ('shop-baraka-matumbo', 'shop-baraka', 'Matumbo', '🍲', false, 'Extras', 'kg', 40000, 'img/items/shop-baraka-matumbo.webp', true),
  ('shop-chebet-maize-flour', 'shop-chebet', 'Maize flour', '🌽', true, 'Flour & grains', '2kg', 18000, 'img/items/shop-chebet-maize-flour.webp', true),
  ('shop-chebet-wheat-flour', 'shop-chebet', 'Wheat flour', '🌾', false, 'Flour & grains', '2kg', 19000, 'img/items/shop-chebet-wheat-flour.webp', true),
  ('shop-chebet-rice-pishori-', 'shop-chebet', 'Rice (pishori)', '🍚', false, 'Flour & grains', 'kg', 22000, 'img/items/shop-chebet-rice-pishori-.webp', true),
  ('shop-chebet-milk', 'shop-chebet', 'Milk', '🥛', true, 'Dairy & bread', '500ml', 6500, 'img/items/shop-chebet-milk.webp', true),
  ('shop-chebet-bread', 'shop-chebet', 'Bread', '🍞', true, 'Dairy & bread', '400g', 7000, 'img/items/shop-chebet-bread.webp', true),
  ('shop-chebet-eggs', 'shop-chebet', 'Eggs', '🥚', false, 'Dairy & bread', 'tray of 30', 45000, 'img/items/shop-chebet-eggs.webp', true),
  ('shop-chebet-sugar', 'shop-chebet', 'Sugar', '🍬', false, 'Kitchen', 'kg', 19000, 'img/items/shop-chebet-sugar.webp', true),
  ('shop-chebet-cooking-oil', 'shop-chebet', 'Cooking oil', '🫗', false, 'Kitchen', '1L', 36000, 'img/items/shop-chebet-cooking-oil.webp', true),
  ('shop-chebet-tea-leaves', 'shop-chebet', 'Tea leaves', '🍵', false, 'Kitchen', '250g', 12000, 'img/items/shop-chebet-tea-leaves.webp', true),
  ('shop-chebet-bar-soap', 'shop-chebet', 'Bar soap', '🧼', false, 'Household', 'piece', 9000, 'img/items/shop-chebet-bar-soap.webp', true),
  ('shop-chebet-matchbox', 'shop-chebet', 'Matchbox', '🔥', false, 'Household', '10 pack', 5000, 'img/items/shop-chebet-matchbox.webp', true),
  ('shop-kimani-6kg-gas-refill', 'shop-kimani', '6kg gas refill', '🔥', true, 'Gas refill', 'cylinder', 110000, 'img/items/shop-kimani-6kg-gas-refill.webp', true),
  ('shop-kimani-13kg-gas-refill', 'shop-kimani', '13kg gas refill', '🔥', true, 'Gas refill', 'cylinder', 265000, 'img/items/shop-kimani-13kg-gas-refill.webp', true),
  ('shop-kimani-drinking-water-20l', 'shop-kimani', 'Drinking water 20L', '💧', false, 'Water', 'bottle', 25000, 'img/items/shop-kimani-drinking-water-20l.webp', true),
  ('shop-kimani-drinking-water-5l', 'shop-kimani', 'Drinking water 5L', '💧', false, 'Water', 'bottle', 10000, 'img/items/shop-kimani-drinking-water-5l.webp', true),
  ('shop-kimani-gas-regulator', 'shop-kimani', 'Gas regulator', '🔧', false, 'Accessories', 'piece', 95000, 'img/items/shop-kimani-gas-regulator.webp', true),
  ('shop-kimani-gas-burner', 'shop-kimani', 'Gas burner', '🍳', false, 'Accessories', 'piece', 65000, 'img/items/shop-kimani-gas-burner.webp', false),
  ('shop-kiprop-cement', 'shop-kiprop', 'Cement', '🧱', true, 'Building', '50kg bag', 78000, 'img/items/shop-kiprop-cement.webp', true),
  ('shop-kiprop-nails-3-', 'shop-kiprop', 'Nails 3"', '📌', false, 'Building', 'kg', 25000, 'img/items/shop-kiprop-nails-3-.webp', true),
  ('shop-kiprop-led-bulb', 'shop-kiprop', 'LED bulb', '💡', true, 'Electrical', 'piece', 15000, 'img/items/shop-kiprop-led-bulb.webp', true),
  ('shop-kiprop-extension-cable', 'shop-kiprop', 'Extension cable', '🔌', false, 'Electrical', '4-way', 85000, 'img/items/shop-kiprop-extension-cable.webp', true),
  ('shop-kiprop-pvc-pipe-', 'shop-kiprop', 'PVC pipe ½"', '🔩', false, 'Plumbing', 'piece', 38000, 'img/items/shop-kiprop-pvc-pipe-.webp', false),
  ('shop-kiprop-tap', 'shop-kiprop', 'Tap', '🚰', false, 'Plumbing', 'piece', 45000, 'img/items/shop-kiprop-tap.webp', true),
  ('shop-kiprop-padlock', 'shop-kiprop', 'Padlock', '🔒', false, 'Tools & security', 'piece', 45000, 'img/items/shop-kiprop-padlock.webp', true),
  ('shop-kiprop-hammer', 'shop-kiprop', 'Hammer', '🔨', false, 'Tools & security', 'piece', 55000, 'img/items/shop-kiprop-hammer.webp', true),
  ('shop-akinyi-mangoes', 'shop-akinyi', 'Mangoes', '🥭', true, 'Fruits', '3 pieces', 10000, 'img/items/shop-akinyi-mangoes.webp', true),
  ('shop-akinyi-pawpaw', 'shop-akinyi', 'Pawpaw', '🍈', false, 'Fruits', 'piece', 8000, 'img/items/shop-akinyi-pawpaw.webp', true),
  ('shop-akinyi-pineapple', 'shop-akinyi', 'Pineapple', '🍍', false, 'Fruits', 'piece', 12000, 'img/items/shop-akinyi-pineapple.webp', true),
  ('shop-akinyi-watermelon', 'shop-akinyi', 'Watermelon', '🍉', false, 'Fruits', 'piece', 25000, 'img/items/shop-akinyi-watermelon.webp', true),
  ('shop-akinyi-oranges', 'shop-akinyi', 'Oranges', '🍊', false, 'Fruits', '4 pieces', 10000, 'img/items/shop-akinyi-oranges.webp', true)
) as v(slug, shop_slug, name, emoji, popular, section, unit, price_minor, image_url, in_stock)
join shops s on s.slug = v.shop_slug;

insert into riders (slug, kind, shop_id, name, phone, plate, online)
select v.slug, 'shop', s.id, v.name, v.phone, v.plate, v.online from (values
  ('rider-otieno', 'shop-wanjiku', 'Otieno', '0722000011', 'KMEA 123B', true),
  ('rider-kibet', 'shop-wanjiku', 'Kibet', '0722000012', 'KMEB 456C', true),
  ('rider-wafula', 'shop-baraka', 'Wafula', '0722000015', 'KMEF 654G', true),
  ('rider-juma', 'shop-chebet', 'Juma', '0722000014', 'KMED 321E', true),
  ('rider-cheruiyot', 'shop-kimani', 'Cheruiyot', '0722000016', 'KMEG 987H', true),
  ('rider-mutai', 'shop-kiprop', 'Mutai', '0722000013', 'KMEC 789D', false),
  ('rider-ouma', 'shop-akinyi', 'Ouma', '0722000017', 'KMEH 246J', false)
) as v(slug, shop_slug, name, phone, plate, online)
join shops s on s.slug = v.shop_slug;

-- Jirani pool riders (demo: marked as checked so they can take orders).
insert into riders (slug, kind, name, phone, plate, online, lat, lng, rating, verified_at) values
  ('pool-kiptoo', 'pool', 'Kiptoo', '0722000021', 'KMEJ 118K', true, 0.4851, 35.2955, 4.9, now()),
  ('pool-wekesa', 'pool', 'Wekesa', '0722000022', 'KMEK 275L', true, 0.5055, 35.278, 4.7, now()),
  ('pool-njeri', 'pool', 'Njeri', '0722000023', 'KMEL 390M', true, 0.477, 35.287, 4.8, now()),
  ('pool-rotich', 'pool', 'Rotich', '0722000024', 'KMEM 452N', true, 0.521, 35.299, 4.6, now());
