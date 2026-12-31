import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Tauri usa un puerto fijo en loopback y no quiere que Vite limpie la consola.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    host: '127.0.0.1',
    port: 1420,
    strictPort: true,
  },
  build: {
    target: 'chrome120',
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
