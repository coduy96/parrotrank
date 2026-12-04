import crypto from "node:crypto";
import type { PlanTier } from "@parrotrank/core";

export type PolarProductSlug =
  | "starter-monthly"
  | "starter-yearly"
  | "growth-monthly"
  | "growth-yearly"
  | "agency-monthly"
  | "agency-yearly"
  | "burst-25"
  | "burst-75";

const PRODUCT_ENV_MAP: Record<PolarProductSlug, string> = {
  "starter-monthly": "POLAR_PRODUCT_STARTER_MONTHLY",
  "starter-yearly": "POLAR_PRODUCT_STARTER_YEARLY",
  "growth-monthly": "POLAR_PRODUCT_GROWTH_MONTHLY",
  "growth-yearly": "POLAR_PRODUCT_GROWTH_YEARLY",
  "agency-monthly": "POLAR_PRODUCT_AGENCY_MONTHLY",
  "agency-yearly": "POLAR_PRODUCT_AGENCY_YEARLY",
  "burst-25": "POLAR_PRODUCT_BURST_25",
  "burst-75": "POLAR_PRODUCT_BURST_75",
};

export const BURST_PACK_CREDITS: Record<string, number> = {
  "burst-25": 25,
  "burst-75": 90,
};

export function getPolarApiBaseUrl(): string {
  return process.env.POLAR_ENVIRONMENT === "production"
    ? "https://api.polar.sh"
    : "https://sandbox-api.polar.sh";
}

export function resolvePolarProductId(slug: PolarProductSlug): string | null {
  const envKey = PRODUCT_ENV_MAP[slug];
  return process.env[envKey]?.trim() || null;
}

export function resolveSlugFromProductId(
  productId: string | undefined | null
): PolarProductSlug | null {
  if (!productId) return null;
  for (const [slug, envKey] of Object.entries(PRODUCT_ENV_MAP)) {
    if (process.env[envKey]?.trim() === productId) {
      return slug as PolarProductSlug;
    }
  }
  return null;
}

export function planTierFromSlug(slug: PolarProductSlug | null): {
  tier: PlanTier;
  interval: "month" | "year";
} | null {
  if (!slug || slug.startsWith("burst-")) return null;
  const [tierRaw, intervalRaw] = slug.split("-");
  const tier = (
    tierRaw === "starter" || tierRaw === "growth" || tierRaw === "agency"
      ? tierRaw
      : "starter"
  ) as PlanTier;
  const interval = intervalRaw === "yearly" ? "year" : "month";
  return { tier, interval };
}

const POLAR_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POLAR_DISC_REGEX = /^disc_[A-Za-z0-9_-]+$/;
const WEBHOOK_TOLERANCE_SECONDS = 300;

/**
 * Returns true if the value looks like a Polar discount ID (either UUID or `disc_*`).
 */
export function isPolarDiscountId(value: string | undefined | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return POLAR_UUID_REGEX.test(trimmed) || POLAR_DISC_REGEX.test(trimmed);
}

function decodeBase64Key(value: string): Buffer | null {
  const cleaned = value.trim();
  if (!cleaned || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    return null;
  }
  if (cleaned.length % 4 === 1) return null;
  const padded =
    cleaned.length % 4 === 0
      ? cleaned
      : cleaned + "=".repeat(4 - (cleaned.length % 4));
  const buf = Buffer.from(padded, "base64");
  if (buf.length === 0) return null;
  if (buf.toString("base64") !== padded) return null;
  return buf;
}

/**
 * Resolves the HMAC-SHA256 signing key bytes matching Polar's exact SDK format:
 * - `polar_whs_*`: FULL UTF-8 secret string (do NOT strip `polar_whs_` or base64-decode).
 * - `whsec_*`: strip `whsec_` prefix and base64-decode (Standard Webhooks format).
 * - Otherwise: raw UTF-8 secret bytes.
 */
export function resolvePolarWebhookKey(secret: string): Buffer {
  const trimmed = secret.trim();
  if (trimmed.startsWith("polar_whs_")) {
    return Buffer.from(trimmed, "utf8");
  }
  if (trimmed.startsWith("whsec_")) {
    const decoded = decodeBase64Key(trimmed.slice(6));
    if (decoded) return decoded;
  }
  return Buffer.from(trimmed, "utf8");
}

/**
 * Verifies Polar Standard Webhooks signatures (`webhook-id`, `webhook-timestamp`, `webhook-signature`).
 */
export function verifyPolarWebhookSignature(
  rawBody: string,
  headers: {
    id: string | null;
    timestamp: string | null;
    signature: string | null;
  },
  secret: string,
  nowSec = Math.floor(Date.now() / 1000)
): boolean {
  const trimmedSecret = secret?.trim() ?? "";
  const id = headers.id?.trim() ?? "";
  const rawTimestamp = headers.timestamp?.trim() ?? "";
  const signatureHeader = headers.signature?.trim() ?? "";

  if (!id || !rawTimestamp || !signatureHeader || !trimmedSecret) {
    return false;
  }

  if (!/^\d+$/.test(rawTimestamp)) {
    return false;
  }

  const ts = Number(rawTimestamp);
  if (
    !Number.isFinite(ts) ||
    Math.abs(nowSec - ts) > WEBHOOK_TOLERANCE_SECONDS
  ) {
    return false;
  }

  const keyBytes = resolvePolarWebhookKey(trimmedSecret);
  const signedPayload = `${id}.${Math.floor(ts)}.${rawBody}`;
  const expected = crypto
    .createHmac("sha256", keyBytes)
    .update(signedPayload, "utf8")
    .digest("base64");

  const expectedBuf = Buffer.from(expected, "utf8");
  const candidates = signatureHeader
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1,"))
    .map((part) => part.slice(3));

  for (const sig of candidates) {
    const sigBuf = Buffer.from(sig, "utf8");
    if (
      sigBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return true;
    }
  }
  return false;
}

export function createStandardWebhookHeaders(
  rawBody: string,
  secret: string,
  id = `msg_${crypto.randomBytes(12).toString("hex")}`,
  timestamp = String(Math.floor(Date.now() / 1000))
): Record<string, string> {
  const keyBytes = resolvePolarWebhookKey(secret);
  const sig = crypto
    .createHmac("sha256", keyBytes)
    .update(`${id}.${timestamp}.${rawBody}`, "utf8")
    .digest("base64");
  return {
    "webhook-id": id,
    "webhook-timestamp": timestamp,
    "webhook-signature": `v1,${sig}`,
  };
}

export async function createPolarCheckoutSession(input: {
  slug: PolarProductSlug;
  workspaceId: string;
  customerEmail: string;
  customerName?: string;
  embedOrigin: string;
  successUrl: string;
  applyLaunchCoupon?: boolean;
  icpSegment?: string;
}): Promise<{ id: string; url: string; clientSecret?: string }> {
  const token = process.env.POLAR_ACCESS_TOKEN?.trim();
  const productId = resolvePolarProductId(input.slug);
  if (!token || !productId) {
    throw new Error(
      `Polar checkout unavailable for '${input.slug}' (configure POLAR_ACCESS_TOKEN and ${PRODUCT_ENV_MAP[input.slug]}).`
    );
  }

  const isBurst = input.slug.startsWith("burst-");
  const launchDiscount = process.env.POLAR_DISCOUNT_LAUNCH_20?.trim();

  const body: Record<string, unknown> = {
    products: [productId],
    success_url: input.successUrl,
    embed_origin: input.embedOrigin,
    external_customer_id: input.workspaceId,
    customer_email: input.customerEmail,
    ...(input.customerName ? { customer_name: input.customerName } : {}),
    customer_metadata: {
      workspaceId: input.workspaceId,
    },
    allow_discount_codes: true,
    metadata: {
      workspaceId: input.workspaceId,
      productSlug: input.slug,
      ...(input.icpSegment ? { icpSegment: input.icpSegment } : {}),
    },
  };

  if (!isBurst) {
    body.allow_trial = true;
    body.trial_interval = "day";
    body.trial_interval_count = 7;
    if (input.applyLaunchCoupon !== false && launchDiscount) {
      if (isPolarDiscountId(launchDiscount)) {
        body.discount_id = launchDiscount;
      } else {
        body.metadata = {
          ...(body.metadata as Record<string, unknown>),
          suggestedCouponCode: launchDiscount,
        };
      }
    }
  }

  const res = await fetch(`${getPolarApiBaseUrl()}/v1/checkouts/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => res.statusText);
    throw new Error(`Polar checkout error (${res.status}): ${err.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    id: string;
    url: string;
    client_secret?: string;
  };
  return { id: data.id, url: data.url, clientSecret: data.client_secret };
}

export async function createPolarPortalSession(
  polarCustomerId: string
): Promise<{ customerPortalUrl: string }> {
  const token = process.env.POLAR_ACCESS_TOKEN?.trim();
  if (!token) throw new Error("POLAR_ACCESS_TOKEN not configured");

  const res = await fetch(`${getPolarApiBaseUrl()}/v1/customer-sessions/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ customer_id: polarCustomerId }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => res.statusText);
    throw new Error(`Polar portal error (${res.status}): ${err.slice(0, 300)}`);
  }

  const data = (await res.json()) as { customer_portal_url: string };
  return { customerPortalUrl: data.customer_portal_url };
}

export async function applyPolarRetentionDiscount(
  subscriptionId: string,
  discountId: string
): Promise<boolean> {
  const token = process.env.POLAR_ACCESS_TOKEN?.trim();
  if (!token) return false;

  const res = await fetch(
    `${getPolarApiBaseUrl()}/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ discount_id: discountId }),
      signal: AbortSignal.timeout(20_000),
    }
  );
  return res.ok;
}
