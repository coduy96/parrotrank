import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { isCloudMode } from "@parrotrank/core";
import { getDb } from "@parrotrank/db";
import * as schema from "@parrotrank/db/schema";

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

const trustedOrigins = [
  process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  process.env.BETTER_AUTH_URL ?? "http://localhost:4000",
];

export const auth = betterAuth({
  appName: "ParrotRank",
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:4000",
  secret:
    process.env.BETTER_AUTH_SECRET ??
    "dev-only-change-me-parrotrank-secret-32-chars",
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
      allowUserToCreateOrganization: true,
    }),
  ],
  advanced: {
    useSecureCookies:
      process.env.NODE_ENV === "production" &&
      (process.env.BETTER_AUTH_URL ?? "").startsWith("https://"),
  },
});

export function isPolarBillingEnabled(): boolean {
  return isCloudMode() && Boolean(process.env.POLAR_ACCESS_TOKEN);
}
