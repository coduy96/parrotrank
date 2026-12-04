import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

function resolveEncryptionKey(rawKey?: string): Buffer {
  const source = rawKey ?? process.env.ENCRYPTION_KEY;
  if (!source || source.trim().length < 32) {
    throw new Error(
      "ENCRYPTION_KEY must be set to at least 32 characters (64-char hex recommended)."
    );
  }
  const trimmed = source.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  return crypto.createHash("sha256").update(trimmed, "utf8").digest();
}

export interface EncryptedPayload {
  encryptedKey: string;
  iv: string;
}

export interface SecretCryptoOptions {
  rawKey?: string;
  aad?: string;
}

function parseCryptoArgs(
  rawKeyOrOptions?: string | SecretCryptoOptions,
  aad?: string
): { rawKey?: string; aad?: string } {
  if (typeof rawKeyOrOptions === "object" && rawKeyOrOptions !== null) {
    return {
      rawKey: rawKeyOrOptions.rawKey,
      aad: rawKeyOrOptions.aad ?? aad,
    };
  }
  return {
    rawKey: rawKeyOrOptions,
    aad,
  };
}

export function encryptSecret(
  plaintext: string,
  rawKeyOrOptions?: string | SecretCryptoOptions,
  aad?: string
): EncryptedPayload {
  const opts = parseCryptoArgs(rawKeyOrOptions, aad);
  const key = resolveEncryptionKey(opts.rawKey);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  if (opts.aad !== undefined) {
    cipher.setAAD(Buffer.from(opts.aad, "utf8"));
  }
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return {
    encryptedKey: Buffer.concat([encrypted, authTag]).toString("base64"),
    iv: iv.toString("base64"),
  };
}

export function decryptSecret(
  payload: EncryptedPayload,
  rawKeyOrOptions?: string | SecretCryptoOptions,
  aad?: string
): string {
  const opts = parseCryptoArgs(rawKeyOrOptions, aad);
  const key = resolveEncryptionKey(opts.rawKey);
  const iv = Buffer.from(payload.iv, "base64");
  if (iv.length !== IV_BYTES) {
    throw new Error(`Invalid IV length: expected ${IV_BYTES} bytes.`);
  }
  const combined = Buffer.from(payload.encryptedKey, "base64");
  if (combined.length < AUTH_TAG_BYTES + 1) {
    throw new Error("Invalid encrypted payload");
  }
  const authTag = combined.subarray(combined.length - AUTH_TAG_BYTES);
  const ciphertext = combined.subarray(0, combined.length - AUTH_TAG_BYTES);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  if (opts.aad !== undefined) {
    decipher.setAAD(Buffer.from(opts.aad, "utf8"));
  }
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function maskSecret(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (trimmed.length <= 8) {
    return "••••••••";
  }
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}
