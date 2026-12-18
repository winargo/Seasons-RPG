import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const hashed = (password: string, salt: Buffer): Promise<Buffer> =>
  new Promise((ok, fail) => scrypt(password.normalize('NFKC'), salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? fail(e) : ok(key))));

/** Passwords are kept as a slow salted hash, never as themselves. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `s1$${salt.toString('base64url')}$${(await hashed(password, salt)).toString('base64url')}`;
}
export async function checkPassword(password: string, kept: string | null): Promise<boolean> {
  const [kind, salt, key] = (kept ?? '').split('$');
  if (kind !== 's1' || !salt || !key) { await hashed(password, randomBytes(16)); return false; }
  const want = Buffer.from(key, 'base64url'), got = await hashed(password, Buffer.from(salt, 'base64url'));
  return want.length === got.length && timingSafeEqual(want, got);
}
/** A new sign-in token. Only its hash is stored, so a copy of the database cannot be used to sign in. */
export const newToken = (): string => randomBytes(32).toString('base64url');
export const tokenKey = (token: string): string => createHash('sha256').update(token).digest('hex');

/** Names people see: 3 to 20 letters, numbers, spaces, dashes or underscores. */
export function cleanName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const n = name.normalize('NFKC').trim().replace(/\s+/g, ' ');
  return /^[\p{L}\p{N} _-]{3,20}$/u.test(n) ? n : null;
}
export const nameKey = (name: string): string => name.toLocaleLowerCase('en');

/** At most `n` tries in `ms` for each key. Kept in memory, so it resets when the server restarts. */
export function limiter(n: number, ms: number): (key: string, now: number) => boolean {
  const seen = new Map<string, number[]>();
  return (key, now) => {
    const list = (seen.get(key) ?? []).filter((t) => now - t < ms);
    if (seen.size > 50_000) seen.clear();
    if (list.length >= n) { seen.set(key, list); return false; }
    list.push(now);
    seen.set(key, list);
    return true;
  };
}
