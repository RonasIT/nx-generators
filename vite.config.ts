import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  root: __dirname,
  cacheDir: './node_modules/.vite/.',

  plugins: [nxReadySignal()],

  // Uncomment this if you are using workers.
  // worker: {
  //  plugins: [ nxReadySignal() ],
  // },

  test: {
    globals: true,
    cache: { dir: './node_modules/.vitest' },
    environment: 'node',
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: { reportsDirectory: './coverage/nx-generators', provider: 'v8' },
  },
});
