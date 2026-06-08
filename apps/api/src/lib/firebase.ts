import {
  cert,
  getApps,
  initializeApp,
  type App,
  type AppOptions,
} from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { existsSync, readFileSync } from 'node:fs';
import { env } from '../env.js';

let app: App | null = null;

export const isFirebaseConfigured = Boolean(env.FIREBASE_PROJECT_ID);

function readServiceAccountJson() {
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
    return env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
  }

  if (env.FIREBASE_SERVICE_ACCOUNT_B64?.trim()) {
    return Buffer.from(env.FIREBASE_SERVICE_ACCOUNT_B64.trim(), 'base64').toString('utf8');
  }

  if (!env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim()) {
    return null;
  }

  const rawPath = env.FIREBASE_SERVICE_ACCOUNT_PATH.trim();
  const candidatePaths = Array.from(new Set([rawPath, rawPath.replace(/\\/g, '/')]));
  const existingPath = candidatePaths.find((candidate) => existsSync(candidate));

  if (!existingPath) {
    throw new Error(
      'Firebase service account file was not found. In deployed environments, set FIREBASE_SERVICE_ACCOUNT_B64 or FIREBASE_SERVICE_ACCOUNT_JSON instead of FIREBASE_SERVICE_ACCOUNT_PATH.',
    );
  }

  return readFileSync(existingPath, 'utf8');
}

function firebaseApp() {
  if (app) return app;
  if (!env.FIREBASE_PROJECT_ID) {
    throw new Error('Firebase Auth is not configured');
  }

  const options: AppOptions = {
    projectId: env.FIREBASE_PROJECT_ID,
  };

  const serviceAccountJson = readServiceAccountJson();

  if (serviceAccountJson) {
    try {
      options.credential = cert(JSON.parse(serviceAccountJson));
    } catch {
      throw new Error('Firebase service account env value is not valid JSON.');
    }
  }

  app = getApps()[0] ?? initializeApp(options);
  return app;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  return getAuth(firebaseApp()).verifyIdToken(idToken);
}
