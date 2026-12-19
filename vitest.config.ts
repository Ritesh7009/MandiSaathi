import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

const rootRequire = createRequire(path.resolve(import.meta.dirname, 'package.json'));
const frontendRequire = createRequire(path.resolve(import.meta.dirname, 'frontend/package.json'));

function resolvePkgDir(pkgName: string): string {
  for (const req of [frontendRequire, rootRequire]) {
    try {
      const pkgJson = req.resolve(`${pkgName}/package.json`);
      return path.dirname(pkgJson);
    } catch {
      // Try next workspace resolver
    }
  }
  const hoisted = path.resolve(import.meta.dirname, 'node_modules', pkgName);
  if (fs.existsSync(hoisted)) return hoisted;
  return path.resolve(import.meta.dirname, 'frontend/node_modules', pkgName);
}

const astryxDir = resolvePkgDir('@astryxdesign/core');
const phosphorDir = resolvePkgDir('@phosphor-icons/react');

export default defineConfig({
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router-dom'],
    alias: [
      { find: /^react$/, replacement: resolvePkgDir('react') },
      { find: /^react\/(.+)$/, replacement: `${resolvePkgDir('react')}/$1` },
      { find: /^react-dom$/, replacement: resolvePkgDir('react-dom') },
      { find: /^react-dom\/(.+)$/, replacement: `${resolvePkgDir('react-dom')}/$1` },
      { find: 'react-router-dom', replacement: resolvePkgDir('react-router-dom') },
      { find: '@tanstack/react-query', replacement: resolvePkgDir('@tanstack/react-query') },
      {
        find: '@phosphor-icons/react',
        replacement: path.join(phosphorDir, 'dist/index.es.js'),
      },
      {
        find: '@astryxdesign/core/astryx.css',
        replacement: path.join(astryxDir, 'dist/astryx.css'),
      },
      {
        find: /^@astryxdesign\/core\/([^/]+)$/,
        replacement: path.join(astryxDir, 'dist/$1/index.js'),
      },
      {
        find: '@astryxdesign/core',
        replacement: path.join(astryxDir, 'dist/index.js'),
      },
      { find: '@stylexjs/stylex', replacement: resolvePkgDir('@stylexjs/stylex') },
      { find: 'intl-messageformat', replacement: resolvePkgDir('intl-messageformat') },
      { find: 'recharts', replacement: resolvePkgDir('recharts') },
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
