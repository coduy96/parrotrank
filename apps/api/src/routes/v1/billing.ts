import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import {
  getParrotRankMode,
  getPlanLimits,
  isCloudMode,
  PLAN_LIMITS,
  sanitizeUpstreamError,
  type PlanTier,
} from "@parrotrank/core";
import {
  and,
  billingEvents,
  desc,
  eq,
  getDb,
  isNotNull,
  isNull,
  ne,
  workspaceBilling,
} from "@parrotrank/db";
import { requireAuth, type AppVariables } from "../../middleware/auth.js";
import {
  applyPolarRetentionDiscount,
  createPolarCheckoutSession,
  createPolarPortalSession,
  isPolarDiscountId,
  resolvePolarProductId,
  type PolarProductSlug,
} from "../../billing/polar.js";
import { authorizeWorkspaceAccess } from "./guards.js";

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

/**
 * Returns a safe, public human-readable coupon label without ever exposing
 * internal Polar discount UUIDs or `disc_*` identifiers to clients.
 */
export function getPublicCouponLabel(
  rawEnvValue: string | undefined | null,
  fallbackCode: string
): string {
  const trimmed = rawEnvValue?.trim();
  if (!trimmed || isPolarDiscountId(trimmed)) {
    return fallbackCode;
  }
  return trimmed;
}

export interface BillingRouteDeps {
  applyRetentionDiscountFn?: typeof applyPolarRetentionDiscount;
  getDbFn?: typeof getDb;
  authorizeWorkspaceFn?: typeof authorizeWorkspaceAccess;
  authMiddleware?: MiddlewareHandler<{ Variables: AppVariables }>;
}

export function createBillingRoutes(deps: BillingRouteDeps = {}) {
  const applyRetentionDiscountFn =
    deps.applyRetentionDiscountFn ?? applyPolarRetentionDiscount;
  const getDbFn = deps.getDbFn ?? getDb;
  const authorizeWorkspaceFn =
    deps.authorizeWorkspaceFn ?? authorizeWorkspaceAccess;
  const authMiddleware = deps.authMiddleware ?? requireAuth;

  const routes = new Hono<{ Variables: AppVariables }>();

  routes.use("*", authMiddleware);

  routes.get("/workspaces/:workspaceId/billing", async (c) => {
    const authUser = c.get("authUser");
    const workspaceId = c.req.param("workspaceId");
    const access = await authorizeWorkspaceFn(authUser, workspaceId);
    if (!access.ok) return c.json({ error: access.error }, access.status);

    const db = getDbFn();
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

    const defaultTier: PlanTier = isCloudMode() ? "free" : "self_hosted";
    const defaultStatus = isCloudMode() ? "free" : "active";
    const tier = (billing?.planTier ?? defaultTier) as PlanTier;

    return c.json({
      mode: getParrotRankMode(),
      polarConfigured: Boolean(process.env.POLAR_ACCESS_TOKEN),
      launchCouponCode: getPublicCouponLabel(
        process.env.POLAR_DISCOUNT_LAUNCH_20,
        "LAUNCH20"
      ),
      billing: {
        workspaceId,
        planTier: tier,
        billingInterval: billing?.billingInterval ?? "month",
        status: billing?.status ?? defaultStatus,
        trialEndsAt: billing?.trialEndsAt ?? null,
        currentPeriodEnd: billing?.currentPeriodEnd ?? null,
        monthlyGenerationsUsed: billing?.monthlyGenerationsUsed ?? 0,
        burstCreditsBalance: billing?.burstCreditsBalance ?? 0,
        hasPolarCustomer: Boolean(billing?.polarCustomerId),
        saveOfferRedeemed: Boolean(billing?.saveOfferRedeemedAt),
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

  routes.post("/workspaces/:workspaceId/billing/checkout", async (c) => {
    const authUser = c.get("authUser");
    const workspaceId = c.req.param("workspaceId");
    const access = await authorizeWorkspaceFn(authUser, workspaceId, {
      requireAdmin: true,
    });
    if (!access.ok) return c.json({ error: access.error }, access.status);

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
          error: sanitizeUpstreamError(
            err,
            "Failed to initialize Polar checkout session"
          ),
          polarConfigured: Boolean(process.env.POLAR_ACCESS_TOKEN),
        },
        503
      );
    }
  });

  routes.post("/workspaces/:workspaceId/billing/save-offer", async (c) => {
    const authUser = c.get("authUser");
    const workspaceId = c.req.param("workspaceId");
    const access = await authorizeWorkspaceFn(authUser, workspaceId, {
      requireAdmin: true,
    });
    if (!access.ok) return c.json({ error: access.error }, access.status);

    const body = await c.req.json().catch(() => ({}));
    const parsed = saveOfferSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

    const db = getDbFn();

    // Atomic one-time redemption guard: requires an active Polar subscription
    // and prevents concurrent or repeated claims before burning saveOfferRedeemedAt.
    const [claimed] = await db
      .update(workspaceBilling)
      .set({
        saveOfferRedeemedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(workspaceBilling.workspaceId, workspaceId),
          isNull(workspaceBilling.saveOfferRedeemedAt),
          isNotNull(workspaceBilling.polarSubscriptionId),
          ne(workspaceBilling.polarSubscriptionId, "")
        )
      )
      .returning();

    if (!claimed) {
      const [existing] = await db
        .select({
          workspaceId: workspaceBilling.workspaceId,
          polarSubscriptionId: workspaceBilling.polarSubscriptionId,
          saveOfferRedeemedAt: workspaceBilling.saveOfferRedeemedAt,
        })
        .from(workspaceBilling)
        .where(eq(workspaceBilling.workspaceId, workspaceId))
        .limit(1);

      if (!existing) {
        return c.json(
          { error: "No billing record found for this workspace." },
          404
        );
      }
      if (existing.saveOfferRedeemedAt) {
        return c.json(
          {
            error:
              "Retention save offer has already been redeemed for this workspace.",
          },
          409
        );
      }
      if (!existing.polarSubscriptionId?.trim()) {
        return c.json(
          {
            error:
              "An active Polar subscription is required to redeem the retention save offer.",
          },
          400
        );
      }
      return c.json(
        {
          error:
            "Retention save offer has already been redeemed for this workspace.",
        },
        409
      );
    }

    const rawSaveDiscount = process.env.POLAR_DISCOUNT_SAVE_50?.trim() ?? "";
    const publicDiscountLabel = getPublicCouponLabel(
      rawSaveDiscount,
      "SAVE50X3"
    );

    let appliedOnPolar = false;
    if (claimed.polarSubscriptionId && isPolarDiscountId(rawSaveDiscount)) {
      appliedOnPolar = await applyRetentionDiscountFn(
        claimed.polarSubscriptionId,
        rawSaveDiscount
      );
      if (!appliedOnPolar) {
        // Roll back redemption lock so a transient Polar failure doesn't burn the one-time offer
        await db
          .update(workspaceBilling)
          .set({
            saveOfferRedeemedAt: null,
            updatedAt: new Date(),
          })
          .where(eq(workspaceBilling.workspaceId, workspaceId));
        return c.json(
          { error: "Unable to apply retention discount on Polar right now." },
          503
        );
      }
    }

    await db.insert(billingEvents).values({
      workspaceId,
      eventType: "retention_save_accepted",
      icpSegment: parsed.data.icpSegment ?? "unknown",
      amountCents: 0,
      metadata: {
        offer: "50_percent_off_3_months",
        discountCode: publicDiscountLabel,
        appliedOnPolar,
        reason: parsed.data.reason ?? null,
      },
    });

    return c.json({
      saved: true,
      offer: "50% off for the next 3 months",
      discountCode: publicDiscountLabel,
      appliedOnPolar,
    });
  });

  routes.post("/workspaces/:workspaceId/billing/portal", async (c) => {
    const authUser = c.get("authUser");
    const workspaceId = c.req.param("workspaceId");
    const access = await authorizeWorkspaceFn(authUser, workspaceId, {
      requireAdmin: true,
    });
    if (!access.ok) return c.json({ error: access.error }, access.status);

    const db = getDbFn();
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
        {
          error: sanitizeUpstreamError(err, "Portal session failed"),
        },
        503
      );
    }
  });

  routes.get(
    "/workspaces/:workspaceId/billing/cohort-metrics",
    async (c) => {
      const authUser = c.get("authUser");
      const workspaceId = c.req.param("workspaceId");
      const access = await authorizeWorkspaceFn(authUser, workspaceId);
      if (!access.ok) return c.json({ error: access.error }, access.status);

      const db = getDbFn();
      const events = await db
        .select()
        .from(billingEvents)
        .where(eq(billingEvents.workspaceId, workspaceId))
        .orderBy(desc(billingEvents.createdAt));

      const byCohort = new Map<
        string,
        {
          paidOrders: number;
          revenueCents: number;
          retentionSaves: number;
          revocations: number;
        }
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

  return routes;
}

export const billingRoutes = createBillingRoutes();
