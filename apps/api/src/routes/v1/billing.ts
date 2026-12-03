import { Hono } from "hono";
import { z } from "zod";
import {
  getParrotRankMode,
  getPlanLimits,
  isCloudMode,
  PLAN_LIMITS,
  type PlanTier,
} from "@parrotrank/core";
import {
  billingEvents,
  desc,
  eq,
  getDb,
  workspaceBilling,
} from "@parrotrank/db";
import {
  assertWorkspaceMember,
  requireAuth,
  type AppVariables,
} from "../../middleware/auth.js";
import {
  applyPolarRetentionDiscount,
  createPolarCheckoutSession,
  createPolarPortalSession,
  resolvePolarProductId,
  type PolarProductSlug,
} from "../../billing/polar.js";

const checkoutSchema = z.object({
  slug: z.enum([
    "starter-monthly",
    "starter-yearly",
    "growth-monthly",
    "growth-yearly",
    "agency-monthly",
    "agency-yearly",
    "burst-25",
    "burst-75",
  ]),
  icpSegment: z
    .enum(["ai_agent_builder", "saas_founder", "agency", "developer"])
    .optional(),
});

const saveOfferSchema = z.object({
  reason: z.string().trim().max(300).optional(),
  icpSegment: z.string().trim().max(80).optional(),
});

export const billingRoutes = new Hono<{ Variables: AppVariables }>();

billingRoutes.use("*", requireAuth);

billingRoutes.get("/workspaces/:workspaceId/billing", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const db = getDb();
  const [billing] = await db
    .select()
    .from(workspaceBilling)
    .where(eq(workspaceBilling.workspaceId, workspaceId))
    .limit(1);

  const events = await db
    .select()
    .from(billingEvents)
    .where(eq(billingEvents.workspaceId, workspaceId))
    .orderBy(desc(billingEvents.createdAt))
    .limit(25);

  const tier = (billing?.planTier ??
    (isCloudMode() ? "starter" : "self_hosted")) as PlanTier;

  return c.json({
    mode: getParrotRankMode(),
    polarConfigured: Boolean(process.env.POLAR_ACCESS_TOKEN),
    launchCouponCode: process.env.POLAR_DISCOUNT_LAUNCH_20 ?? "LAUNCH20",
    billing: {
      workspaceId,
      planTier: tier,
      billingInterval: billing?.billingInterval ?? "month",
      status: billing?.status ?? "active",
      trialEndsAt: billing?.trialEndsAt ?? null,
      currentPeriodEnd: billing?.currentPeriodEnd ?? null,
      monthlyGenerationsUsed: billing?.monthlyGenerationsUsed ?? 0,
      burstCreditsBalance: billing?.burstCreditsBalance ?? 0,
      hasPolarCustomer: Boolean(billing?.polarCustomerId),
      limits: getPlanLimits(tier),
    },
    plans: PLAN_LIMITS,
    availableProducts: {
      "starter-monthly": Boolean(resolvePolarProductId("starter-monthly")),
      "starter-yearly": Boolean(resolvePolarProductId("starter-yearly")),
      "growth-monthly": Boolean(resolvePolarProductId("growth-monthly")),
      "growth-yearly": Boolean(resolvePolarProductId("growth-yearly")),
      "agency-monthly": Boolean(resolvePolarProductId("agency-monthly")),
      "agency-yearly": Boolean(resolvePolarProductId("agency-yearly")),
      "burst-25": Boolean(resolvePolarProductId("burst-25")),
      "burst-75": Boolean(resolvePolarProductId("burst-75")),
    },
    recentEvents: events,
  });
});

billingRoutes.post("/workspaces/:workspaceId/billing/checkout", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const body = await c.req.json().catch(() => null);
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  ).replace(/\/+$/, "");

  try {
    const session = await createPolarCheckoutSession({
      slug: parsed.data.slug as PolarProductSlug,
      workspaceId,
      customerEmail: authUser.email,
      customerName: authUser.name,
      embedOrigin: appUrl,
      successUrl: `${appUrl}/app/settings?checkout=success&slug=${parsed.data.slug}`,
      applyLaunchCoupon: true,
      icpSegment: parsed.data.icpSegment,
    });
    return c.json({ checkout: session }, 201);
  } catch (err) {
    return c.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to initialize Polar checkout session",
        polarConfigured: Boolean(process.env.POLAR_ACCESS_TOKEN),
      },
      503
    );
  }
});

billingRoutes.post("/workspaces/:workspaceId/billing/save-offer", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const body = await c.req.json().catch(() => ({}));
  const parsed = saveOfferSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  const db = getDb();
  const [billing] = await db
    .select()
    .from(workspaceBilling)
    .where(eq(workspaceBilling.workspaceId, workspaceId))
    .limit(1);

  const saveDiscount = process.env.POLAR_DISCOUNT_SAVE_50 ?? "SAVE50X3";
  let appliedOnPolar = false;
  if (billing?.polarSubscriptionId && saveDiscount.startsWith("disc_")) {
    appliedOnPolar = await applyPolarRetentionDiscount(
      billing.polarSubscriptionId,
      saveDiscount
    );
  }

  await db.insert(billingEvents).values({
    workspaceId,
    eventType: "retention_save_accepted",
    icpSegment: parsed.data.icpSegment ?? "unknown",
    amountCents: 0,
    metadata: {
      offer: "50_percent_off_3_months",
      discountCode: saveDiscount,
      appliedOnPolar,
      reason: parsed.data.reason ?? null,
    },
  });

  return c.json({
    saved: true,
    offer: "50% off for the next 3 months",
    discountCode: saveDiscount,
    appliedOnPolar,
  });
});

billingRoutes.post("/workspaces/:workspaceId/billing/portal", async (c) => {
  const authUser = c.get("authUser");
  const workspaceId = c.req.param("workspaceId");
  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership) return c.json({ error: "Forbidden" }, 403);

  const db = getDb();
  const [billing] = await db
    .select()
    .from(workspaceBilling)
    .where(eq(workspaceBilling.workspaceId, workspaceId))
    .limit(1);

  if (!billing?.polarCustomerId) {
    return c.json(
      { error: "No active Polar customer record for this workspace yet." },
      404
    );
  }

  try {
    const portal = await createPolarPortalSession(billing.polarCustomerId);
    return c.json(portal);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "Portal session failed" },
      503
    );
  }
});

billingRoutes.get(
  "/workspaces/:workspaceId/billing/cohort-metrics",
  async (c) => {
    const authUser = c.get("authUser");
    const workspaceId = c.req.param("workspaceId");
    const membership = await assertWorkspaceMember(authUser.id, workspaceId);
    if (!membership) return c.json({ error: "Forbidden" }, 403);

    const db = getDb();
    const events = await db
      .select()
      .from(billingEvents)
      .where(eq(billingEvents.workspaceId, workspaceId))
      .orderBy(desc(billingEvents.createdAt));

    const byCohort = new Map<
      string,
      { paidOrders: number; revenueCents: number; retentionSaves: number; revocations: number }
    >();

    for (const ev of events) {
      const seg = ev.icpSegment ?? "unclassified";
      const cur = byCohort.get(seg) ?? {
        paidOrders: 0,
        revenueCents: 0,
        retentionSaves: 0,
        revocations: 0,
      };
      if (ev.eventType === "order.paid") {
        cur.paidOrders += 1;
        cur.revenueCents += ev.amountCents ?? 0;
      } else if (ev.eventType === "retention_save_accepted") {
        cur.retentionSaves += 1;
      } else if (ev.eventType === "subscription.revoked") {
        cur.revocations += 1;
      }
      byCohort.set(seg, cur);
    }

    return c.json({
      cohorts: Array.from(byCohort.entries()).map(([icpSegment, stats]) => ({
        icpSegment,
        ...stats,
      })),
    });
  }
);
