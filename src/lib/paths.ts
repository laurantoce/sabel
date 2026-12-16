import { resolve } from '$app/paths';

const base = resolve('/').replace(/\/$/, '');

/** Prepends the configured base path (e.g. `/sabel` on GitHub Pages) to an internal app path. */
export function appPath(path: string): string {
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}
