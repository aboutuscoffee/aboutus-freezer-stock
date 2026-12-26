import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: '/aboutus-freezer-stock/',
  server: { port: 5186 },
  // お試し版（npm run demo）では、サーバーにつなぐ db.js を見本データの demoDb.js に差し替える
  resolve: {
    alias:
      mode === 'demo'
        ? [{ find: /^\.\/(lib\/)?db$/, replacement: fileURLToPath(new URL('./src/lib/demoDb.js', import.meta.url)) }]
        : [],
  },
}));
