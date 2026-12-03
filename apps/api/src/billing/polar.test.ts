import test from "node:test";
import assert from "node:assert/strict";
import {
  createStandardWebhookHeaders,
  verifyPolarWebhookSignature,
} from "./polar.js";

test("verifyPolarWebhookSignature validates genuine Standard Webhooks payloads and rejects tampering", () => {
  const secret = "whsec_cGFycm90cmFua19zZWNyZXRfa2V5XzEyMzQ1Njc4";
  const rawBody = JSON.stringify({ type: "order.paid", data: { id: "ord_123" } });
  const nowSec = 1_800_000_000;
  const headers = createStandardWebhookHeaders(rawBody, secret, "msg_1", String(nowSec));

  const valid = verifyPolarWebhookSignature(
    rawBody,
    {
      id: headers["webhook-id"] ?? null,
      timestamp: headers["webhook-timestamp"] ?? null,
      signature: headers["webhook-signature"] ?? null,
    },
    secret,
    nowSec + 10
  );
  assert.equal(valid, true);

  // Tampered body must fail
  const tampered = verifyPolarWebhookSignature(
    rawBody.replace("ord_123", "ord_999"),
    {
      id: headers["webhook-id"] ?? null,
      timestamp: headers["webhook-timestamp"] ?? null,
      signature: headers["webhook-signature"] ?? null,
    },
    secret,
    nowSec + 10
  );
  assert.equal(tampered, false);

  // Replay timestamp older than 5 minutes must fail
  const replayed = verifyPolarWebhookSignature(
    rawBody,
    {
      id: headers["webhook-id"] ?? null,
      timestamp: headers["webhook-timestamp"] ?? null,
      signature: headers["webhook-signature"] ?? null,
    },
    secret,
    nowSec + 600
  );
  assert.equal(replayed, false);
});
