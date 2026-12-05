import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { isAllowedOAuthRedirectUri } from "@parrotrank/core";
import {
  AUTH_BEHAVIOR_CONFIG,
  auth,
  resolveAuthErrorUrl,
  resolveBetterAuthSecret,
  resolveSocialProviders,
  resolveTrustedOrigins,
} from "./index.js";
import type { AuthUserContext } from "../middleware/auth.js";
import {
  createOAuthRoutes,
  isValidPkceCodeVerifier,
  sha256Base64Url,
  sha256Hex,
  timingSafeStringEqual,
  verifyPkceS256,
  type RegisteredOAuthClient,
} from "../routes/oauth.js";

function makePkcePair() {
  const verifier = crypto
    .randomBytes(32)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return { verifier, challenge: sha256Base64Url(verifier) };
}

test("resolveBetterAuthSecret throws in production when unset, short, or placeholder", () => {
  assert.throws(
    () => resolveBetterAuthSecret({ NODE_ENV: "production" }),
    /BETTER_AUTH_SECRET/
  );
  assert.throws(
    () =>
      resolveBetterAuthSecret({
        NODE_ENV: "production",
        BETTER_AUTH_SECRET: "short-secret",
      }),
    /at least 32 characters/
  );
  assert.throws(
    () =>
      resolveBetterAuthSecret({
        NODE_ENV: "production",
        BETTER_AUTH_SECRET: "dev-only-change-me-parrotrank-secret-32-chars",
      }),
    /placeholder/
  );

  const strongSecret = crypto.randomBytes(32).toString("hex");
  assert.equal(
    resolveBetterAuthSecret({
      NODE_ENV: "production",
      BETTER_AUTH_SECRET: strongSecret,
    }),
    strongSecret
  );

  // Non-production falls back for local dev
  assert.ok(resolveBetterAuthSecret({ NODE_ENV: "development" }).length >= 32);
});

test("OAuth redirect URI validation blocks javascript:, data:, and non-loopback http:", async () => {
  assert.equal(isAllowedOAuthRedirectUri("javascript:alert(1)//"), false);
  assert.equal(isAllowedOAuthRedirectUri("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isAllowedOAuthRedirectUri("http://evil.example/callback"), false);
  assert.equal(isAllowedOAuthRedirectUri("http://127.0.0.1:8765/callback"), true);
  assert.equal(isAllowedOAuthRedirectUri("https://claude.ai/api/mcp/auth_callback"), true);

  const oauth = createOAuthRoutes();

  for (const badUri of [
    "javascript:alert(1)//",
    "data:text/html,<h1>xss</h1>",
    "http://attacker.example/cb",
  ]) {
    const regRes = await oauth.request("/oauth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "Malicious Client",
        redirect_uris: [badUri],
      }),
    });
    assert.equal(regRes.status, 400, `Expected 400 for register URI ${badUri}`);

    const { challenge } = makePkcePair();
    const authRes = await oauth.request(
      `/oauth/authorize?response_type=code&client_id=parrotrank-cli&redirect_uri=${encodeURIComponent(
        badUri
      )}&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256`
    );
    assert.equal(authRes.status, 400, `Expected 400 for authorize URI ${badUri}`);
  }
});

test("GET /oauth/client-info verifies client registration and redirect_uri safety", async () => {
  const registeredClients = new Map<string, RegisteredOAuthClient & { redirectUris: string[] }>([
    [
      "pr_cid_claude",
      {
        clientId: "pr_cid_claude",
        name: "Claude Connector",
        isPublic: true,
        clientSecretHash: null,
        redirectUris: ["https://claude.ai/api/mcp/auth_callback"],
      },
    ],
  ]);

  const oauth = createOAuthRoutes({
    resolveClient: async (clientId, redirectUri) => {
      if (clientId === "parrotrank-cli") {
        if (
          redirectUri &&
          !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/callback$/.test(redirectUri)
        ) {
          return null;
        }
        return {
          clientId: "parrotrank-cli",
          name: "ParrotRank CLI",
          isPublic: true,
          clientSecretHash: null,
        };
      }
      const found = registeredClients.get(clientId);
      if (!found) return null;
      if (redirectUri && !found.redirectUris.includes(redirectUri)) return null;
      return found;
    },
  });

  // Valid registered HTTPS client
  const validRes = await oauth.request(
    `/oauth/client-info?client_id=pr_cid_claude&redirect_uri=${encodeURIComponent(
      "https://claude.ai/api/mcp/auth_callback"
    )}`
  );
  assert.equal(validRes.status, 200);
  assert.deepEqual(await validRes.json(), {
    valid: true,
    clientName: "Claude Connector",
    redirectUri: "https://claude.ai/api/mcp/auth_callback",
  });

  // Valid built-in CLI client
  const cliRes = await oauth.request(
    `/oauth/client-info?client_id=parrotrank-cli&redirect_uri=${encodeURIComponent(
      "http://127.0.0.1:45123/callback"
    )}`
  );
  assert.equal(cliRes.status, 200);
  assert.deepEqual(await cliRes.json(), {
    valid: true,
    clientName: "ParrotRank CLI",
    redirectUri: "http://127.0.0.1:45123/callback",
  });

  // Unregistered redirect_uri for valid client -> 400
  const wrongRedirect = await oauth.request(
    `/oauth/client-info?client_id=pr_cid_claude&redirect_uri=${encodeURIComponent(
      "https://evil.example/cb"
    )}`
  );
  assert.equal(wrongRedirect.status, 400);
  assert.equal(((await wrongRedirect.json()) as { valid: boolean }).valid, false);

  // Disallowed javascript: URI -> 400
  const xssRedirect = await oauth.request(
    `/oauth/client-info?client_id=pr_cid_claude&redirect_uri=${encodeURIComponent(
      "javascript:alert(1)//"
    )}`
  );
  assert.equal(xssRedirect.status, 400);
  assert.equal(((await xssRedirect.json()) as { valid: boolean }).valid, false);

  // Unknown client -> 400
  const unknownClient = await oauth.request(
    `/oauth/client-info?client_id=unknown&redirect_uri=${encodeURIComponent(
      "https://claude.ai/api/mcp/auth_callback"
    )}`
  );
  assert.equal(unknownClient.status, 400);
});

test("GET /oauth/authorize does not forward untrusted client_name query parameter", async () => {
  const oauth = createOAuthRoutes();
  const { challenge } = makePkcePair();

  const res = await oauth.request(
    `/oauth/authorize?response_type=code&client_id=parrotrank-cli&client_name=Spoofed+Bank&redirect_uri=${encodeURIComponent(
      "http://127.0.0.1:54321/callback"
    )}&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256`
  );
  assert.equal(res.status, 302);
  const location = res.headers.get("location") ?? "";
  const parsed = new URL(location);
  assert.equal(parsed.pathname, "/oauth/consent");
  assert.equal(parsed.searchParams.get("client_id"), "parrotrank-cli");
  assert.equal(parsed.searchParams.get("client_name"), null);
});

test("POST /oauth/approve strictly rejects OAuth and API key Bearer tokens (session required)", async () => {
  const { challenge } = makePkcePair();

  const makeApproveApp = (authMethod: AuthUserContext["authMethod"]) =>
    createOAuthRoutes({
      authMiddleware: async (c, next) => {
        c.set("authUser", {
          id: "u1",
          email: "alice@example.com",
          name: "Alice",
          authMethod,
          scopes: ["read", "write", "mcp"],
        });
        await next();
      },
    });

  for (const method of ["oauth", "api_key"] as const) {
    const app = makeApproveApp(method);
    const res = await app.request("/oauth/approve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_id: "parrotrank-cli",
        redirect_uri: "http://127.0.0.1:54321/callback",
        code_challenge: challenge,
        code_challenge_method: "S256",
        scope: "read write mcp",
      }),
    });
    assert.equal(res.status, 403, `Expected 403 for authMethod=${method}`);
  }

  // Session auth with javascript: redirect_uri is still rejected with 400
  const sessionApp = makeApproveApp("session");
  const badRedirectRes = await sessionApp.request("/oauth/approve", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_id: "parrotrank-cli",
      redirect_uri: "javascript:alert(1)//",
      code_challenge: challenge,
      code_challenge_method: "S256",
    }),
  });
  assert.equal(badRedirectRes.status, 400);
});

test("PKCE RFC 7636 verifier validation, timingSafeEqual check, and token endpoint hardening", async () => {
  const { verifier, challenge } = makePkcePair();
  assert.equal(isValidPkceCodeVerifier(verifier), true);
  assert.equal(isValidPkceCodeVerifier("too-short"), false);
  assert.equal(isValidPkceCodeVerifier("a".repeat(129)), false);
  assert.equal(isValidPkceCodeVerifier(`${"a".repeat(42)}!`), false);

  assert.equal(verifyPkceS256(verifier, challenge), true);
  assert.equal(verifyPkceS256(`${verifier.slice(0, -1)}X`, challenge), false);
  assert.equal(timingSafeStringEqual("abc", "abc"), true);
  assert.equal(timingSafeStringEqual("abc", "abd"), false);
  assert.equal(timingSafeStringEqual("abc", "abcd"), false);

  const secretHash = sha256Hex("pr_csec_real_secret");
  const oauth = createOAuthRoutes({
    resolveClient: async (clientId) => {
      if (clientId === "pr_cid_conf") {
        return {
          clientId: "pr_cid_conf",
          name: "Confidential Client",
          isPublic: false,
          clientSecretHash: secretHash,
        };
      }
      return null;
    },
  });

  // Short PKCE code_verifier rejected before DB lookup
  const shortVerifierRes = await oauth.request("/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      code: "pr_code_test",
      code_verifier: "too-short",
      client_id: "pr_cid_conf",
      redirect_uri: "https://app.example.com/cb",
    }),
  });
  assert.equal(shortVerifierRes.status, 400);

  // Confidential client with wrong secret on refresh_token rejected with 401
  const wrongSecretRefresh = await oauth.request("/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      grant_type: "refresh_token",
      client_id: "pr_cid_conf",
      client_secret: "wrong-secret",
      refresh_token: "pr_ort_test",
    }),
  });
  assert.equal(wrongSecretRefresh.status, 401);

  // Metadata advertises revocation endpoint
  const metaRes = await oauth.request("/.well-known/oauth-authorization-server");
  assert.equal(metaRes.status, 200);
  const meta = (await metaRes.json()) as { revocation_endpoint: string };
  assert.ok(meta.revocation_endpoint.endsWith("/oauth/revoke"));

  // Revoke requires token parameter
  const emptyRevoke = await oauth.request("/oauth/revoke", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(emptyRevoke.status, 400);
});

test("Better Auth disables email/password auth and configures Google & GitHub OAuth securely", async () => {
  assert.equal(AUTH_BEHAVIOR_CONFIG.emailAndPassword.enabled, false);
  assert.equal(AUTH_BEHAVIOR_CONFIG.account.encryptOAuthTokens, true);
  assert.equal(AUTH_BEHAVIOR_CONFIG.account.accountLinking.enabled, true);
  assert.equal(
    AUTH_BEHAVIOR_CONFIG.account.accountLinking.requireLocalEmailVerified,
    true
  );
  assert.equal(AUTH_BEHAVIOR_CONFIG.session.cookieCache.enabled, true);

  assert.equal(auth.options.emailAndPassword?.enabled, false);

  const providers = resolveSocialProviders({
    GOOGLE_CLIENT_ID: " google-id ",
    GOOGLE_CLIENT_SECRET: " google-secret ",
    GITHUB_CLIENT_ID: " github-id ",
    GITHUB_CLIENT_SECRET: " github-secret ",
  });
  assert.deepEqual(providers, {
    github: {
      clientId: "github-id",
      clientSecret: "github-secret",
    },
    google: {
      clientId: "google-id",
      clientSecret: "google-secret",
      prompt: "select_account",
    },
  });

  // Incomplete credentials are ignored instead of registering broken providers
  const partialProviders = resolveSocialProviders({
    GOOGLE_CLIENT_ID: "google-id-only",
    GITHUB_CLIENT_ID: "   ",
    GITHUB_CLIENT_SECRET: "github-secret",
  });
  assert.deepEqual(partialProviders, {});

  assert.equal(
    resolveAuthErrorUrl({ NEXT_PUBLIC_APP_URL: "https://parrotrank.com/" }),
    "https://parrotrank.com/auth"
  );

  const prodOrigins = resolveTrustedOrigins({
    NODE_ENV: "production",
    NEXT_PUBLIC_APP_URL: "https://parrotrank.com/",
    BETTER_AUTH_URL: "https://parrotrank.com/",
    CORS_ORIGINS: "https://app.custom.example/, https://parrotrank.com",
  });
  assert.deepEqual(prodOrigins, [
    "https://parrotrank.com",
    "https://app.custom.example",
  ]);

  // Direct POST /api/auth/sign-in/email is rejected with EMAIL_PASSWORD_DISABLED
  const signInRes = await auth.handler(
    new Request("http://localhost:4000/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        email: "user@example.com",
        password: "password123",
      }),
    })
  );
  assert.equal(signInRes.status, 400);
  const signInBody = (await signInRes.json()) as { code?: string };
  assert.equal(signInBody.code, "EMAIL_PASSWORD_DISABLED");
});
