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
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router', 'react-router-dom'],
  },
  optimizeDeps: {
    entries: ['index.html', 'src/main.tsx'],
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-router-dom',
      '@tanstack/react-query',
      '@phosphor-icons/react',
      '@gsap/react',
      'gsap',
      'gsap/ScrollTrigger',
      'motion/react',
      'clsx',
      'tailwind-merge',
      'firebase/app',
      'firebase/auth',
      'recharts',
      'three',
      'lottie-web/build/player/lottie_light',
      '@astryxdesign/core/Badge',
      '@astryxdesign/core/Banner',
      '@astryxdesign/core/BottomSheet',
      '@astryxdesign/core/Button',
      '@astryxdesign/core/Card',
      '@astryxdesign/core/ClickableCard',
      '@astryxdesign/core/Collapsible',
      '@astryxdesign/core/CommandPalette',
      '@astryxdesign/core/Dialog',
      '@astryxdesign/core/Divider',
      '@astryxdesign/core/EmptyState',
      '@astryxdesign/core/Link',
      '@astryxdesign/core/SegmentedControl',
      '@astryxdesign/core/Selector',
      '@astryxdesign/core/Stepper',
      '@astryxdesign/core/Table',
      '@astryxdesign/core/TextArea',
      '@astryxdesign/core/TextInput',
      '@astryxdesign/core/Toast',
      '@astryxdesign/core/Typeahead',
      '@astryxdesign/core/hooks',
      '@astryxdesign/core/theme',
    ],
  },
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
