import test from "node:test";
import assert from "node:assert/strict";
import { decryptSecret, encryptSecret, maskSecret } from "./crypto.js";

const TEST_HEX_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

test("encryptSecret and decryptSecret round-trip cleanly with AES-256-GCM", () => {
  const secret = "sk-proj-parrotrank-test-secret-1234567890";
  const encrypted = encryptSecret(secret, TEST_HEX_KEY);

  assert.notEqual(encrypted.encryptedKey, secret);
  assert.ok(encrypted.iv.length > 0);

  const decrypted = decryptSecret(encrypted, TEST_HEX_KEY);
  assert.equal(decrypted, secret);
});

test("decryptSecret rejects tampered ciphertext", () => {
  const encrypted = encryptSecret("pplx-top-secret-key", TEST_HEX_KEY);
  const buf = Buffer.from(encrypted.encryptedKey, "base64");
  buf[0] = (buf[0] ?? 0) ^ 0xff;

  assert.throws(() =>
    decryptSecret(
      { encryptedKey: buf.toString("base64"), iv: encrypted.iv },
      TEST_HEX_KEY
    )
  );
});

test("maskSecret hides middle characters while preserving prefix and suffix", () => {
  assert.equal(maskSecret("sk-proj-abcdef123456"), "sk-p••••••••3456");
  assert.equal(maskSecret("short"), "••••••••");
});
