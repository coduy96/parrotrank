import { Hono } from "hono";
import {
  billingEvents,
  eq,
  getDb,
  organization,
  sql,
  workspaceBilling,
} from "@parrotrank/db";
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

export function parseIsoTimestamp(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function resolveEventTimestamp(
  eventTimestamp: unknown,
  headerTimestamp: string | null
): Date {
  const fromBody = parseIsoTimestamp(eventTimestamp);
  if (fromBody) return fromBody;
  const sec = Number(headerTimestamp);
  if (Number.isFinite(sec) && sec > 0) {
    return new Date(sec * 1000);
  }
  return new Date();
}

/**
 * Monotonic guard for out-of-order Polar state webhooks:
 * rejects state transitions older than the last applied billing event timestamp.
 */
export function isStaleBillingEvent(
  lastBillingEventAt: Date | null | undefined,
  eventTimestamp: Date
): boolean {
  if (!lastBillingEventAt) return false;
  return eventTimestamp.getTime() < lastBillingEventAt.getTime();
}

/**
 * Determines whether a subscription state transition begins a new billing period,
 * triggering a reset of `monthlyGenerationsUsed = 0`.
 */
export function shouldResetBillingCycle(input: {
  existingBillingCycleResetAt: Date | null | undefined;
  existingCurrentPeriodEnd: Date | null | undefined;
  newPeriodStart: Date | null;
  newPeriodEnd: Date | null;
}): boolean {
  const {
    existingBillingCycleResetAt,
    existingCurrentPeriodEnd,
    newPeriodStart,
    newPeriodEnd,
  } = input;

  if (newPeriodStart) {
    if (!existingBillingCycleResetAt) return true;
    return newPeriodStart.getTime() > existingBillingCycleResetAt.getTime();
  }

  if (newPeriodEnd && existingCurrentPeriodEnd) {
    return newPeriodEnd.getTime() > existingCurrentPeriodEnd.getTime();
  }

  return false;
}

/**
 * Derives a Polar product slug strictly from Polar's authoritative `product_id`
 * mapped against configured `POLAR_PRODUCT_*` environment IDs (never untrusted metadata).
 */
export function resolveAuthoritativeProductSlug(
  productId: unknown
): PolarProductSlug | null {
  if (typeof productId !== "string" || !productId.trim()) return null;
  return resolveSlugFromProductId(productId.trim());
}

/**
 * Computes the number of burst credits to deduct when an `order.refunded` event arrives.
 */
export function computeRefundedBurstCredits(
  productSlug: PolarProductSlug | null,
  data: Record<string, unknown>
): number {
  if (!productSlug) return 0;
  const baseCredits = BURST_PACK_CREDITS[productSlug] ?? 0;
  if (baseCredits <= 0) return 0;

  const units =
    typeof data.units === "number" && Number.isFinite(data.units) && data.units >= 1
      ? Math.min(Math.floor(data.units), 100)
      : 1;
  const fullCredits = baseCredits * units;

  const totalAmount = Number(data.total_amount ?? data.amount ?? 0);
  const refundedAmount = Number(data.refunded_amount ?? 0);
  if (
    Number.isFinite(totalAmount) &&
    totalAmount > 0 &&
    Number.isFinite(refundedAmount) &&
    refundedAmount > 0 &&
    refundedAmount < totalAmount
  ) {
    return Math.min(
      fullCredits,
      Math.max(1, Math.ceil(fullCredits * (refundedAmount / totalAmount)))
    );
  }

  return fullCredits;
}

function extractCandidateWorkspaceIds(
  data: Record<string, unknown>,
  subMeta?: Record<string, unknown>
): string[] {
  const metadata = (data.metadata as Record<string, unknown> | undefined) ?? {};
  const customerObj =
    data.customer && typeof data.customer === "object"
      ? (data.customer as Record<string, unknown>)
      : undefined;

  const rawCandidates = [
    data.external_id,
    customerObj?.external_id,
    subMeta?.workspaceId,
    metadata.workspaceId,
  ];

  const out: string[] = [];
  for (const val of rawCandidates) {
    if (typeof val === "string" && val.trim().length > 0) {
      const trimmed = val.trim();
      if (!out.includes(trimmed)) out.push(trimmed);
    }
  }
  return out;
}

export interface WebhooksRouteDeps {
  getDbFn?: typeof getDb;
}

export function createWebhooksRoutes(deps: WebhooksRouteDeps = {}) {
  const getDbFn = deps.getDbFn ?? getDb;
  const routes = new Hono();

  routes.post("/polar", async (c) => {
  const secret = process.env.POLAR_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return c.json({ error: "POLAR_WEBHOOK_SECRET not configured" }, 503);
  }

  const rawBody = await c.req.text();
  const webhookId = c.req.header("webhook-id") ?? null;
  const webhookTimestamp = c.req.header("webhook-timestamp") ?? null;
  const webhookSignature = c.req.header("webhook-signature") ?? null;

  const valid = verifyPolarWebhookSignature(
    rawBody,
    {
      id: webhookId,
      timestamp: webhookTimestamp,
      signature: webhookSignature,
    },
    secret
  );

  if (!valid) {
    return c.json({ error: "Invalid Polar webhook signature" }, 401);
  }

  let event: PolarWebhookEnvelope;
  try {
    event = JSON.parse(rawBody) as PolarWebhookEnvelope;
  } catch {
    return c.json({ error: "Invalid JSON webhook payload" }, 400);
  }

  const eventId = webhookId!.trim();
  const eventTimestamp = resolveEventTimestamp(event.timestamp, webhookTimestamp);
  const data =
    event.data && typeof event.data === "object"
      ? (event.data as Record<string, unknown>)
      : {};
  const metadata =
    data.metadata && typeof data.metadata === "object"
      ? (data.metadata as Record<string, unknown>)
      : {};
  const db = getDbFn();

  async function resolveWorkspaceInTx(
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    candidates: string[],
    polarCustomerId: string
  ): Promise<string | null> {
    for (const candidate of candidates) {
      const [org] = await tx
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.id, candidate))
        .limit(1);
      if (org) return org.id;
    }

    if (polarCustomerId) {
      const [billingRow] = await tx
        .select({ workspaceId: workspaceBilling.workspaceId })
        .from(workspaceBilling)
        .where(eq(workspaceBilling.polarCustomerId, polarCustomerId))
        .limit(1);
      if (billingRow) return billingRow.workspaceId;
    }

    return null;
  }

  // 1. Single Source of Truth for subscription access control: customer.state_changed
  if (event.type === "customer.state_changed") {
    const polarCustomerId = typeof data.id === "string" ? data.id.trim() : "";
    const activeSubs = Array.isArray(data.active_subscriptions)
      ? (data.active_subscriptions as Array<Record<string, unknown>>)
      : [];

    // Prefer the first active subscription that maps to a configured Polar product ID
    const primarySub =
      activeSubs.find(
        (sub) => resolveAuthoritativeProductSlug(sub?.product_id) !== null
      ) ?? activeSubs[0];
    const subMeta =
      primarySub?.metadata && typeof primarySub.metadata === "object"
        ? (primarySub.metadata as Record<string, unknown>)
        : {};

    const candidates = extractCandidateWorkspaceIds(data, subMeta);

    const outcome = await db.transaction(async (tx) => {
      const workspaceId = await resolveWorkspaceInTx(
        tx,
        candidates,
        polarCustomerId
      );
      if (!workspaceId) {
        return { applied: false, reason: "workspace_not_found" as const };
      }

      const productSlug = primarySub
        ? resolveAuthoritativeProductSlug(primarySub.product_id)
        : null;
      const planInfo = planTierFromSlug(productSlug);

      const rawSubStatus =
        primarySub && typeof primarySub.status === "string"
          ? primarySub.status
          : null;
      const status = primarySub
        ? rawSubStatus === "trialing" || rawSubStatus === "active"
          ? rawSubStatus
          : "revoked"
        : "revoked";

      const insertedEvent = await tx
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
              : typeof metadata.icpSegment === "string"
                ? metadata.icpSegment
                : undefined,
          amountCents: 0,
          metadata: {
            status,
            planTier: planInfo?.tier ?? null,
            productId:
              typeof primarySub?.product_id === "string"
                ? primarySub.product_id
                : null,
            eventTimestamp: eventTimestamp.toISOString(),
          },
        })
        .onConflictDoNothing()
        .returning({ id: billingEvents.id });

      if (insertedEvent.length === 0) {
        return { applied: false, reason: "duplicate" as const };
      }

      const [existing] = await tx
        .select()
        .from(workspaceBilling)
        .where(eq(workspaceBilling.workspaceId, workspaceId))
        .for("update")
        .limit(1);

      // Monotonic timestamp guard: ignore stale out-of-order state events
      if (isStaleBillingEvent(existing?.lastBillingEventAt, eventTimestamp)) {
        return { applied: false, reason: "stale" as const };
      }

      const periodStart = parseIsoTimestamp(primarySub?.current_period_start);
      const periodEnd = parseIsoTimestamp(primarySub?.current_period_end);
      const trialEnd = parseIsoTimestamp(primarySub?.trial_end);

      const resetCycle =
        primarySub !== undefined &&
        shouldResetBillingCycle({
          existingBillingCycleResetAt: existing?.billingCycleResetAt,
          existingCurrentPeriodEnd: existing?.currentPeriodEnd,
          newPeriodStart: periodStart,
          newPeriodEnd: periodEnd,
        });

      const resolvedTier =
        planInfo?.tier ??
        (existing?.planTier && existing.planTier !== "free"
          ? existing.planTier
          : "free");
      const resolvedInterval =
        planInfo?.interval ?? existing?.billingInterval ?? "month";

      const nextCycleResetAt = resetCycle
        ? (periodStart ?? eventTimestamp)
        : (existing?.billingCycleResetAt ?? null);

      await tx
        .insert(workspaceBilling)
        .values({
          workspaceId,
          polarCustomerId: polarCustomerId || null,
          polarSubscriptionId:
            primarySub && typeof primarySub.id === "string"
              ? primarySub.id
              : null,
          planTier: primarySub ? resolvedTier : (existing?.planTier ?? "free"),
          billingInterval: resolvedInterval,
          status,
          trialEndsAt: status === "trialing" ? trialEnd : null,
          currentPeriodEnd: primarySub ? periodEnd : null,
          monthlyGenerationsUsed: 0,
          billingCycleResetAt: nextCycleResetAt,
          lastBillingEventAt: eventTimestamp,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: workspaceBilling.workspaceId,
          set: {
            ...(polarCustomerId ? { polarCustomerId } : {}),
            polarSubscriptionId:
              primarySub && typeof primarySub.id === "string"
                ? primarySub.id
                : null,
            ...(planInfo
              ? {
                  planTier: planInfo.tier,
                  billingInterval: planInfo.interval,
                }
              : {}),
            status,
            trialEndsAt: status === "trialing" ? trialEnd : null,
            currentPeriodEnd: primarySub ? periodEnd : null,
            ...(resetCycle
              ? {
                  monthlyGenerationsUsed: 0,
                  billingCycleResetAt: periodStart ?? eventTimestamp,
                }
              : {}),
            lastBillingEventAt: eventTimestamp,
            updatedAt: new Date(),
          },
        });

      return { applied: true, status };
    });

    return c.json({ received: true, type: event.type, ...outcome }, 200);
  }

  // 2. Idempotent order fulfillment & Burst Credit Packs: order.paid
  if (event.type === "order.paid") {
    const polarCustomerId =
      typeof data.customer_id === "string" ? data.customer_id.trim() : "";
    const candidates = extractCandidateWorkspaceIds(data);
    const amountCents = Number(data.total_amount ?? data.amount ?? 0);
    const productSlug = resolveAuthoritativeProductSlug(data.product_id);
    const units =
      typeof data.units === "number" && Number.isFinite(data.units) && data.units >= 1
        ? Math.min(Math.floor(data.units), 100)
        : 1;

    const outcome = await db.transaction(async (tx) => {
      const workspaceId = await resolveWorkspaceInTx(
        tx,
        candidates,
        polarCustomerId
      );
      if (!workspaceId) {
        return { applied: false, reason: "workspace_not_found" as const };
      }

      const inserted = await tx
        .insert(billingEvents)
        .values({
          workspaceId,
          polarEventId: eventId,
          eventType: "order.paid",
          icpSegment:
            typeof metadata.icpSegment === "string"
              ? metadata.icpSegment
              : undefined,
          amountCents: Number.isFinite(amountCents) ? Math.round(amountCents) : 0,
          metadata: {
            orderId: data.id ?? null,
            productId: typeof data.product_id === "string" ? data.product_id : null,
            productSlug,
            units,
            billingReason:
              typeof data.billing_reason === "string" ? data.billing_reason : null,
          },
        })
        .onConflictDoNothing()
        .returning({ id: billingEvents.id });

      if (inserted.length === 0) {
        return { applied: false, reason: "duplicate" as const };
      }

      // Grant burst credits once inside the same transaction (upsert ensures row exists)
      if (productSlug && BURST_PACK_CREDITS[productSlug]) {
        const creditsToAdd = BURST_PACK_CREDITS[productSlug] * units;
        await tx
          .insert(workspaceBilling)
          .values({
            workspaceId,
            polarCustomerId: polarCustomerId || null,
            planTier: "free",
            status: "free",
            burstCreditsBalance: creditsToAdd,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: workspaceBilling.workspaceId,
            set: {
              ...(polarCustomerId ? { polarCustomerId } : {}),
              burstCreditsBalance: sql`${workspaceBilling.burstCreditsBalance} + ${creditsToAdd}`,
              updatedAt: new Date(),
            },
          });
        return { applied: true, burstCreditsAdded: creditsToAdd };
      }

      // On subscription cycle renewal orders, also reset monthly generation allowance
      if (data.billing_reason === "subscription_cycle") {
        const [existing] = await tx
          .select({ billingCycleResetAt: workspaceBilling.billingCycleResetAt })
          .from(workspaceBilling)
          .where(eq(workspaceBilling.workspaceId, workspaceId))
          .for("update")
          .limit(1);

        if (
          existing &&
          (!existing.billingCycleResetAt ||
            eventTimestamp.getTime() > existing.billingCycleResetAt.getTime())
        ) {
          await tx
            .update(workspaceBilling)
            .set({
              monthlyGenerationsUsed: 0,
              billingCycleResetAt: eventTimestamp,
              updatedAt: new Date(),
            })
            .where(eq(workspaceBilling.workspaceId, workspaceId));
        }
      }

      return { applied: true };
    });

    return c.json({ received: true, type: event.type, ...outcome }, 200);
  }

  // 3. Idempotent refund handling: order.refunded (reclaim refunded burst credits floored at 0)
  if (event.type === "order.refunded") {
    const polarCustomerId =
      typeof data.customer_id === "string" ? data.customer_id.trim() : "";
    const candidates = extractCandidateWorkspaceIds(data);
    const refundedAmountCents = Number(
      data.refunded_amount ?? data.total_amount ?? data.amount ?? 0
    );
    const productSlug = resolveAuthoritativeProductSlug(data.product_id);
    const creditsToDeduct = computeRefundedBurstCredits(productSlug, data);

    const outcome = await db.transaction(async (tx) => {
      const workspaceId = await resolveWorkspaceInTx(
        tx,
        candidates,
        polarCustomerId
      );
      if (!workspaceId) {
        return { applied: false, reason: "workspace_not_found" as const };
      }

      const inserted = await tx
        .insert(billingEvents)
        .values({
          workspaceId,
          polarEventId: eventId,
          eventType: "order.refunded",
          icpSegment:
            typeof metadata.icpSegment === "string"
              ? metadata.icpSegment
              : undefined,
          amountCents: Number.isFinite(refundedAmountCents)
            ? -Math.abs(Math.round(refundedAmountCents))
            : 0,
          metadata: {
            orderId: data.id ?? null,
            productId: typeof data.product_id === "string" ? data.product_id : null,
            productSlug,
            burstCreditsDeducted: creditsToDeduct,
          },
        })
        .onConflictDoNothing()
        .returning({ id: billingEvents.id });

      if (inserted.length === 0) {
        return { applied: false, reason: "duplicate" as const };
      }

      if (creditsToDeduct > 0) {
        await tx
          .update(workspaceBilling)
          .set({
            burstCreditsBalance: sql`GREATEST(0, ${workspaceBilling.burstCreditsBalance} - ${creditsToDeduct})`,
            updatedAt: new Date(),
          })
          .where(eq(workspaceBilling.workspaceId, workspaceId));
      }

      return { applied: true, burstCreditsDeducted: creditsToDeduct };
    });

    return c.json({ received: true, type: event.type, ...outcome }, 200);
  }

  return c.json(
    { received: true, ignored: true, type: event.type ?? "unknown" },
    200
  );
  });

  return routes;
}

export const webhooksRoutes = createWebhooksRoutes();
