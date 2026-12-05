import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { inspectAuthProviders, isCloudMode } from "@parrotrank/core";
import { getDb } from "@parrotrank/db";
import * as schema from "@parrotrank/db/schema";

const DEV_FALLBACK_AUTH_SECRET =
  "dev-only-change-me-parrotrank-secret-32-chars";

const PLACEHOLDER_SECRET_MARKERS = [
  "change-me",
  "replace-with",
  "dev-secret",
  "dev-only",
  "example",
];

export function resolveBetterAuthSecret(
  env: Record<string, string | undefined> = process.env
): string {
  const secret = env.BETTER_AUTH_SECRET?.trim() ?? "";
  if (env.NODE_ENV === "production") {
    if (!secret || secret.length < 32) {
      throw new Error(
        "BETTER_AUTH_SECRET must be set to a unique secret of at least 32 characters in production."
      );
    }
    if (
      PLACEHOLDER_SECRET_MARKERS.some((marker) =>
        secret.toLowerCase().includes(marker)
      )
    ) {
      throw new Error(
        "BETTER_AUTH_SECRET must not use a placeholder value in production."
      );
    }
    return secret;
  }
  return secret || DEV_FALLBACK_AUTH_SECRET;
}

export interface SocialProviderConfigs {
  github?: {
    clientId: string;
    clientSecret: string;
  };
  google?: {
    clientId: string;
    clientSecret: string;
    prompt: "select_account";
  };
}

/**
 * Resolves configured Google and GitHub OAuth social providers from environment variables.
 */
export function resolveSocialProviders(
  env: Record<string, string | undefined> = process.env
): SocialProviderConfigs {
  const availability = inspectAuthProviders(env);
  const providers: SocialProviderConfigs = {};

  if (availability.github) {
    providers.github = {
      clientId: env.GITHUB_CLIENT_ID!.trim(),
      clientSecret: env.GITHUB_CLIENT_SECRET!.trim(),
    };
  }

  if (availability.google) {
    providers.google = {
      clientId: env.GOOGLE_CLIENT_ID!.trim(),
      clientSecret: env.GOOGLE_CLIENT_SECRET!.trim(),
      prompt: "select_account",
    };
  }

  return providers;
}

/**
 * Resolves Better Auth trusted origins across app URL, auth URL, extra CORS origins, and local dev.
 */
export function resolveTrustedOrigins(
  env: Record<string, string | undefined> = process.env
): string[] {
  const extraCorsOrigins = (env.CORS_ORIGINS ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

  return Array.from(
    new Set(
      [
        env.NEXT_PUBLIC_APP_URL,
        env.BETTER_AUTH_URL,
        ...extraCorsOrigins,
        ...(env.NODE_ENV !== "production"
          ? [
              "http://localhost:3000",
              "http://localhost:4000",
              "http://127.0.0.1:3000",
              "http://127.0.0.1:4000",
            ]
          : []),
      ]
        .filter((v): v is string => Boolean(v?.trim()))
        .map((v) => v.trim().replace(/\/+$/, ""))
    )
  );
}

/**
 * Resolves the ParrotRank web /auth URL where Better Auth routes OAuth callback errors.
 */
export function resolveAuthErrorUrl(
  env: Record<string, string | undefined> = process.env
): string {
  const appOrigin = (
    env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${appOrigin}/auth`;
}

export const AUTH_BEHAVIOR_CONFIG = {
  emailAndPassword: {
    enabled: false,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  account: {
    encryptOAuthTokens: true,
    updateAccountOnSignIn: true,
    accountLinking: {
      enabled: true,
      requireLocalEmailVerified: true,
    },
  },
} as const;

export const auth = betterAuth({
  appName: "ParrotRank",
  baseURL: (process.env.BETTER_AUTH_URL?.trim() || "http://localhost:4000").replace(
    /\/+$/,
    ""
  ),
  secret: resolveBetterAuthSecret(),
  trustedOrigins: resolveTrustedOrigins(),
  database: drizzleAdapter(getDb(), {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      organization: schema.organization,
      member: schema.member,
      invitation: schema.invitation,
    },
  }),
  emailAndPassword: AUTH_BEHAVIOR_CONFIG.emailAndPassword,
  socialProviders: resolveSocialProviders(),
  session: AUTH_BEHAVIOR_CONFIG.session,
  account: {
    ...AUTH_BEHAVIOR_CONFIG.account,
  },
  onAPIError: {
    errorURL: resolveAuthErrorUrl(),
  },
  user: {
    additionalFields: {
      icpSegment: {
        type: "string",
        required: false,
      },
    },
  },
  plugins: [
    organization({
      allowUserToCreateOrganization: !isCloudMode(),
      requireEmailVerificationOnInvitation: true,
    }),
  ],
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
  },
});

export function isPolarBillingEnabled(): boolean {
  return isCloudMode() && Boolean(process.env.POLAR_ACCESS_TOKEN);
}
