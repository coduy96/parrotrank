import {
  isCloudMode,
  PROVIDER_METADATA,
  type ProviderKey,
} from "@parrotrank/core";
import {
  and,
  decryptSecret,
  eq,
  getDb,
  workspaceSecrets,
} from "@parrotrank/db";

/**
 * Resolves the active API key for a provider:
 * - In Cloud mode: uses platform-managed environment keys.
 * - In Self-Hosted mode: prefers workspace BYOK encrypted secret in Postgres,
 *   falling back to host environment variable if configured.
 */
export async function resolveProviderKey(
  workspaceId: string,
  provider: ProviderKey
): Promise<string | null> {
  const envVar = PROVIDER_METADATA[provider].envVar;

  if (isCloudMode()) {
    if (provider === "dataforseo") {
      const login = process.env.DATAFORSEO_LOGIN;
      const password = process.env.DATAFORSEO_PASSWORD;
      return login && password ? `${login}:${password}` : null;
    }
    return process.env[envVar] || null;
  }

  const db = getDb();
  const [secretRow] = await db
    .select()
    .from(workspaceSecrets)
    .where(
      and(
        eq(workspaceSecrets.workspaceId, workspaceId),
        eq(workspaceSecrets.provider, provider),
        eq(workspaceSecrets.isActive, true)
      )
    )
    .limit(1);

  if (secretRow) {
    return decryptSecret({
      encryptedKey: secretRow.encryptedKey,
      iv: secretRow.iv,
    });
  }

  if (provider === "dataforseo") {
    const login = process.env.DATAFORSEO_LOGIN;
    const password = process.env.DATAFORSEO_PASSWORD;
    return login && password ? `${login}:${password}` : null;
  }
  return process.env[envVar] || null;
}
