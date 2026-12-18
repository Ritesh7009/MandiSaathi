import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const isGenerateOnly = process.argv.some((arg) => arg === 'generate' || arg.startsWith('generate:'));

const sqlHost = process.env['SQL_HOST'] || (isGenerateOnly ? 'offline-generate-placeholder' : '');
const sqlDbName = process.env['SQL_DB_NAME'] || (isGenerateOnly ? 'mandisaathi' : '');
const user = process.env['SQL_ADMIN_USER'] || (isGenerateOnly ? 'postgres' : '');
const password = process.env['SQL_ADMIN_PASSWORD'] || (isGenerateOnly ? 'placeholder' : '');

if (!sqlHost) throw new Error('SQL_HOST must be set in environment variables.');
if (!sqlDbName) throw new Error('SQL_DB_NAME must be set in environment variables.');
if (!user) throw new Error('SQL_ADMIN_USER must be set in environment variables.');
if (!password) throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    user,
    password,
    database: sqlDbName,
    ssl: false,
  },
  verbose: true,
});
