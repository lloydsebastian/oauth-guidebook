import { cookies } from 'next/headers';

export const SESSION_COOKIE_NAME = 'og_session';

function getRawSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.DATABASE_URL ||
    process.env.GEMINI_API_KEY ||
    'oauth-guidebook-local-dev-secret'
  );
}

async function getHmacKey(): Promise<CryptoKey> {
  const enc = new TextEncoder().encode(getRawSecret());
  const hash = await globalThis.crypto.subtle.digest('SHA-256', enc);
  return globalThis.crypto.subtle.importKey(
    'raw',
    hash,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

export async function signSessionId(sessionId: string): Promise<string> {
  const key = await getHmacKey();
  const sigBuf = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(sessionId)
  );
  return `${sessionId}.${toBase64Url(new Uint8Array(sigBuf))}`;
}

export async function verifySessionCookie(
  rawValue: string | undefined
): Promise<string | null> {
  if (!rawValue) return null;
  const parts = rawValue.split('.');
  if (parts.length !== 2) return null;
  const [sessionId, sig] = parts;
  if (!sessionId || !sig) return null;

  const sigBytes = fromBase64Url(sig);
  if (!sigBytes) return null;

  const key = await getHmacKey();
  const valid = await globalThis.crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes.buffer as ArrayBuffer,
    new TextEncoder().encode(sessionId)
  );
  return valid ? sessionId : null;
}

export function createSessionId(): string {
  return globalThis.crypto.randomUUID();
}

export async function getSessionIdFromCookies(): Promise<string | null> {
  const store = await cookies();
  return verifySessionCookie(store.get(SESSION_COOKIE_NAME)?.value);
}
