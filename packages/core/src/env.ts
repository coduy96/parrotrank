import { getParrotRankMode, type ParrotRankMode } from "./config.js";

export type SocialAuthProvider = "google" | "github";

export interface AuthProviderAvailability {
  google: boolean;
  github: boolean;
  configured: SocialAuthProvider[];
  partialProviders: SocialAuthProvider[];
}

export interface RuntimeEnvReport {
  ok: boolean;
  mode: ParrotRankMode;
  errors: string[];
  warnings: string[];
  configuredProviders: string[];
  configuredAuthProviders: SocialAuthProvider[];
  githubAppConfigured: boolean;
  polarConfigured: boolean;
}

/**
 * Checks whether Google and GitHub OAuth credentials are completely or partially configured.
 */
export function inspectAuthProviders(
  env: Record<string, string | undefined> = process.env
): AuthProviderAvailability {
  const hasGoogleId = Boolean(env.GOOGLE_CLIENT_ID?.trim());
  const hasGoogleSecret = Boolean(env.GOOGLE_CLIENT_SECRET?.trim());
  const hasGithubId = Boolean(env.GITHUB_CLIENT_ID?.trim());
  const hasGithubSecret = Boolean(env.GITHUB_CLIENT_SECRET?.trim());

  const google = hasGoogleId && hasGoogleSecret;
  const github = hasGithubId && hasGithubSecret;

  const configured: SocialAuthProvider[] = [];
  if (google) configured.push("google");
  if (github) configured.push("github");

  const partialProviders: SocialAuthProvider[] = [];
  if (hasGoogleId !== hasGoogleSecret) partialProviders.push("google");
  if (hasGithubId !== hasGithubSecret) partialProviders.push("github");

  return {
    google,
    github,
    configured,
    partialProviders,
  };
}

const DEFAULT_ENCRYPTION_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const PLACEHOLDER_SECRET_MARKERS = [
  "change-me",
  "replace-with",
  "dev-secret",
  "example",
];

export function validateRuntimeEnv(
  env: Record<string, string | undefined> = process.env
): RuntimeEnvReport {
  const isProd = env.NODE_ENV === "production";
  const errors: string[] = [];
  const warnings: string[] = [];

  // 0. PARROTRANK_MODE fail-closed validation
  const rawMode = env.PARROTRANK_MODE?.trim();
  let mode: ParrotRankMode = "self_hosted";
  if (rawMode && rawMode !== "cloud" && rawMode !== "self_hosted") {
    errors.push(
      `PARROTRANK_MODE="${rawMode}" is invalid. Must be exact "cloud" or "self_hosted".`
    );
  } else {
    mode = getParrotRankMode(rawMode, env.NODE_ENV);
  }

  // 1. DATABASE_URL
  const dbUrl = env.DATABASE_URL?.trim() ?? "";
  if (!dbUrl) {
    errors.push("DATABASE_URL is required (PostgreSQL 16+ connection string).");
  } else if (!/^postgres(ql)?:\/\//i.test(dbUrl)) {
    errors.push("DATABASE_URL must start with postgresql:// or postgres://.");
  }

  // 2. BETTER_AUTH_SECRET
  const authSecret = env.BETTER_AUTH_SECRET?.trim() ?? "";
  if (!authSecret || authSecret.length < 32) {
    errors.push(
      "BETTER_AUTH_SECRET must be at least 32 characters (generate with: openssl rand -hex 32)."
    );
  } else if (
    PLACEHOLDER_SECRET_MARKERS.some((m) =>
      authSecret.toLowerCase().includes(m)
    )
  ) {
    const msg =
      "BETTER_AUTH_SECRET appears to be a default placeholder. Generate a unique secret with: openssl rand -hex 32.";
    if (isProd) {
      errors.push(msg);
    } else {
      warnings.push(msg);
    }
  }

  // 3. ENCRYPTION_KEY (32-byte hex = 64 hex chars for AES-256-GCM BYOK vault)
  const encKey = env.ENCRYPTION_KEY?.trim() ?? "";
  if (!/^[0-9a-fA-F]{64}$/.test(encKey)) {
    errors.push(
      "ENCRYPTION_KEY must be a 64-character hex string (32 bytes for AES-256-GCM; generate with: openssl rand -hex 32)."
    );
  } else if (encKey.toLowerCase() === DEFAULT_ENCRYPTION_KEY) {
    const msg =
      "ENCRYPTION_KEY is still using the example key. Generate a unique 32-byte hex key for production.";
    if (isProd) {
      errors.push(msg);
    } else {
      warnings.push(msg);
    }
  }

  // 4. Configured AI / SERP providers
  const configuredProviders: string[] = [];
  if (env.OPENAI_API_KEY?.trim()) configuredProviders.push("openai");
  if (env.PERPLEXITY_API_KEY?.trim()) configuredProviders.push("perplexity");
  if (env.ANTHROPIC_API_KEY?.trim()) configuredProviders.push("anthropic");
  if (env.DATAFORSEO_LOGIN?.trim() && env.DATAFORSEO_PASSWORD?.trim()) {
    configuredProviders.push("dataforseo");
  }
  if (env.SERPER_API_KEY?.trim()) configuredProviders.push("serper");
  if (env.FIRECRAWL_API_KEY?.trim()) configuredProviders.push("firecrawl");

  if (configuredProviders.length === 0) {
    warnings.push(
      "No platform AI/SERP API keys set in env — configure BYOK keys in Workspace Settings to run live LLM probes."
    );
  }

  // 5. OAuth social login (Google & GitHub)
  const authAvailability = inspectAuthProviders(env);
  if (authAvailability.partialProviders.includes("google")) {
    warnings.push(
      "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must both be set to enable Google sign-in."
    );
  }
  if (authAvailability.partialProviders.includes("github")) {
    warnings.push(
      "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must both be set to enable GitHub sign-in."
    );
  }

  // 6. GitHub App & Polar Cloud billing
  const githubAppConfigured = Boolean(
    env.GITHUB_APP_ID?.trim() && env.GITHUB_APP_PRIVATE_KEY?.trim()
  );
  const polarConfigured = Boolean(
    env.POLAR_ACCESS_TOKEN?.trim() && env.POLAR_WEBHOOK_SECRET?.trim()
  );

  if (mode === "cloud" && !polarConfigured) {
    warnings.push(
      "PARROTRANK_MODE=cloud is active but POLAR_ACCESS_TOKEN or POLAR_WEBHOOK_SECRET is unset."
    );
  }

  return {
    ok: errors.length === 0,
    mode,
    errors,
    warnings,
    configuredProviders,
    configuredAuthProviders: authAvailability.configured,
    githubAppConfigured,
    polarConfigured,
  };
}

export function assertValidRuntimeEnv(
  serviceName: string,
  env: Record<string, string | undefined> = process.env
): RuntimeEnvReport {
  const report = validateRuntimeEnv(env);
  for (const warn of report.warnings) {
    console.warn(`[${serviceName}] ENV WARN: ${warn}`);
  }
  if (!report.ok) {
    for (const err of report.errors) {
      console.error(`[${serviceName}] ENV ERROR: ${err}`);
    }
    throw new Error(
      `[${serviceName}] Invalid runtime environment (${report.errors.length} error(s)). Fix .env and restart.`
    );
  }
  return report;
}
