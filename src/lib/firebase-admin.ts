import fs from 'node:fs';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

function loadFirebaseProjectId(): string | undefined {
  try {
    const raw = fs.readFileSync(new URL('../../firebase-applet-config.json', import.meta.url), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed.projectId;
    }
  } catch {
    // Optional when firebase-applet-config.json is absent in CI/unit tests
  }
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
    undefined
  );
}

const projectId = loadFirebaseProjectId();

let adminAuthInstance: Auth | null = null;
if (projectId) {
  const adminApp = getApps().length ? getApp() : initializeApp({ projectId });
  adminAuthInstance = getAuth(adminApp);
}

export const adminAuth = {
  async verifyIdToken(token: string) {
    if (!adminAuthInstance) {
      throw new Error('Firebase Auth project is not configured on this server.');
    }
    return adminAuthInstance.verifyIdToken(token);
  },
};
