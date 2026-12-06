/** "8 months", "2 years" (or "2.5 years" when precise), in the given language. */
export function formatDuration(days: number, language: string, precise = true): string {
  const years = days / 365;
  const [value, unit] =
    days < 31
      ? [Math.max(1, Math.round(days)), 'day']
      : days < 730
        ? [Math.round(days / 30.4), 'month']
        : [precise ? Math.round(years * 10) / 10 : Math.round(years), 'year'];
  return new Intl.NumberFormat(language, { style: 'unit', unit, unitDisplay: 'long' }).format(
    value
  );
}
