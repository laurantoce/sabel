import { redirect } from '@sveltejs/kit';
import { appPath } from '#lib/paths.ts';

// The app opens on the wardrobe.
export const load = () => redirect(307, appPath('/wardrobe'));
