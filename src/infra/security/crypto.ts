import type { ICryptoService } from '../../domain/ports/crypto';

const TOKEN_BYTES = 32;
const PBKDF2_SALT_BYTES = 16;
const PBKDF2_KEY_BYTES = 32;
const PBKDF2_DEFAULT_ITERATIONS = 100_000;
const PBKDF2_PREFIX = 'pbkdf2_sha256';

const textEncoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) {
    out += b.toString(16).padStart(2, '0');
  }
  return out;
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(byte)) return null;
    bytes.set([byte], i);
  }
  return bytes;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function constantTimeBytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    const av = a.at(i) ?? 0;
    const bv = b.at(i) ?? 0;
    diff |= av ^ bv;
  }
  return diff === 0;
}

async function derivePbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const saltCopy = new Uint8Array(salt);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltCopy,
      iterations,
    },
    keyMaterial,
    PBKDF2_KEY_BYTES * 8,
  );
  return new Uint8Array(derivedBits);
}

/**
 * Web Crypto API implementation of `ICryptoService`.
 * 100% Web Standard: runs identically on Cloudflare Workers (`workerd`) and Node.js 22.
 */
export class WebCryptoService implements ICryptoService {
  private readonly iterations: number;

  constructor(iterations = PBKDF2_DEFAULT_ITERATIONS) {
    if (!Number.isInteger(iterations) || iterations < PBKDF2_DEFAULT_ITERATIONS) {
      throw new Error(`PBKDF2 iterations must be >= ${String(PBKDF2_DEFAULT_ITERATIONS)}`);
    }
    this.iterations = iterations;
  }

  generateToken(): string {
    const bytes = new Uint8Array(TOKEN_BYTES);
    crypto.getRandomValues(bytes);
    return toBase64Url(bytes);
  }

  async sha256Hex(value: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
    return toHex(new Uint8Array(digest));
  }

  async hashPassword(password: string): Promise<string> {
    const salt = new Uint8Array(PBKDF2_SALT_BYTES);
    crypto.getRandomValues(salt);
    const derived = await derivePbkdf2(password, salt, this.iterations);
    return `${PBKDF2_PREFIX}$${String(this.iterations)}$${toHex(salt)}$${toHex(derived)}`;
  }

  async verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const [prefix, iterStr, saltHex, hashHex] = parts;
    if (prefix !== PBKDF2_PREFIX || !iterStr || !saltHex || !hashHex) return false;

    const iterations = Number.parseInt(iterStr, 10);
    if (!Number.isInteger(iterations) || iterations < PBKDF2_DEFAULT_ITERATIONS) return false;

    const salt = fromHex(saltHex);
    const expected = fromHex(hashHex);
    if (!salt || !expected) return false;

    const actual = await derivePbkdf2(password, salt, iterations);
    return constantTimeBytesEqual(actual, expected);
  }

  constantTimeEqual(a: string, b: string): boolean {
    return constantTimeBytesEqual(textEncoder.encode(a), textEncoder.encode(b));
  }
}
