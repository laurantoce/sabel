import { defaultClientConditions } from 'vite';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

const { version } = JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string };
const basePath = process.env.BASE_PATH;
const base: '' | `/${string}` = basePath?.startsWith('/') ? (basePath as `/${string}`) : '';

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    tailwindcss(),
    sveltekit({
      compilerOptions: {
        // Force runes mode for the project, except for libraries. Can be removed in svelte 6.
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes('node_modules') ? undefined : true
      },
      adapter: adapter({ fallback: 'index.html' }),
      paths: { base },
      // Registered by hand (src/lib/updates/web.ts): the Android app must not register it.
      serviceWorker: { register: false }
    })
  ],
  // sqlite-wasm locates its .wasm via import.meta.url; pre-bundling would break that.
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  // onnxruntime-web (cut-out) must not copy its 14 MB .wasm into the build: it is downloaded on
  // first use instead (src/lib/cutout/config.ts).
  resolve: { conditions: [...defaultClientConditions, 'onnxruntime-web-use-extern-wasm'] },
  worker: { format: 'es' },
  test: {
    expect: { requireAssertions: true },
    projects: [
      {
        extends: './vite.config.ts',
        test: {
          name: 'server',
          environment: 'node',
          include: ['src/**/*.{test,spec}.{js,ts}'],
          exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
        }
      }
    ]
  }
});
