import test from "node:test";
import assert from "node:assert/strict";
import { decryptSecret, encryptSecret, maskSecret } from "./crypto.js";

const TEST_HEX_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

test("encryptSecret and decryptSecret round-trip cleanly with AES-256-GCM (no AAD)", () => {
  const secret = "sk-proj-parrotrank-test-secret-1234567890";
  const encrypted = encryptSecret(secret, TEST_HEX_KEY);

  assert.notEqual(encrypted.encryptedKey, secret);
  assert.equal(Buffer.from(encrypted.iv, "base64").length, 12);

  const decrypted = decryptSecret(encrypted, TEST_HEX_KEY);
  assert.equal(decrypted, secret);
});

test("encryptSecret and decryptSecret support AAD binding and reject wrong AAD", () => {
  const secret = "sk-ant-api03-tenant-bound-secret";
  const encrypted = encryptSecret(secret, {
    rawKey: TEST_HEX_KEY,
    aad: "ws_alpha:anthropic",
  });

  // Matches with identical AAD (both object form and positional form)
  assert.equal(
    decryptSecret(encrypted, {
      rawKey: TEST_HEX_KEY,
      aad: "ws_alpha:anthropic",
    }),
    secret
  );
  assert.equal(
    decryptSecret(encrypted, TEST_HEX_KEY, "ws_alpha:anthropic"),
    secret
  );

  // Fails with swapped workspace/provider AAD or missing AAD
  assert.throws(() =>
    decryptSecret(encrypted, {
      rawKey: TEST_HEX_KEY,
      aad: "ws_beta:anthropic",
    })
  );
  assert.throws(() => decryptSecret(encrypted, TEST_HEX_KEY));
});

test("decryptSecret enforces exact 12-byte IV length and rejects tampered ciphertext", () => {
  const encrypted = encryptSecret("pplx-top-secret-key", TEST_HEX_KEY);
  const buf = Buffer.from(encrypted.encryptedKey, "base64");
  buf[0] = (buf[0] ?? 0) ^ 0xff;

  assert.throws(() =>
    decryptSecret(
      { encryptedKey: buf.toString("base64"), iv: encrypted.iv },
      TEST_HEX_KEY
    )
  );

  // Short IV (8 bytes) and oversized IV (16 bytes) must be rejected
  assert.throws(
    () =>
      decryptSecret(
        {
          encryptedKey: encrypted.encryptedKey,
          iv: Buffer.alloc(8, 1).toString("base64"),
        },
        TEST_HEX_KEY
      ),
    /Invalid IV length/
  );
  assert.throws(
    () =>
      decryptSecret(
        {
          encryptedKey: encrypted.encryptedKey,
          iv: Buffer.alloc(16, 1).toString("base64"),
        },
        TEST_HEX_KEY
      ),
    /Invalid IV length/
  );
});

test("maskSecret hides middle characters while preserving prefix and suffix", () => {
  assert.equal(maskSecret("sk-proj-abcdef123456"), "sk-p••••••••3456");
  assert.equal(maskSecret("short"), "••••••••");
});
