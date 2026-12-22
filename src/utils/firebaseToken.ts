import crypto from 'crypto';

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 3600;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3600;
}

export async function fetchFirebasePublicCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() < certCache.expiresAt) {
    return certCache.certs;
  }

  const res = await fetch(FIREBASE_CERTS_URL, {
    headers: { 'User-Agent': 'MonolithAudioPlayer/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status}).`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const maxAge = parseMaxAgeSeconds(res.headers.get('cache-control'));
  certCache = {
    certs,
    expiresAt: Date.now() + maxAge * 1000,
  };
  return certs;
}

function decodeJwtSegment<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const json = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(json) as T;
}

export async function verifyFirebaseIdTokenWithCerts(
  idToken: string,
  expectedProjectId: string,
  certs: Record<string, string>,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<VerifiedFirebaseUser> {
  if (typeof idToken !== 'string' || !idToken.trim()) {
    throw new Error('Missing Firebase ID token.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeJwtSegment<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256') {
    throw new Error('Unsupported Firebase token algorithm.');
  }
  if (!header.kid || typeof certs[header.kid] !== 'string') {
    throw new Error('Unknown Firebase signing key ID.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const sigBuf = Buffer.from(sigB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const validSig = verifier.verify(certs[header.kid], sigBuf);
  if (!validSig) {
    throw new Error('Invalid Firebase token signature.');
  }

  const payload = decodeJwtSegment<{
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  }>(payloadB64);

  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (payload.iss !== expectedIssuer) {
    throw new Error('Invalid Firebase token issuer.');
  }
  if (payload.aud !== expectedProjectId) {
    throw new Error('Invalid Firebase token audience.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    throw new Error('Invalid Firebase subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Firebase token issued-at timestamp is invalid.');
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    throw new Error('Firebase token auth_time is invalid.');
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!email) {
    throw new Error('Google account email missing from Firebase token.');
  }

  return {
    uid: payload.sub,
    email,
    emailVerified: Boolean(payload.email_verified),
    name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : null,
    picture: typeof payload.picture === 'string' && payload.picture.trim() ? payload.picture.trim() : null,
  };
}

export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string
): Promise<VerifiedFirebaseUser> {
  const certs = await fetchFirebasePublicCerts();
  try {
    return await verifyFirebaseIdTokenWithCerts(idToken, expectedProjectId, certs);
  } catch (err) {
    // Retry once after busting cert cache in case Google rotated signing keys
    if (err instanceof Error && err.message.includes('Unknown Firebase signing key ID')) {
      certCache = null;
      const freshCerts = await fetchFirebasePublicCerts();
      return verifyFirebaseIdTokenWithCerts(idToken, expectedProjectId, freshCerts);
    }
    throw err;
  }
}
