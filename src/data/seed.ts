import type { Item, Rider, Shop } from '../types'

// Demo data set in Eldoret estates. Names, numbers and tills are made up.
// Replace with real shops when onboarding the pilot.

export const ESTATES = ['Elgon View', 'Kapsoya', 'Pioneer', 'Annex', 'Langas', 'West Indies', 'Kimumu']

export const seedShops: Shop[] = [
  {
    id: 'shop-wanjiku',
    name: "Mama Wanjiku's Mboga",
    owner: 'Wanjiku',
    category: 'mboga',
    tagline: 'Fresh greens picked every morning',
    estate: 'Elgon View',
    phone: '0712000001',
    mpesaTill: '5123401',
    deliveryFee: 50,
    minOrder: 100,
    prepMins: 8,
    distanceKm: 1.2,
    hours: '6:30am – 8:30pm',
    isOpen: true,
  },
  {
    id: 'shop-baraka',
    name: 'Baraka Butchery',
    owner: 'Baraka',
    category: 'butchery',
    tagline: 'Beef, goat and kienyeji chicken',
    estate: 'Elgon View',
    phone: '0712000004',
    mpesaTill: '5123404',
    deliveryFee: 60,
    minOrder: 300,
    prepMins: 12,
    distanceKm: 1.8,
    hours: '7am – 9pm',
    isOpen: true,
  },
  {
    id: 'shop-chebet',
    name: 'Chebet General Shop',
    owner: 'Chebet',
    category: 'general',
    tagline: 'Unga, milk, bread and daily needs',
    estate: 'Pioneer',
    phone: '0712000003',
    deliveryFee: 60,
    minOrder: 100,
    prepMins: 6,
    distanceKm: 2.1,
    hours: '6am – 10pm',
    isOpen: true,
  },
  {
    id: 'shop-kimani',
    name: 'Kimani Gas Point',
    owner: 'Kimani',
    category: 'gas',
    tagline: 'Gas refills and drinking water',
    estate: 'Kapsoya',
    phone: '0712000005',
    mpesaTill: '5123405',
    deliveryFee: 100,
    minOrder: 200,
    prepMins: 10,
    distanceKm: 2.6,
    hours: '7am – 8pm',
    isOpen: true,
  },
  {
    id: 'shop-kiprop',
    name: 'Kiprop Hardware',
    owner: 'Kiprop',
    category: 'hardware',
    tagline: 'Tools, plumbing, electricals and cement',
    estate: 'Kapsoya',
    phone: '0712000002',
    mpesaTill: '5123402',
    deliveryFee: 120,
    minOrder: 200,
    prepMins: 15,
    distanceKm: 3.4,
    hours: '8am – 6pm',
    isOpen: false,
  },
  {
    id: 'shop-akinyi',
    name: "Akinyi's Fruit Corner",
    owner: 'Akinyi',
    category: 'mboga',
    tagline: 'Sweet mangoes, bananas and pawpaw',
    estate: 'Annex',
    phone: '0712000006',
    mpesaTill: '5123406',
    deliveryFee: 70,
    minOrder: 100,
    prepMins: 7,
    distanceKm: 2.9,
    hours: '7am – 7pm',
    isOpen: false,
  },
]

const mk =
  (shopId: string) =>
  (section: string, name: string, unit: string, price: number, emoji: string, opts: { out?: boolean; popular?: boolean } = {}): Item => ({
    id: `${shopId}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    shopId,
    section,
    name,
    unit,
    price,
    emoji,
    inStock: !opts.out,
    popular: opts.popular,
  })

const w = mk('shop-wanjiku')
const b = mk('shop-baraka')
const c = mk('shop-chebet')
const g = mk('shop-kimani')
const h = mk('shop-kiprop')
const a = mk('shop-akinyi')

export const seedItems: Item[] = [
  w('Greens', 'Sukuma wiki', 'bunch', 20, '🥬', { popular: true }),
  w('Greens', 'Spinach', 'bunch', 30, '🥬'),
  w('Greens', 'Managu', 'bunch', 40, '🌿', { out: true }),
  w('Greens', 'Terere', 'bunch', 30, '🌿'),
  w('Greens', 'Dhania', 'bunch', 10, '🌱', { popular: true }),
  w('Vegetables', 'Tomatoes', 'kg', 120, '🍅', { popular: true }),
  w('Vegetables', 'Onions', 'kg', 140, '🧅', { popular: true }),
  w('Vegetables', 'Carrots', 'kg', 100, '🥕'),
  w('Vegetables', 'Cabbage', 'head', 60, '🥬'),
  w('Vegetables', 'Potatoes', '2kg', 160, '🥔'),
  w('Vegetables', 'Hoho', 'piece', 20, '🫑'),
  w('Fruits', 'Avocado', 'piece', 20, '🥑', { popular: true }),
  w('Fruits', 'Bananas', 'bunch of 6', 60, '🍌'),
  w('Fruits', 'Lemons', '3 pieces', 30, '🍋'),

  b('Beef', 'Beef (with bones)', 'kg', 650, '🥩', { popular: true }),
  b('Beef', 'Steak (boneless)', 'kg', 750, '🥩'),
  b('Beef', 'Minced beef', '500g', 400, '🍖'),
  b('Goat', 'Goat meat', 'kg', 800, '🍖', { popular: true }),
  b('Chicken', 'Kienyeji chicken', 'whole', 1200, '🍗'),
  b('Chicken', 'Broiler chicken', 'whole', 750, '🍗', { out: true }),
  b('Extras', 'Matumbo', 'kg', 400, '🍲'),

  c('Flour & grains', 'Maize flour', '2kg', 180, '🌽', { popular: true }),
  c('Flour & grains', 'Wheat flour', '2kg', 190, '🌾'),
  c('Flour & grains', 'Rice (pishori)', 'kg', 220, '🍚'),
  c('Dairy & bread', 'Milk', '500ml', 65, '🥛', { popular: true }),
  c('Dairy & bread', 'Bread', '400g', 70, '🍞', { popular: true }),
  c('Dairy & bread', 'Eggs', 'tray of 30', 450, '🥚'),
  c('Kitchen', 'Sugar', 'kg', 190, '🍬'),
  c('Kitchen', 'Cooking oil', '1L', 360, '🫗'),
  c('Kitchen', 'Tea leaves', '250g', 120, '🍵'),
  c('Household', 'Bar soap', 'piece', 90, '🧼'),
  c('Household', 'Matchbox', '10 pack', 50, '🔥'),

  g('Gas refill', '6kg gas refill', 'cylinder', 1100, '🔥', { popular: true }),
  g('Gas refill', '13kg gas refill', 'cylinder', 2650, '🔥', { popular: true }),
  g('Water', 'Drinking water', '20L', 250, '💧'),
  g('Water', 'Drinking water', '5L', 100, '💧'),
  g('Accessories', 'Gas regulator', 'piece', 950, '🔧'),
  g('Accessories', 'Gas burner', 'piece', 650, '🍳', { out: true }),

  h('Building', 'Cement', '50kg bag', 780, '🧱', { popular: true }),
  h('Building', 'Nails 3"', 'kg', 250, '📌'),
  h('Electrical', 'LED bulb', 'piece', 150, '💡', { popular: true }),
  h('Electrical', 'Extension cable', '4-way', 850, '🔌'),
  h('Plumbing', 'PVC pipe ½"', 'piece', 380, '🔩', { out: true }),
  h('Plumbing', 'Tap', 'piece', 450, '🚰'),
  h('Tools & security', 'Padlock', 'piece', 450, '🔒'),
  h('Tools & security', 'Hammer', 'piece', 550, '🔨'),

  a('Fruits', 'Mangoes', '3 pieces', 100, '🥭', { popular: true }),
  a('Fruits', 'Pawpaw', 'piece', 80, '🍈'),
  a('Fruits', 'Pineapple', 'piece', 120, '🍍'),
  a('Fruits', 'Watermelon', 'piece', 250, '🍉'),
  a('Fruits', 'Oranges', '4 pieces', 100, '🍊'),
]

export const seedRiders: Rider[] = [
  { id: 'rider-otieno', shopId: 'shop-wanjiku', name: 'Otieno', phone: '0722000011', plate: 'KMEA 123B', online: true },
  { id: 'rider-kibet', shopId: 'shop-wanjiku', name: 'Kibet', phone: '0722000012', plate: 'KMEB 456C', online: true },
  { id: 'rider-wafula', shopId: 'shop-baraka', name: 'Wafula', phone: '0722000015', plate: 'KMEF 654G', online: true },
  { id: 'rider-juma', shopId: 'shop-chebet', name: 'Juma', phone: '0722000014', plate: 'KMED 321E', online: true },
  { id: 'rider-cheruiyot', shopId: 'shop-kimani', name: 'Cheruiyot', phone: '0722000016', plate: 'KMEG 987H', online: true },
  { id: 'rider-mutai', shopId: 'shop-kiprop', name: 'Mutai', phone: '0722000013', plate: 'KMEC 789D', online: false },
  { id: 'rider-ouma', shopId: 'shop-akinyi', name: 'Ouma', phone: '0722000017', plate: 'KMEH 246J', online: false },
]
