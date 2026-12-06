export const THEMES = [
  { value: 'system', label: 'appearance.system' },
  { value: 'light', label: 'appearance.light' },
  { value: 'dark', label: 'appearance.dark' }
] as const;
export const ACCENTS = [
  { value: 'terracotta', label: 'appearance.terracotta' },
  { value: 'sage', label: 'appearance.sage' },
  { value: 'blue', label: 'appearance.blue' },
  { value: 'plum', label: 'appearance.plum' }
] as const;

export type Theme = (typeof THEMES)[number]['value'];
export type Accent = (typeof ACCENTS)[number]['value'];

const STORAGE_KEY = 'sabel.appearance';

function read(): { theme: Theme; accent: Accent } {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return {
      theme: THEMES.find((o) => o.value === saved?.theme)?.value ?? 'system',
      accent: ACCENTS.find((o) => o.value === saved?.accent)?.value ?? 'terracotta'
    };
  } catch {
    return { theme: 'system', accent: 'terracotta' };
  }
}

/** The chosen theme and accent. Saved on the device only, like the language. */
export const appearance = $state(read());

function apply(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = appearance.theme;
  document.documentElement.dataset.accent = appearance.accent;
}
apply();

function update(): void {
  apply();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // not persisted; still applies for this session
  }
}

export function setTheme(theme: Theme): void {
  appearance.theme = theme;
  update();
}

export function setAccent(accent: Accent): void {
  appearance.accent = accent;
  update();
}
