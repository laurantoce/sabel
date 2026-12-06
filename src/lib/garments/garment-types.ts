export const GARMENT_TYPE_GROUPS = [
  {
    category: 'top',
    types: ['t-shirt', 'tank-top', 'shirt', 'polo', 'sweater', 'cardigan', 'sweatshirt']
  },
  { category: 'bottom', types: ['jeans', 'trousers', 'shorts', 'leggings', 'skirt'] },
  { category: 'outerwear', types: ['jacket', 'blazer', 'coat', 'puffer', 'trench'] },
  { category: 'dress', types: ['dress', 'jumpsuit'] },
  { category: 'shoes', types: ['sneakers', 'boots', 'loafers', 'sandals', 'pumps'] },
  { category: 'accessory', types: ['bag', 'belt', 'hat', 'scarf', 'glasses', 'jewelry'] },
  { category: 'underwear', types: ['underwear', 'socks'] },
  { category: 'swimwear', types: ['swimsuit'] },
  { category: 'other', types: ['other'] }
] as const;

export type GarmentType = (typeof GARMENT_TYPE_GROUPS)[number]['types'][number];

const garmentTypes = GARMENT_TYPE_GROUPS.flatMap(({ category, types }) =>
  types.map((type) => ({ category, type }))
);

/** Names the AI or older garments use for a listed type. */
const ALIASES: Record<string, GarmentType> = {
  hoodie: 'sweatshirt',
  'zip hoodie': 'sweatshirt',
  jumper: 'sweater',
  tee: 't-shirt',
  'long sleeve t-shirt': 't-shirt',
  'long-sleeve t-shirt': 't-shirt',
  longsleeve: 't-shirt',
  chinos: 'trousers',
  'ankle boots': 'boots'
};

export function findGarmentType(value: string | null) {
  const normalized = value?.trim().toLowerCase() ?? '';
  const type = ALIASES[normalized] ?? normalized;
  return garmentTypes.find((entry) => entry.type === type);
}

export function garmentTypeKey(type: GarmentType): `garmentType.${GarmentType}` {
  return `garmentType.${type}`;
}
