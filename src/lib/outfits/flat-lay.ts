/** Where each piece lies, by how many there are: [left, top, width, height, tilt] in %/deg. */
export const SPOTS: Record<number, number[][]> = {
  1: [[15, 8, 70, 84, 0]],
  2: [
    [4, 8, 52, 76, -4],
    [46, 18, 50, 76, 4]
  ],
  3: [
    [3, 4, 54, 64, -5],
    [57, 5, 40, 40, 4],
    [44, 38, 46, 60, 2]
  ],
  4: [
    [3, 3, 52, 56, -4],
    [56, 6, 40, 62, 4],
    [8, 55, 42, 43, 3],
    [54, 66, 40, 31, -3]
  ],
  5: [
    [2, 2, 48, 54, -4],
    [52, 3, 36, 58, 4],
    [4, 56, 36, 41, 3],
    [40, 62, 32, 35, -3],
    [72, 56, 26, 34, 5]
  ]
};

const ORDER = ['outerwear', 'dress', 'top', 'activewear', 'bottom', 'shoes', 'accessory'];

/** Outer layers first, then dresses and tops, bottoms, shoes and accessories last. */
export function layOrder<T extends { category: string }>(pieces: T[]): T[] {
  const rank = (p: T) => ORDER.indexOf(p.category) + 1 || ORDER.length + 1;
  return [...pieces].sort((a, b) => rank(a) - rank(b));
}

/** The overlapping layout, only when every piece is a cut-out and there is a layout for the
 *  count; anything else gets a tidy grid. */
export function layoutFor(count: number, allCutOut: boolean): number[][] | undefined {
  return allCutOut ? SPOTS[count] : undefined;
}
