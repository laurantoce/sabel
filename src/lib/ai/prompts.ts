// The prompts, ported from the old backend (`services/ai.py`). Garment ids are text now.
import type { Garment } from '#lib/garments/types.ts';
import { OCCASIONS, SEASONS } from '#lib/outfits/types.ts';

export const MAX_OUTFITS = 3;

/** Pieces worn out: the wardrobe and the ones being tried on, not home or gone. */
export const styled = (garments: Garment[]) =>
  garments.filter((g) => g.place === 'wardrobe' || g.place === 'trying');

const OUTFIT_ANALYSIS = `You are analyzing a photo of a person wearing a complete outfit.
The user's Sabel garment collection is listed below as JSON.
Identify which specific garments from Sabel are worn in this photo.
Match only garments you can identify with reasonable confidence based on category, color, and visual appearance.

Return ONLY a JSON object (no markdown, no prose):
{
  "matched_garment_ids": ["<id>", ...],
  "unmatched_descriptions": ["<brief description of any clearly visible worn item NOT found in Sabel>"]
}

If you cannot confidently match any garment, return empty matched_garment_ids.

Sabel garments:
`;

export const GARMENT_PHOTO = `Analyze this clothing item photo (may show the garment itself, its care label, or brand tag).
Extract all visible information and return ONLY a JSON object (no markdown, no prose):

{
  "name": "<only for a distinctive piece, e.g. a band or event tee: a short name like 'Pink Floyd tee' — else null; type, color and brand already describe ordinary pieces>",
  "category": "<the category the sub_type is listed under below, else one of: activewear, other>",
  "sub_type": "<exactly one type from the list below, the closest one — or null>",
  "brand": "<brand name if clearly visible — or null>",
  "color_name": "<closest match from: Black, Charcoal, Grey, White, Cream, Beige, Camel, Brown, Navy, Blue, Light Blue, Teal, Green, Olive, Burgundy, Red, Pink, Orange, Yellow, Purple>",
  "occasion": "<most fitting from: casual, work, formal, sport, beach, travel, lounge — or null>",
  "material": [{"material": "<one of: cotton, polyester, viscose, wool, elastane, nylon, linen, acrylic, silk, cashmere, modal, lyocell, denim, leather, suede, other>", "pct": <integer 0-100 or null if blend ratio unknown>}],
  "purchase_price": <numeric price if a price tag is clearly visible — or null>,
  "notes": "<brief notes on pattern, fit, or notable details — or null>"
}

Types by category:
- top: t-shirt, tank-top, shirt, polo, sweater, cardigan, sweatshirt
- bottom: jeans, trousers, shorts, leggings, skirt
- outerwear: jacket, blazer, coat, puffer, trench
- dress: dress, jumpsuit
- shoes: sneakers, boots, loafers, sandals, pumps
- accessory: bag, belt, hat, scarf, glasses, jewelry
- underwear: underwear, socks
- swimwear: swimsuit
A hoodie or zip hoodie is a sweatshirt; a long-sleeve tee is a t-shirt; a knit or jumper is a
sweater; chinos are trousers;
ankle boots are boots; elastane may be labelled spandex or Lycra; polyamide is nylon.

Use null for any field you cannot confidently determine. Do not invent data.`;

export interface Wearer {
  age: number | null;
  gender: string | null;
  skinTone: string | null;
}

/** Local date as YYYY-MM-DD. */
export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const materialsOf = (g: Garment) => g.material.map((m) => ({ material: m.name, pct: m.pct }));

/** The stylist prompt. Only styling-relevant attributes are sent: never the wearer's name. */
export function stylistPrompt(
  question: string,
  garments: Garment[],
  wearer: Wearer,
  today: Date
): string {
  const q = question.trim();
  const context = q ? `request=${q}` : 'any occasion';
  const profile = [
    wearer.age !== null ? `age=${wearer.age}` : '',
    wearer.gender ? `gender=${wearer.gender}` : '',
    wearer.skinTone ? `skin tone=${wearer.skinTone}` : ''
  ].filter(Boolean);
  const profileContext = profile.length
    ? `Wearer profile: ${profile.join(', ')}. Factor this into fit and color choices.\n`
    : '';
  const wardrobe = styled(garments).map((g) => ({
    id: g.id,
    name: g.name || null,
    category: g.category,
    color_name: g.colorName,
    brand: g.brand,
    occasion: g.occasion,
    material: materialsOf(g),
    sub_type: g.subType,
    owned: g.place !== 'trying'
  }));
  return `You are a personal stylist. The user's Sabel garment collection is listed below.
Suggest ${MAX_OUTFITS} outfit combination(s) for: ${context}.
Today is ${isoDate(today)}. Unless the request says otherwise, dress for this time of year.
${profileContext}Rules:
- Use only garment IDs that appear in the Sabel garment list.
- Each outfit must contain between 2 and 5 garments.
- Consider color harmony, occasion, season, and material compatibility.
- Some items have "owned": false — these are items the user is trying out (e.g. in a
  fitting room) and hasn't bought yet. Feel free to combine them with owned items so the
  user can judge the combination before deciding to buy.
- Return ONLY a JSON object with this exact shape (no markdown, no prose):
{
  "suggestions": [
    {
      "title": "<short outfit name>",
      "garment_ids": ["<id>", ...],
      "reasoning": "<1-2 sentences explaining the combination>",
      "season": "<one of: ${SEASONS.join(', ')}>",
      "occasion": "<one of: ${OCCASIONS.join(', ')}>"
    }
  ]
}

Sabel garments:
${JSON.stringify(wardrobe, null, 2)}`;
}

export function outfitPhotoPrompt(garments: Garment[]): string {
  const wardrobe = styled(garments).map((g) => ({
    id: g.id,
    name: g.name || null,
    category: g.category,
    color_name: g.colorName,
    brand: g.brand,
    sub_type: g.subType
  }));
  return OUTFIT_ANALYSIS + JSON.stringify(wardrobe, null, 2);
}
