import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Tests: `npm test`. jsdom is a pretend browser, so components can be rendered without one.
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    css: false,
    // The default 5 s is too short for the sign-up form tests on a slow computer.
    testTimeout: 30000,
  },
  server: {
    port: 5173,
    proxy: {
      // The browser only talks to this dev server. Anything starting with /api is forwarded
      // to the Express API, so the page and the API look like ONE origin: cookies just work
      // and no CORS rules are involved. The React code uses relative URLs like /api/readings.
      '/api': 'http://localhost:4000',
    },
  },
});
