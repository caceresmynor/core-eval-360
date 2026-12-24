/**
 * Pure cryptographic port for the domain layer.
 * Concrete implementation (`src/infra/security/crypto.ts`) uses Web Crypto API
 * (portable across Cloudflare Workers and Node.js 22).
 */
export interface ICryptoService {
  /** Generates a CSPRNG 32-byte token encoded as URL-safe base64url. */
  generateToken(): string;
  /** Returns lowercase hex SHA-256 digest of `value`. */
  sha256Hex(value: string): Promise<string>;
  /** Hashes a password with PBKDF2-SHA256 (>= 100,000 iterations) and random salt. */
  hashPassword(password: string): Promise<string>;
  /** Verifies a password against a PBKDF2 hash in constant time. */
  verifyPassword(password: string, storedHash: string): Promise<boolean>;
  /** Constant-time string comparison (prevents timing side-channels). */
  constantTimeEqual(a: string, b: string): boolean;
}
