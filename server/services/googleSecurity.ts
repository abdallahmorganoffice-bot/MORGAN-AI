import fs from 'fs';
import path from 'path';

export interface VerifiedGoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
  phoneNumber?: string;
  phoneVerified?: boolean;
}

export type GoogleTokenVerifier = (accessToken: string) => Promise<VerifiedGoogleProfile>;

function readExpectedGoogleClientId(): string | undefined {
  if (process.env.GOOGLE_OAUTH_CLIENT_ID) return process.env.GOOGLE_OAUTH_CLIENT_ID;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { oAuthClientId?: string };
      return parsed.oAuthClientId;
    }
  } catch {
    // Ignore read error
  }
  return undefined;
}

export function normalizePhoneNumber(raw: string): string {
  const cleaned = String(raw || '').replace(/[^\d+]/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{6,14}$/.test(cleaned) ? cleaned : '';
  }
  return /^[1-9]\d{6,14}$/.test(cleaned) ? `+${cleaned}` : '';
}

export function maskPhoneNumber(phone?: string): string {
  if (!phone) return '';
  const clean = phone.trim();
  if (clean.length <= 4) return '****';
  return `${clean.slice(0, 3)}****${clean.slice(-3)}`;
}

export async function verifyGoogleAccessToken(accessToken: string): Promise<VerifiedGoogleProfile> {
  const token = String(accessToken || '').trim();
  if (!token || token.length < 20) {
    throw new Error('INVALID_GOOGLE_TOKEN');
  }

  // Verify token audience/validity via Google's official tokeninfo endpoint.
  const tokenInfoRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`,
  );
  if (!tokenInfoRes.ok) {
    throw new Error('GOOGLE_TOKEN_REJECTED');
  }
  const tokenInfo = (await tokenInfoRes.json()) as {
    aud?: string;
    azp?: string;
    expires_in?: string | number;
    email_verified?: string | boolean;
  };
  const expectedClientId = readExpectedGoogleClientId();
  if (expectedClientId && tokenInfo.aud && tokenInfo.aud !== expectedClientId && tokenInfo.azp !== expectedClientId) {
    throw new Error('GOOGLE_TOKEN_AUDIENCE_MISMATCH');
  }

  // Fetch verified user profile via Google UserInfo endpoint.
  const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!userInfoRes.ok) {
    throw new Error('GOOGLE_USERINFO_FAILED');
  }
  const info = (await userInfoRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  if (!info.sub || !info.email || info.email_verified !== true) {
    throw new Error('GOOGLE_EMAIL_NOT_VERIFIED');
  }

  // Optionally read verified linked phone number from Google People API (if user granted scope).
  let phoneNumber: string | undefined;
  let phoneVerified = false;
  try {
    const peopleRes = await fetch(
      'https://people.googleapis.com/v1/people/me?personFields=phoneNumbers',
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (peopleRes.ok) {
      const peopleData = (await peopleRes.json()) as {
        phoneNumbers?: Array<{ canonicalForm?: string; value?: string; metadata?: { verified?: boolean } }>;
      };
      const primary = peopleData.phoneNumbers?.[0];
      const normalized = normalizePhoneNumber(primary?.canonicalForm || primary?.value || '');
      if (normalized) {
        phoneNumber = normalized;
        phoneVerified = Boolean(primary?.metadata?.verified);
      }
    }
  } catch {
    // Non-fatal: phone scope is optional for basic Google sign-in.
  }

  return {
    sub: info.sub,
    email: info.email.toLowerCase(),
    emailVerified: true,
    name: (info.name || info.email.split('@')[0]).slice(0, 120),
    picture: info.picture,
    phoneNumber,
    phoneVerified,
  };
}

export function isSmsGatewayConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM_NUMBER,
  );
}
