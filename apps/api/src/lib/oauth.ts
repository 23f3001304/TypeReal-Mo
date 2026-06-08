import { Google } from 'arctic';
import { env, isGoogleConfigured } from '../env.js';

/**
 * Google OAuth client. Only constructed when all three env vars are present
 * so the API can boot for magic-link-only setups without Google credentials.
 */
export const google = isGoogleConfigured
  ? new Google(
      env.GOOGLE_CLIENT_ID!,
      env.GOOGLE_CLIENT_SECRET!,
      env.GOOGLE_REDIRECT_URI!,
    )
  : null;

/** Shape of the userinfo response we read from Google. */
export interface GoogleProfile {
  sub: string; // Google user id
  email: string;
  email_verified: boolean;
}

export async function fetchGoogleProfile(accessToken: string): Promise<GoogleProfile> {
  const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google userinfo failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as GoogleProfile;
}
