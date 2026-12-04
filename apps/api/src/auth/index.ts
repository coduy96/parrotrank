import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { isCloudMode } from "@parrotrank/core";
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

const socialProviders: Record<string, { clientId: string; clientSecret: string }> =
  {};

if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
  socialProviders.github = {
    clientId: process.env.GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_CLIENT_SECRET,
  };
}

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  socialProviders.google = {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  };
}

const trustedOrigins = Array.from(
  new Set(
    [
      process.env.NEXT_PUBLIC_APP_URL,
      process.env.BETTER_AUTH_URL,
      ...(process.env.NODE_ENV !== "production"
        ? ["http://localhost:3000", "http://localhost:4000"]
        : []),
    ]
      .filter((v): v is string => Boolean(v?.trim()))
      .map((v) => v.trim().replace(/\/+$/, ""))
  )
);

export const auth = betterAuth({
  appName: "ParrotRank",
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:4000",
  secret: resolveBetterAuthSecret(),
  trustedOrigins,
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
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  socialProviders,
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
