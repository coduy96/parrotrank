import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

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

export function encryptSecret(
  plaintext: string,
  rawKey?: string
): EncryptedPayload {
  const key = resolveEncryptionKey(rawKey);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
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
  rawKey?: string
): string {
  const key = resolveEncryptionKey(rawKey);
  const iv = Buffer.from(payload.iv, "base64");
  const combined = Buffer.from(payload.encryptedKey, "base64");
  if (combined.length < 17) {
    throw new Error("Invalid encrypted payload");
  }
  const authTag = combined.subarray(combined.length - 16);
  const ciphertext = combined.subarray(0, combined.length - 16);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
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
