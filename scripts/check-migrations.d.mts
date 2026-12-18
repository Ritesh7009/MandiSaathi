export function auditMigrationsDirectory(dir?: string): {
  sqlFiles: string[];
  findings: Array<{ file: string; pattern: string }>;
};
