import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyFirebaseIdTokenWithCerts } from './firebaseToken';

const PROJECT_ID = 'monolith-music-player-912b0';

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function createSignedJwt(
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject,
  kid = 'test-kid-1',
  alg = 'RS256'
): string {
  const header = base64Url(JSON.stringify({ alg, typ: 'JWT', kid }));
  const body = base64Url(JSON.stringify(payload));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${body}`);
  signer.end();
  const signature = base64Url(signer.sign(privateKey));
  return `${header}.${body}.${signature}`;
}

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const certs = { 'test-kid-1': publicPem };

test('verifies a valid Firebase Google ID token', async () => {
  const now = 1_765_000_000;
  const token = createSignedJwt(
    {
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      sub: 'uid-charl-123',
      iat: now - 30,
      auth_time: now - 30,
      exp: now + 3600,
      email: 'charltoncarlosjoseph@gmail.com',
      email_verified: true,
      name: 'Charlton Carlos',
      picture: 'https://lh3.googleusercontent.com/a/example',
    },
    privateKey
  );

  const user = await verifyFirebaseIdTokenWithCerts(token, PROJECT_ID, certs, now);
  assert.equal(user.uid, 'uid-charl-123');
  assert.equal(user.email, 'charltoncarlosjoseph@gmail.com');
  assert.equal(user.emailVerified, true);
  assert.equal(user.name, 'Charlton Carlos');
});

test('rejects expired Firebase ID tokens', async () => {
  const now = 1_765_000_000;
  const token = createSignedJwt(
    {
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      sub: 'uid-charl-123',
      iat: now - 7200,
      exp: now - 10,
      email: 'charltoncarlosjoseph@gmail.com',
    },
    privateKey
  );

  await assert.rejects(
    () => verifyFirebaseIdTokenWithCerts(token, PROJECT_ID, certs, now),
    /expired/i
  );
});

test('rejects wrong audience or issuer tokens', async () => {
  const now = 1_765_000_000;
  const token = createSignedJwt(
    {
      iss: 'https://securetoken.google.com/other-project',
      aud: 'other-project',
      sub: 'uid-charl-123',
      iat: now - 10,
      exp: now + 3600,
      email: 'charltoncarlosjoseph@gmail.com',
    },
    privateKey
  );

  await assert.rejects(
    () => verifyFirebaseIdTokenWithCerts(token, PROJECT_ID, certs, now),
    /issuer/i
  );
});

test('rejects tampered token payload', async () => {
  const now = 1_765_000_000;
  const token = createSignedJwt(
    {
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      sub: 'uid-charl-123',
      iat: now - 10,
      exp: now + 3600,
      email: 'charltoncarlosjoseph@gmail.com',
    },
    privateKey
  );
  const [h, , s] = token.split('.');
  const forgedPayload = base64Url(
    JSON.stringify({
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      sub: 'uid-admin',
      iat: now - 10,
      exp: now + 3600,
      email: 'attacker@gmail.com',
    })
  );

  await assert.rejects(
    () => verifyFirebaseIdTokenWithCerts(`${h}.${forgedPayload}.${s}`, PROJECT_ID, certs, now),
    /signature/i
  );
});
