import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  assertCredentialEncryptionConfigured,
  decryptCredential,
  encryptCredential,
  maskCredential,
  type EncryptedCredential,
} from "@/infrastructure/ai/credentials";

const KEY = Buffer.alloc(32, 7).toString("base64");
const AAD = { orgId: "org-1", provider: "openai" };

function flipBase64(value: string): string {
  const replaced = value.startsWith("A") ? `B${value.slice(1)}` : `A${value.slice(1)}`;
  return replaced;
}

describe("AI credential encryption", () => {
  beforeEach(() => {
    process.env.AI_CREDENTIAL_ENCRYPTION_KEY = KEY;
  });

  afterEach(() => {
    delete process.env.AI_CREDENTIAL_ENCRYPTION_KEY;
    for (const key of Object.keys(process.env)) {
      if (key.startsWith("AI_CREDENTIAL_ENCRYPTION_KEY_")) delete process.env[key];
    }
  });

  it("round-trips a credential", () => {
    const encrypted = encryptCredential("sk-secret-value", AAD);
    expect(encrypted.v).toBe(1);
    expect(encrypted.keyId).toBeTruthy();
    expect(decryptCredential(encrypted, AAD)).toBe("sk-secret-value");
  });

  it("uses a fresh IV for every encryption", () => {
    const first = encryptCredential("sk-secret-value", AAD);
    const second = encryptCredential("sk-secret-value", AAD);
    expect(first.iv).not.toBe(second.iv);
    expect(first.ciphertext).not.toBe(second.ciphertext);
  });

  it("binds credentials to the organisation (AAD isolation)", () => {
    const encrypted = encryptCredential("sk-secret-value", AAD);
    expect(() => decryptCredential(encrypted, { orgId: "org-2", provider: "openai" })).toThrow();
  });

  it("binds credentials to the provider (AAD isolation)", () => {
    const encrypted = encryptCredential("sk-secret-value", AAD);
    expect(() => decryptCredential(encrypted, { orgId: "org-1", provider: "google" })).toThrow();
  });

  it("detects a tampered ciphertext", () => {
    const encrypted = encryptCredential("sk-secret-value", AAD);
    const tampered: EncryptedCredential = { ...encrypted, ciphertext: flipBase64(encrypted.ciphertext) };
    expect(() => decryptCredential(tampered, AAD)).toThrow();
  });

  it("detects a tampered auth tag", () => {
    const encrypted = encryptCredential("sk-secret-value", AAD);
    const tampered: EncryptedCredential = { ...encrypted, tag: flipBase64(encrypted.tag) };
    expect(() => decryptCredential(tampered, AAD)).toThrow();
  });

  it("detects a tampered IV", () => {
    const encrypted = encryptCredential("sk-secret-value", AAD);
    const tampered: EncryptedCredential = { ...encrypted, iv: flipBase64(encrypted.iv) };
    expect(() => decryptCredential(tampered, AAD)).toThrow();
  });

  it("masks credentials without revealing them", () => {
    expect(maskCredential("sk-1234567890")).toBe("sk-••••7890");
    expect(maskCredential("short")).toBe("••••");
    expect(maskCredential("12345678")).toBe("••••");
    expect(maskCredential("123456789")).not.toContain("123456789");
  });

  it("rejects a missing or malformed key", () => {
    delete process.env.AI_CREDENTIAL_ENCRYPTION_KEY;
    expect(() => assertCredentialEncryptionConfigured()).toThrow();
    expect(() => encryptCredential("secret", AAD)).toThrow();

    process.env.AI_CREDENTIAL_ENCRYPTION_KEY = Buffer.alloc(16, 7).toString("base64");
    expect(() => assertCredentialEncryptionConfigured()).toThrow();

    process.env.AI_CREDENTIAL_ENCRYPTION_KEY = "!!!not-base64!!!";
    expect(() => assertCredentialEncryptionConfigured()).toThrow();
  });

  it("supports key rotation via a named previous key", () => {
    const encrypted = encryptCredential("sk-secret-value", AAD);
    const oldKeyId = encrypted.keyId;

    const newKey = Buffer.alloc(32, 9).toString("base64");
    process.env[`AI_CREDENTIAL_ENCRYPTION_KEY_${oldKeyId}`] = KEY;
    process.env.AI_CREDENTIAL_ENCRYPTION_KEY = newKey;

    expect(decryptCredential(encrypted, AAD)).toBe("sk-secret-value");

    // A payload whose key is no longer configured fails closed.
    delete process.env[`AI_CREDENTIAL_ENCRYPTION_KEY_${oldKeyId}`];
    expect(() => decryptCredential(encrypted, AAD)).toThrow();
  });
});
