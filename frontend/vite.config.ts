import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

for (const key of ['VITE_API_BASE_URL', 'VITE_BACKEND_PROXY_TARGET'] as const) {
  const val = process.env[key];
  if (val && /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0):8080\/?$/i.test(val.trim())) {
    delete process.env[key];
  }
}

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules')) {
            if (id.includes('three')) return 'three';
            if (id.includes('recharts')) return 'charts';
            if (id.includes('motion') || id.includes('gsap')) return 'motion';
            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('react-router') ||
              id.includes('@tanstack/react-query')
            ) {
              return 'react';
            }
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    hmr: false,
  },
});
