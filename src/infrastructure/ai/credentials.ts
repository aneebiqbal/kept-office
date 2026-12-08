import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Credential encryption at rest (AES-256-GCM).
 *
 * - Platform-managed master key: `AI_CREDENTIAL_ENCRYPTION_KEY` (base64, 32 bytes).
 * - A fresh random 12-byte IV (GCM nonce) is generated for every encryption.
 * - Authenticated additional data binds the payload to `version|org|provider`,
 *   so a row cannot be moved between organisations or providers.
 * - The payload is versioned (`v`) and records the key id that encrypted it.
 *
 * Key rotation: set `AI_CREDENTIAL_ENCRYPTION_KEY_<oldKeyId>` to the previous
 * key, set `AI_CREDENTIAL_ENCRYPTION_KEY` to the new key, then re-encrypt every
 * row. Decryption automatically selects the key named by the payload's
 * `keyId`. Rows encrypted with a key that is no longer configured fail closed.
 */

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const CURRENT_VERSION = 1;

export interface EncryptedCredential {
  v: number;
  keyId: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

export interface CredentialAad {
  orgId: string;
  provider: string;
}

function decodeKey(raw: string | undefined, variable: string): Buffer {
  if (!raw) throw new Error(`${variable} is not set`);
  let key: Buffer;
  try {
    key = Buffer.from(raw, "base64");
  } catch {
    throw new Error(`${variable} must be valid base64`);
  }
  if (key.length !== KEY_BYTES) {
    throw new Error(`${variable} must decode to exactly ${KEY_BYTES} bytes`);
  }
  return key;
}

function masterKey(): Buffer {
  return decodeKey(process.env.AI_CREDENTIAL_ENCRYPTION_KEY, "AI_CREDENTIAL_ENCRYPTION_KEY");
}

function keyIdFor(key: Buffer): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 16);
}

/** Resolve the key that encrypted a payload. Supports named previous keys. */
function keyForId(keyId: string): Buffer {
  const master = masterKey();
  if (keyId === keyIdFor(master)) return master;
  const previous = process.env[`AI_CREDENTIAL_ENCRYPTION_KEY_${keyId}`];
  return decodeKey(previous, `AI_CREDENTIAL_ENCRYPTION_KEY_${keyId}`);
}

function aadFor(version: number, aad: CredentialAad): Buffer {
  return Buffer.from(`${version}:${aad.orgId}:${aad.provider}`, "utf8");
}

export function encryptCredential(plaintext: string, aad: CredentialAad): EncryptedCredential {
  const key = masterKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(aadFor(CURRENT_VERSION, aad));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return {
    v: CURRENT_VERSION,
    keyId: keyIdFor(key),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

export function decryptCredential(encrypted: EncryptedCredential, aad: CredentialAad): string {
  const key = keyForId(encrypted.keyId);
  const iv = Buffer.from(encrypted.iv, "base64");
  const tag = Buffer.from(encrypted.tag, "base64");
  const ciphertext = Buffer.from(encrypted.ciphertext, "base64");
  if (iv.length !== IV_BYTES) {
    throw new Error("AI credential payload has an invalid IV");
  }
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAAD(aadFor(encrypted.v, aad));
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("AI credential decryption failed (tampered payload or wrong organisation/provider)");
  }
}

/** Mask a credential for display. Never returns the plaintext. */
export function maskCredential(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (trimmed.length <= 8) return "••••";
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-4)}`;
}

/** Throw when the platform key is missing or malformed (startup checks). */
export function assertCredentialEncryptionConfigured(): void {
  masterKey();
}
