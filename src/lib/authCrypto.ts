/**
 * Secure salted SHA-256 password hashing & username normalization helpers
 * using Web Crypto API (no plaintext password storage in Firestore).
 */

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await window.crypto.subtle.digest('SHA-256', data);
  return toHex(new Uint8Array(digest));
}

export async function hashPassword(password: string): Promise<string> {
  const saltBytes = new Uint8Array(12);
  window.crypto.getRandomValues(saltBytes);
  const salt = toHex(saltBytes);
  const hash = await sha256Hex(`${salt}:${password}`);
  return `s256:${salt}:${hash}`;
}

export async function verifyPassword(password: string, storedHash?: string): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.startsWith('s256:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expected] = parts;
    const actual = await sha256Hex(`${salt}:${password}`);
    return actual === expected;
  }
  return false;
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._@-]/g, '');
}

/**
 * Converts a bare username into a deterministic Firebase Auth email identifier.
 * If the user already typed a full email address, returns it lowercase as-is.
 */
export function usernameToAuthEmail(usernameOrEmail: string): string {
  const clean = normalizeUsername(usernameOrEmail);
  if (!clean) return '';
  if (clean.includes('@')) return clean;
  return `${clean}@rfdretail.app`;
}
