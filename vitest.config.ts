import path from 'node:path';
import { defineConfig } from 'vitest/config';

const frontendModules = path.resolve(import.meta.dirname, 'frontend/node_modules');

export default defineConfig({
  resolve: {
    alias: [
      { find: 'react', replacement: path.join(frontendModules, 'react') },
      { find: 'react-dom', replacement: path.join(frontendModules, 'react-dom') },
      { find: 'react-router-dom', replacement: path.join(frontendModules, 'react-router-dom') },
      { find: '@tanstack/react-query', replacement: path.join(frontendModules, '@tanstack/react-query') },
      {
        find: '@phosphor-icons/react',
        replacement: path.join(frontendModules, '@phosphor-icons/react/dist/index.es.js'),
      },
      {
        find: '@astryxdesign/core/astryx.css',
        replacement: path.join(frontendModules, '@astryxdesign/core/dist/astryx.css'),
      },
      {
        find: /^@astryxdesign\/core\/([^/]+)$/,
        replacement: path.join(frontendModules, '@astryxdesign/core/dist/$1/index.js'),
      },
      {
        find: '@astryxdesign/core',
        replacement: path.join(frontendModules, '@astryxdesign/core/dist/index.js'),
      },
      { find: '@stylexjs/stylex', replacement: path.join(frontendModules, '@stylexjs/stylex') },
      { find: 'intl-messageformat', replacement: path.join(frontendModules, 'intl-messageformat') },
      { find: 'recharts', replacement: path.join(frontendModules, 'recharts') },
    ],
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 15000,
  },
});
