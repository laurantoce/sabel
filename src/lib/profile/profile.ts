import { select, transaction } from '#lib/db/index.ts';

export interface Profile {
  name: string;
  age: number | null;
  gender: string | null;
  skinTone: string | null;
}

export const GENDERS = ['female', 'male', 'non_binary', 'prefer_not_to_say'] as const;
export const SKIN_TONES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const;

/** Monk Skin Tone Scale. */
export const SKIN_TONE_SWATCH: Record<(typeof SKIN_TONES)[number], string> = {
  '1': '#f6ede4',
  '2': '#f3e7db',
  '3': '#f7ead0',
  '4': '#eadaba',
  '5': '#d7bd96',
  '6': '#a07e56',
  '7': '#825c43',
  '8': '#604134',
  '9': '#3a312a',
  '10': '#292420'
};

/** Up to two initials of a name, "?" when there is none. */
export function initials(name: string): string {
  return (
    name
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || '?'
  );
}

/** A whole age from 0 to 150, or null when empty; undefined when it is not valid. */
export function parseAge(text: string): number | null | undefined {
  const value = text.trim();
  if (value === '') return null;
  const age = Number(value);
  return Number.isInteger(age) && age >= 0 && age <= 150 ? age : undefined;
}

export async function loadProfile(): Promise<Profile> {
  const rows = await select<{ key: string; value: string | null }>(
    'SELECT key, value FROM settings'
  );
  const get = (key: string) => rows.find((r) => r.key === key)?.value || null;
  const age = get('age');
  return {
    name: get('name') ?? '',
    age: age === null || Number.isNaN(Number(age)) ? null : Number(age),
    gender: get('gender'),
    skinTone: get('skinTone')
  };
}

export async function saveProfile(profile: Profile): Promise<void> {
  const values: Record<string, string | null> = {
    name: profile.name.trim() || null,
    age: profile.age === null ? null : String(profile.age),
    gender: profile.gender,
    skinTone: profile.skinTone
  };
  const stamp = new Date().toISOString();
  await transaction(async (tx) => {
    for (const [key, value] of Object.entries(values)) {
      await tx.exec(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        [key, value, stamp]
      );
    }
  });
}
