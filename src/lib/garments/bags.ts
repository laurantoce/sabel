import type { AppLanguage } from '#lib/i18n/language.ts';

/** A place name, given per language only where it differs. */
type Place = string | Record<AppLanguage, string>;

const italy = { en: 'Italy', it: 'Italia' };
const france = { en: 'France', it: 'Francia' };
const spain = { en: 'Spain', it: 'Spagna' };
const florence = { en: 'Florence', it: 'Firenze' };
const paris = { en: 'Paris', it: 'Parigi' };

const red = '#9c3b22';
const blue = '#2c4672';
const green = '#3b6046';
const plum = '#6d3a5c';

/** Founding place and year, verified facts only (sources in docs/bags/README.md): a city or
 *  year the sources disagree on is left out. The country is the maker's, not "made in".
 *  Long names or cities need the wider oval. */
const bagMakers = new Map<
  string,
  {
    city?: Place;
    country: Place;
    year?: number;
    seal: 'oval' | 'round';
    ink: string;
  }
>([
  ['balenciaga', { city: 'San Sebastián', country: spain, year: 1917, seal: 'oval', ink: blue }],
  [
    'borbonese',
    { city: { en: 'Turin', it: 'Torino' }, country: italy, year: 1910, seal: 'round', ink: plum }
  ],
  ['bottega veneta', { city: 'Vicenza', country: italy, year: 1966, seal: 'oval', ink: green }],
  ['braccialini', { city: florence, country: italy, year: 1954, seal: 'oval', ink: red }],
  ['carpisa', { city: { en: 'Naples', it: 'Napoli' }, country: italy, seal: 'round', ink: blue }],
  ['celine', { city: paris, country: france, year: 1945, seal: 'round', ink: plum }],
  ['chanel', { city: paris, country: france, year: 1910, seal: 'round', ink: blue }],
  ['coach', { city: 'New York', country: 'USA', year: 1941, seal: 'round', ink: blue }],
  ['coccinelle', { city: 'Sala Baganza', country: italy, year: 1978, seal: 'oval', ink: blue }],
  ['dior', { city: paris, country: france, seal: 'round', ink: red }],
  [
    'fendi',
    { city: { en: 'Rome', it: 'Roma' }, country: italy, year: 1925, seal: 'round', ink: plum }
  ],
  ['furla', { city: 'Bologna', country: italy, year: 1927, seal: 'round', ink: green }],
  ['gherardini', { city: florence, country: italy, year: 1885, seal: 'oval', ink: green }],
  ['gucci', { city: florence, country: italy, year: 1921, seal: 'round', ink: green }],
  ['guess', { city: 'Los Angeles', country: 'USA', year: 1981, seal: 'oval', ink: red }],
  ['hermès', { city: paris, country: france, year: 1837, seal: 'round', ink: red }],
  ['il bisonte', { city: florence, country: italy, year: 1970, seal: 'oval', ink: red }],
  ['kate spade', { country: 'USA', year: 1993, seal: 'oval', ink: green }],
  ['liu jo', { city: 'Carpi', country: italy, year: 1995, seal: 'oval', ink: plum }],
  ['longchamp', { city: paris, country: france, year: 1948, seal: 'round', ink: green }],
  ['louis vuitton', { city: paris, country: france, year: 1854, seal: 'oval', ink: red }],
  [
    'mario valentino',
    { city: { en: 'Naples', it: 'Napoli' }, country: italy, year: 1952, seal: 'oval', ink: plum }
  ],
  ['michael kors', { city: 'New York', country: 'USA', year: 1981, seal: 'oval', ink: plum }],
  ['o bag', { country: italy, year: 2009, seal: 'round', ink: red }],
  ['patrizia pepe', { city: florence, country: italy, year: 1993, seal: 'oval', ink: blue }],
  ['pinko', { city: 'Fidenza', country: italy, seal: 'round', ink: plum }],
  ['piquadro', { country: italy, year: 1987, seal: 'round', ink: blue }],
  [
    'prada',
    { city: { en: 'Milan', it: 'Milano' }, country: italy, year: 1913, seal: 'round', ink: blue }
  ],
  ['saint laurent', { city: paris, country: france, year: 1961, seal: 'oval', ink: plum }],
  ['salvatore ferragamo', { city: florence, country: italy, year: 1927, seal: 'oval', ink: red }],
  ['the bridge', { city: 'Scandicci', country: italy, year: 1969, seal: 'oval', ink: green }],
  ["tod's", { country: italy, seal: 'round', ink: green }],
  ['tory burch', { city: 'New York', country: 'USA', year: 2004, seal: 'round', ink: blue }],
  [
    'tramontano',
    { city: { en: 'Naples', it: 'Napoli' }, country: italy, year: 1865, seal: 'round', ink: red }
  ],
  ['twinset', { city: 'Carpi', country: italy, seal: 'round', ink: green }],
  // A bare "Valentino" stays unknown: it may be this maison or Mario Valentino.
  [
    'valentino garavani',
    { city: { en: 'Rome', it: 'Roma' }, country: italy, year: 1960, seal: 'oval', ink: red }
  ]
]);

/** Other ways the same maker gets typed. */
const brandAliases: Record<string, string> = {
  céline: 'celine',
  'christian dior': 'dior',
  ferragamo: 'salvatore ferragamo',
  'guess?': 'guess',
  hermes: 'hermès',
  "j.p. tod's": "tod's",
  'kate spade new york': 'kate spade',
  'liu·jo': 'liu jo',
  'liu-jo': 'liu jo',
  liujo: 'liu jo',
  lv: 'louis vuitton',
  'michael michael kors': 'michael kors',
  mk: 'michael kors',
  obag: 'o bag',
  'saint laurent paris': 'saint laurent',
  tods: "tod's",
  'twin set': 'twinset',
  'twin-set': 'twinset',
  'valentino bags': 'mario valentino',
  'valentino bags by mario valentino': 'mario valentino',
  'valentino by mario valentino': 'mario valentino',
  'yves saint laurent': 'saint laurent',
  ysl: 'saint laurent'
};

export function isBag(garment: { subType: string | null }): boolean {
  const type = garment.subType?.trim().toLowerCase() ?? '';
  return (
    /^(?:bags?|handbags?|bors[ae])(?:\s|$)/.test(type) ||
    /^(?:clutch|pochette|tote|(?:crossbody|shoulder|bucket|hobo|messenger|mini|evening)[ -]bags?)$/.test(
      type
    )
  );
}

export function bagBrandKey(brand: string | null): string {
  // Phone keyboards type a curly apostrophe.
  const key =
    brand?.normalize('NFKC').trim().replace(/\s+/g, ' ').replace(/’/g, "'").toLowerCase() ?? '';
  return brandAliases[key] ?? key;
}

export function bagMaker(key: string, language: AppLanguage) {
  const maker = bagMakers.get(key);
  if (!maker) return undefined;
  const name = (place: Place) => (typeof place === 'string' ? place : place[language]);
  return { ...maker, city: maker.city && name(maker.city), country: name(maker.country) };
}
