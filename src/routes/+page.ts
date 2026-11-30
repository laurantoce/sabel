import { redirect } from '@sveltejs/kit';

// The app opens on the wardrobe.
export const load = () => redirect(307, '/wardrobe');
