import type { Item, Rider, Shop } from '../types'

// Demo data set in Eldoret estates. Shop names, numbers and tills are made up;
// shop positions are real points on real Eldoret roads (snapped with OpenStreetMap
// routing data). Replace with real shops when onboarding the pilot.

export const seedShops: Shop[] = [
  {
    id: 'shop-wanjiku',
    name: "Mama Wanjiku's Mboga",
    owner: 'Wanjiku',
    category: 'mboga',
    tagline: 'Fresh greens picked every morning',
    estate: 'Elgon View',
    lat: 0.487311,
    lng: 35.272715,
    phone: '0712000001',
    mpesaTill: '5123401',
    deliveryFee: 50,
    minOrder: 100,
    prepMins: 8,
    distanceKm: 0,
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
    lat: 0.483886,
    lng: 35.276141,
    phone: '0712000004',
    mpesaTill: '5123404',
    deliveryFee: 60,
    minOrder: 300,
    prepMins: 12,
    distanceKm: 0,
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
    lat: 0.507156,
    lng: 35.270867,
    phone: '0712000003',
    deliveryFee: 60,
    minOrder: 100,
    prepMins: 6,
    distanceKm: 0,
    hours: '6am – 10pm',
    isOpen: true,
  },
  {
    id: 'shop-kimani',
    name: 'Kimani Gas Point',
    owner: 'Kimani',
    category: 'gas',
    tagline: 'Gas refills and drinking water',
    estate: 'Oasis',
    lat: 0.474771,
    lng: 35.294361,
    phone: '0712000005',
    mpesaTill: '5123405',
    deliveryFee: 100,
    minOrder: 200,
    prepMins: 10,
    distanceKm: 0,
    hours: '7am – 8pm',
    isOpen: true,
  },
  {
    id: 'shop-kiprop',
    name: 'Kiprop Hardware',
    owner: 'Kiprop',
    category: 'hardware',
    tagline: 'Tools, plumbing, electricals and cement',
    estate: 'Annex',
    lat: 0.478856,
    lng: 35.30592,
    phone: '0712000002',
    mpesaTill: '5123402',
    deliveryFee: 120,
    minOrder: 200,
    prepMins: 15,
    distanceKm: 0,
    hours: '8am – 6pm',
    isOpen: false,
  },
  {
    id: 'shop-akinyi',
    name: "Akinyi's Fruit Corner",
    owner: 'Akinyi',
    category: 'mboga',
    tagline: 'Sweet mangoes, bananas and pawpaw',
    estate: 'Kapsoya',
    lat: 0.523744,
    lng: 35.302223,
    phone: '0712000006',
    mpesaTill: '5123406',
    deliveryFee: 70,
    minOrder: 100,
    prepMins: 7,
    distanceKm: 0,
    hours: '7am – 7pm',
    isOpen: false,
  },
]

// Item ids that have a product photo at public/img/items/<id>.webp (Wikimedia Commons,
// free licences; credits in docs/PHOTO_CREDITS.md). Anything else falls back to its emoji.
const PHOTOS = new Set<string>([
  /*PHOTOS*/
])

/** Photo path for a seeded item id. Also covers items and order lines saved on this phone before photos existed. */
export const itemPhoto = (id: string) => (PHOTOS.has(id) ? `img/items/${id}.webp` : undefined)

const mk =
  (shopId: string) =>
  (section: string, name: string, unit: string, price: number, emoji: string, opts: { out?: boolean; popular?: boolean } = {}): Item => {
    const id = `${shopId}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
    return {
      id,
      shopId,
      section,
      name,
      unit,
      price,
      emoji,
      image: itemPhoto(id),
      inStock: !opts.out,
      popular: opts.popular,
    }
  }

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
