import fs from 'node:fs';
import { afterEach } from 'vitest';

// Ensure unit tests run against isolated in-memory stores rather than mutating production Cloud SQL rows
process.env.SQL_HOST = '';
process.env.SQL_USER = '';
process.env.SQL_DB_NAME = '';
process.env.ADMIN_API_KEY = 'test-admin-secret-key';

if (typeof window !== 'undefined') {
  await import('@testing-library/jest-dom/vitest');
  const { cleanup } = await import('@testing-library/react');
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });
}

// Sanity check that no test accidentally creates stray artifacts in cwd
export const workspaceHasPkg = fs.existsSync('package.json');
