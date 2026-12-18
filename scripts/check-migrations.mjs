import fs from 'node:fs';
import path from 'node:path';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'drizzle');

const DESTRUCTIVE_PATTERNS = [
  { label: 'DROP TABLE', regex: /\bDROP\s+TABLE\b/i },
  { label: 'DROP COLUMN', regex: /\bDROP\s+COLUMN\b/i },
  { label: 'TRUNCATE', regex: /\bTRUNCATE\b/i },
  { label: 'DELETE FROM', regex: /\bDELETE\s+FROM\b/i },
  { label: 'ALTER COLUMN TYPE', regex: /\bALTER\s+COLUMN\b[\s\S]{0,80}\bTYPE\b/i },
];

export function auditMigrationsDirectory(dir = MIGRATIONS_DIR) {
  if (!fs.existsSync(dir)) {
    throw new Error(`Migrations directory does not exist: ${dir}`);
  }
  const sqlFiles = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  if (sqlFiles.length === 0) {
    throw new Error('No generated SQL migration files found under drizzle/. Run `npm run db:generate`.');
  }

  const findings = [];
  for (const file of sqlFiles) {
    const content = fs.readFileSync(path.join(dir, file), 'utf8');
    const allowApproved = content.includes('-- APPROVED_DESTRUCTIVE_MIGRATION:');
    for (const pattern of DESTRUCTIVE_PATTERNS) {
      if (pattern.regex.test(content) && !allowApproved) {
        findings.push({ file, pattern: pattern.label });
      }
    }
  }

  return { sqlFiles, findings };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const { sqlFiles, findings } = auditMigrationsDirectory();
    if (findings.length > 0) {
      console.error('Destructive SQL statements detected without explicit approval marker:');
      for (const f of findings) {
        console.error(` - ${f.file}: ${f.pattern}`);
      }
      process.exit(1);
    }
    console.log(`Migration audit passed cleanly (${sqlFiles.length} SQL migration file(s) inspected, 0 unapproved destructive statements).`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
