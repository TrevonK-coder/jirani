import type { Item, Rider, Shop } from '../types'

// Demo data set in Eldoret estates. Replace with real shops when onboarding.

export const seedShops: Shop[] = [
  {
    id: 'shop-wanjiku',
    name: "Mama Wanjiku's Mboga",
    owner: 'Wanjiku',
    category: 'mboga',
    estate: 'Elgon View',
    phone: '0712000001',
    mpesaTill: '5123401',
    deliveryFee: 50,
    isOpen: true,
  },
  {
    id: 'shop-kiprop',
    name: 'Kiprop Hardware',
    owner: 'Kiprop',
    category: 'hardware',
    estate: 'Kapsoya',
    phone: '0712000002',
    mpesaTill: '5123402',
    deliveryFee: 100,
    isOpen: true,
  },
  {
    id: 'shop-chebet',
    name: 'Chebet General Shop',
    owner: 'Chebet',
    category: 'general',
    estate: 'Pioneer',
    phone: '0712000003',
    deliveryFee: 60,
    isOpen: true,
  },
]

const i = (shopId: string, id: string, name: string, unit: string, price: number, inStock = true): Item => ({
  id: `${shopId}-${id}`,
  shopId,
  name,
  unit,
  price,
  inStock,
})

export const seedItems: Item[] = [
  i('shop-wanjiku', 'sukuma', 'Sukuma wiki', 'bunch', 20),
  i('shop-wanjiku', 'spinach', 'Spinach', 'bunch', 30),
  i('shop-wanjiku', 'tomato', 'Tomatoes', 'kg', 120),
  i('shop-wanjiku', 'onion', 'Onions', 'kg', 140),
  i('shop-wanjiku', 'managu', 'Managu', 'bunch', 40, false),
  i('shop-wanjiku', 'avocado', 'Avocado', 'piece', 20),
  i('shop-wanjiku', 'dhania', 'Dhania', 'bunch', 10),

  i('shop-kiprop', 'nails', 'Nails 3"', 'kg', 250),
  i('shop-kiprop', 'cement', 'Cement', '50kg bag', 780),
  i('shop-kiprop', 'bulb', 'LED bulb', 'piece', 150),
  i('shop-kiprop', 'padlock', 'Padlock', 'piece', 450),
  i('shop-kiprop', 'pipe', 'PVC pipe ½"', 'piece', 380, false),

  i('shop-chebet', 'unga', 'Maize flour', '2kg pack', 180),
  i('shop-chebet', 'milk', 'Milk', '500ml', 65),
  i('shop-chebet', 'bread', 'Bread', '400g', 70),
  i('shop-chebet', 'sugar', 'Sugar', 'kg', 190),
  i('shop-chebet', 'matches', 'Matchbox', 'piece', 5),
]

export const seedRiders: Rider[] = [
  { id: 'rider-otieno', shopId: 'shop-wanjiku', name: 'Otieno', phone: '0722000011', plate: 'KMEA 123B' },
  { id: 'rider-kibet', shopId: 'shop-wanjiku', name: 'Kibet', phone: '0722000012', plate: 'KMEB 456C' },
  { id: 'rider-mutai', shopId: 'shop-kiprop', name: 'Mutai', phone: '0722000013', plate: 'KMEC 789D' },
  { id: 'rider-juma', shopId: 'shop-chebet', name: 'Juma', phone: '0722000014', plate: 'KMED 321E' },
]
