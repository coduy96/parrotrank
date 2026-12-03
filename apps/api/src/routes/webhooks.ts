import { Hono } from "hono";
import { billingEvents, eq, getDb, sql, workspaceBilling } from "@parrotrank/db";
import {
  BURST_PACK_CREDITS,
  planTierFromSlug,
  resolveSlugFromProductId,
  verifyPolarWebhookSignature,
  type PolarProductSlug,
} from "../billing/polar.js";

interface PolarWebhookEnvelope {
  type?: string;
  timestamp?: string;
  data?: Record<string, unknown>;
}

export const webhooksRoutes = new Hono();

webhooksRoutes.post("/polar", async (c) => {
  const secret = process.env.POLAR_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return c.json({ error: "POLAR_WEBHOOK_SECRET not configured" }, 503);
  }

  const rawBody = await c.req.text();
  const valid = verifyPolarWebhookSignature(
    rawBody,
    {
      id: c.req.header("webhook-id") ?? null,
      timestamp: c.req.header("webhook-timestamp") ?? null,
      signature: c.req.header("webhook-signature") ?? null,
    },
    secret
  );

  if (!valid) {
    return c.json({ error: "Invalid Polar webhook signature" }, 401);
  }

  const event = JSON.parse(rawBody) as PolarWebhookEnvelope;
  const eventId = c.req.header("webhook-id") ?? `polar_${Date.now()}`;
  const data = event.data ?? {};
  const metadata = (data.metadata as Record<string, unknown> | undefined) ?? {};
  const db = getDb();

  // 1. Single Source of Truth for subscription access control: customer.state_changed
  if (event.type === "customer.state_changed") {
    const polarCustomerId = String(data.id ?? "");
    const activeSubs = Array.isArray(data.active_subscriptions)
      ? (data.active_subscriptions as Array<Record<string, unknown>>)
      : [];
    const primarySub = activeSubs[0];
    const subMeta =
      (primarySub?.metadata as Record<string, unknown> | undefined) ?? {};
    const workspaceId = String(
      subMeta.workspaceId ?? metadata.workspaceId ?? ""
    );

    if (workspaceId) {
      const slug =
        (typeof subMeta.productSlug === "string"
          ? (subMeta.productSlug as PolarProductSlug)
          : resolveSlugFromProductId(
              typeof primarySub?.product_id === "string"
                ? primarySub.product_id
                : null
            )) ?? null;
      const planInfo = planTierFromSlug(slug);

      const status = primarySub
        ? String(primarySub.status ?? "active")
        : "revoked";

      await db
        .insert(workspaceBilling)
        .values({
          workspaceId,
          polarCustomerId: polarCustomerId || null,
          polarSubscriptionId: primarySub ? String(primarySub.id ?? "") : null,
          planTier: planInfo?.tier ?? "starter",
          billingInterval: planInfo?.interval ?? "month",
          status,
          currentPeriodEnd:
            typeof primarySub?.current_period_end === "string"
              ? new Date(primarySub.current_period_end)
              : null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: workspaceBilling.workspaceId,
          set: {
            polarCustomerId: polarCustomerId || undefined,
            polarSubscriptionId: primarySub ? String(primarySub.id ?? "") : null,
            ...(planInfo
              ? {
                  planTier: planInfo.tier,
                  billingInterval: planInfo.interval,
                }
              : {}),
            status,
            currentPeriodEnd:
              typeof primarySub?.current_period_end === "string"
                ? new Date(primarySub.current_period_end)
                : null,
            updatedAt: new Date(),
          },
        });

      await db
        .insert(billingEvents)
        .values({
          workspaceId,
          polarEventId: eventId,
          eventType:
            status === "revoked"
              ? "subscription.revoked"
              : "customer.state_changed",
          icpSegment:
            typeof subMeta.icpSegment === "string"
              ? subMeta.icpSegment
              : undefined,
          amountCents: 0,
          metadata: { status, planTier: planInfo?.tier ?? null },
        })
        .onConflictDoNothing();
    }

    return c.json({ received: true, type: event.type }, 200);
  }

  // 2. Idempotent order fulfillment & Burst Credit Packs: order.paid
  if (event.type === "order.paid") {
    const workspaceId = String(metadata.workspaceId ?? "");
    const amountCents = Number(data.total_amount ?? data.amount ?? 0);
    const productSlug =
      (typeof metadata.productSlug === "string"
        ? (metadata.productSlug as PolarProductSlug)
        : resolveSlugFromProductId(
            typeof data.product_id === "string" ? data.product_id : null
          )) ?? null;

    if (workspaceId) {
      const inserted = await db
        .insert(billingEvents)
        .values({
          workspaceId,
          polarEventId: eventId,
          eventType: "order.paid",
          icpSegment:
            typeof metadata.icpSegment === "string"
              ? metadata.icpSegment
              : undefined,
          amountCents: Number.isFinite(amountCents) ? amountCents : 0,
          metadata: {
            orderId: data.id ?? null,
            productSlug,
          },
        })
        .onConflictDoNothing()
        .returning();

      // Only grant credits once (idempotent on polarEventId)
      if (
        inserted.length > 0 &&
        productSlug &&
        BURST_PACK_CREDITS[productSlug]
      ) {
        const creditsToAdd = BURST_PACK_CREDITS[productSlug];
        await db
          .update(workspaceBilling)
          .set({
            burstCreditsBalance: sql`${workspaceBilling.burstCreditsBalance} + ${creditsToAdd}`,
            updatedAt: new Date(),
          })
          .where(eq(workspaceBilling.workspaceId, workspaceId));
      }
    }

    return c.json({ received: true, type: event.type }, 200);
  }

  return c.json({ received: true, ignored: true, type: event.type ?? "unknown" }, 200);
});
