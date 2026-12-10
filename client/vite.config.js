import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
