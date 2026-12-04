import {
  isCloudMode,
  PROVIDER_METADATA,
  type PlanTier,
  type ProviderKey,
} from "@parrotrank/core";
import {
  and,
  assertCloudEntitlement,
  assertSpendWithinCap,
  decryptSecret,
  eq,
  getDb,
  workspaceSecrets,
  type CloudEntitlementResult,
  type SpendCapResult,
} from "@parrotrank/db";

export type ProviderBillingFeature = "ai_probe" | "content_generation";

export type ProviderKeySource =
  | "byok"
  | "platform"
  | "env"
  | "denied"
  | "missing";

export interface ResolvedProviderKeyResult {
  apiKey: string | null;
  source: ProviderKeySource;
  deniedCode?: string;
  deniedReason?: string;
  entitlement?: CloudEntitlementResult;
  spendCap?: SpendCapResult;
}

export interface StoredWorkspaceSecret {
  encryptedKey: string;
  iv: string;
}

export interface ResolveProviderKeyDeps {
  isCloudMode: () => boolean;
  findWorkspaceSecret: (
    workspaceId: string,
    provider: ProviderKey
  ) => Promise<StoredWorkspaceSecret | null>;
  decryptWorkspaceSecret: (
    payload: StoredWorkspaceSecret,
    workspaceId: string,
    provider: ProviderKey
  ) => string;
  assertCloudEntitlement: (
    workspaceId: string,
    feature: ProviderBillingFeature
  ) => Promise<CloudEntitlementResult>;
  assertSpendWithinCap: (
    workspaceId: string,
    planTier: PlanTier
  ) => Promise<SpendCapResult>;
  env: Record<string, string | undefined>;
}

export interface ResolveProviderKeyOptions {
  feature?: ProviderBillingFeature;
  /** Optional pre-fetched entitlement result to avoid redundant DB queries within a job. */
  entitlement?: CloudEntitlementResult;
  /** Optional pre-fetched spend cap check to avoid redundant DB queries within a job. */
  spendCap?: SpendCapResult;
  /** Optional dependency overrides for unit testing. */
  deps?: Partial<ResolveProviderKeyDeps>;
}

function readEnvProviderKey(
  provider: ProviderKey,
  env: Record<string, string | undefined>
): string | null {
  if (provider === "dataforseo") {
    const login = env.DATAFORSEO_LOGIN?.trim();
    const password = env.DATAFORSEO_PASSWORD?.trim();
    return login && password ? `${login}:${password}` : null;
  }
  const envVar = PROVIDER_METADATA[provider].envVar;
  const val = env[envVar]?.trim();
  return val && val.length > 0 ? val : null;
}

async function defaultFindWorkspaceSecret(
  workspaceId: string,
  provider: ProviderKey
): Promise<StoredWorkspaceSecret | null> {
  const db = getDb();
  const [secretRow] = await db
    .select({
      encryptedKey: workspaceSecrets.encryptedKey,
      iv: workspaceSecrets.iv,
    })
    .from(workspaceSecrets)
    .where(
      and(
        eq(workspaceSecrets.workspaceId, workspaceId),
        eq(workspaceSecrets.provider, provider),
        eq(workspaceSecrets.isActive, true)
      )
    )
    .limit(1);

  return secretRow ?? null;
}

/**
 * Decrypts a stored workspace BYOK secret, preferring AAD bound to `${workspaceId}:${provider}`
 * and falling back to legacy non-AAD ciphertexts for backward compatibility.
 */
export function decryptWorkspaceSecret(
  payload: StoredWorkspaceSecret,
  workspaceId: string,
  provider: ProviderKey
): string {
  try {
    return decryptSecret(payload, { aad: `${workspaceId}:${provider}` });
  } catch {
    return decryptSecret(payload);
  }
}

const DEFAULT_DEPS: ResolveProviderKeyDeps = {
  isCloudMode: () => isCloudMode(),
  findWorkspaceSecret: defaultFindWorkspaceSecret,
  decryptWorkspaceSecret,
  assertCloudEntitlement: (workspaceId, feature) =>
    assertCloudEntitlement(workspaceId, feature),
  assertSpendWithinCap: (workspaceId, planTier) =>
    assertSpendWithinCap(workspaceId, planTier),
  env: process.env,
};

/**
 * Resolves the active API key for a provider along with its origin / denial metadata:
 * - In Cloud mode:
 *   1. Strictly verifies `assertCloudEntitlement(workspaceId, feature)` first.
 *      If denied (free, revoked, past_due, expired/null trial, missing billing), NEVER returns platform keys.
 *   2. Allows an optional workspace-owned BYOK override from `workspaceSecrets` for entitled workspaces.
 *   3. Before returning ANY platform-managed environment key, strictly verifies
 *      `assertSpendWithinCap(workspaceId, entitlement.planTier)`. If global or workspace daily USD
 *      spend cap is exceeded, returns `apiKey: null` (`source: "denied"`) and NEVER falls back to platform keys.
 * - In Self-Hosted mode:
 *   Prefers workspace BYOK encrypted secret in Postgres, falling back to host environment variable.
 */
export async function resolveProviderKeyWithMeta(
  workspaceId: string,
  provider: ProviderKey,
  options?: ResolveProviderKeyOptions
): Promise<ResolvedProviderKeyResult> {
  const deps: ResolveProviderKeyDeps = {
    ...DEFAULT_DEPS,
    ...(options?.deps ?? {}),
    env: options?.deps?.env ?? process.env,
  };
  const feature: ProviderBillingFeature = options?.feature ?? "ai_probe";

  if (deps.isCloudMode()) {
    const entitlement =
      options?.entitlement ??
      (await deps.assertCloudEntitlement(workspaceId, feature));

    if (!entitlement.allowed) {
      console.warn(
        `[parrotrank/worker] Cloud provider key denied (entitlement): workspace=${workspaceId} provider=${provider} feature=${feature} code=${entitlement.code}`
      );
      return {
        apiKey: null,
        source: "denied",
        deniedCode: entitlement.code,
        deniedReason: entitlement.reason,
        entitlement,
      };
    }

    // Optional workspace-owned BYOK override for entitled Cloud workspaces.
    const byokRow = await deps.findWorkspaceSecret(workspaceId, provider);
    if (byokRow) {
      const decrypted = deps.decryptWorkspaceSecret(
        byokRow,
        workspaceId,
        provider
      );
      if (decrypted.trim().length > 0) {
        return {
          apiKey: decrypted,
          source: "byok",
          entitlement,
        };
      }
    }

    const spendCap =
      options?.spendCap ??
      (await deps.assertSpendWithinCap(workspaceId, entitlement.planTier));

    if (!spendCap.allowed) {
      console.warn(
        `[parrotrank/worker] Cloud provider key denied (spend cap): workspace=${workspaceId} provider=${provider} feature=${feature} code=${spendCap.code}`
      );
      return {
        apiKey: null,
        source: "denied",
        deniedCode: spendCap.code,
        deniedReason: spendCap.reason,
        entitlement,
        spendCap,
      };
    }

    const platformKey = readEnvProviderKey(provider, deps.env);
    if (!platformKey) {
      return {
        apiKey: null,
        source: "missing",
        entitlement,
        spendCap,
      };
    }

    return {
      apiKey: platformKey,
      source: "platform",
      entitlement,
      spendCap,
    };
  }

  // Self-hosted (BYOK) mode: prefer workspace secret, fall back to host env var
  const secretRow = await deps.findWorkspaceSecret(workspaceId, provider);
  if (secretRow) {
    const decrypted = deps.decryptWorkspaceSecret(
      secretRow,
      workspaceId,
      provider
    );
    if (decrypted.trim().length > 0) {
      return {
        apiKey: decrypted,
        source: "byok",
      };
    }
  }

  const envKey = readEnvProviderKey(provider, deps.env);
  if (!envKey) {
    return {
      apiKey: null,
      source: "missing",
    };
  }

  return {
    apiKey: envKey,
    source: "env",
  };
}

/**
 * Resolves the active API key for a provider, returning `null` if missing or denied by
 * Cloud entitlement / daily spend circuit breakers.
 */
export async function resolveProviderKey(
  workspaceId: string,
  provider: ProviderKey,
  options?: ResolveProviderKeyOptions
): Promise<string | null> {
  const result = await resolveProviderKeyWithMeta(
    workspaceId,
    provider,
    options
  );
  return result.apiKey;
}
