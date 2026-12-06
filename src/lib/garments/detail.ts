import type { AppLanguage } from '#lib/i18n/language.ts';
import type { TranslationKey } from '#lib/i18n/translations.ts';
import { findGarmentType, garmentTypeKey } from './garment-types.ts';
import type { Garment } from './types.ts';

type Translate = (key: TranslationKey) => string;

/** The type's own word ("T-shirt"), or what was typed when it is not a listed type. */
export function typeLabel(g: Pick<Garment, 'subType'>, translate: Translate): string {
  const type = findGarmentType(g.subType);
  return type ? translate(garmentTypeKey(type.type)) : (g.subType ?? '');
}

/** Like a sewn-in label: the own name, else the brand, else what the piece is. */
export function tagTitle(g: Garment, translate: Translate): string {
  return (
    g.name.trim() ||
    g.brand?.trim() ||
    typeLabel(g, translate) ||
    translate(`category.${g.category}` as TranslationKey)
  );
}

/** "trying on", "home", or "left March 2026 · sold" for a gone piece. */
export function placeLabel(g: Garment, translate: Translate, language: AppLanguage): string {
  if (g.place === 'wardrobe') return '';
  if (g.place !== 'gone') return translate(`place.${g.place}`);
  const parts = [translate('past.left')];
  if (g.goneOn) {
    parts.push(
      new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(g.goneOn)
      )
    );
  }
  const how = g.goneHow ? ` · ${translate(`goneHow.${g.goneHow}`)}` : '';
  return parts.join(' ') + how;
}

/** Under the title; without an own name the title already carries the brand. */
export function subtitle(g: Garment, translate: Translate, language: AppLanguage): string {
  return [g.name.trim() ? g.brand : null, placeLabel(g, translate, language)]
    .filter(Boolean)
    .join(' · ');
}

/** A material's translated name, or as typed when it has no translation. */
export function materialLabel(name: string, translate: Translate): string {
  const key = `material.${name}` as TranslationKey;
  const label = translate(key);
  return label === key ? name : label;
}
