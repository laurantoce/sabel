import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.sabel',
  appName: 'Sabel',
  webDir: 'build',
  server: { androidScheme: 'https' },
  // Native HTTP for fetch: AI providers that do not allow browser origins (CORS) still answer.
  plugins: { CapacitorHttp: { enabled: true } }
};

export default config;
