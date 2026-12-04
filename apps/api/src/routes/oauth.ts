import crypto from "node:crypto";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { z } from "zod";
import { isAllowedOAuthRedirectUri } from "@parrotrank/core";
import {
  and,
  eq,
  getDb,
  gt,
  inArray,
  isNull,
  oauthClient,
  oauthToken,
  or,
  verification,
} from "@parrotrank/db";
import {
  assertWorkspaceMember,
  requireAuth,
  type AppVariables,
} from "../middleware/auth.js";

const BUILTIN_CLI_CLIENT_ID = "parrotrank-cli";
const SUPPORTED_SCOPES = new Set(["read", "write", "mcp"]);
const ACCESS_TOKEN_TTL_SECONDS = 24 * 60 * 60; // 24 hours
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const AUTH_CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const CLI_LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

export interface RegisteredOAuthClient {
  clientId: string;
  name: string;
  isPublic: boolean;
  clientSecretHash: string | null;
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function sha256Base64Url(value: string): string {
  return crypto
    .createHash("sha256")
    .update(value)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * RFC 7636 Section 4.1: code_verifier must be 43-128 chars of unreserved [A-Za-z0-9-._~].
 */
export function isValidPkceCodeVerifier(verifier: string): boolean {
  return (
    typeof verifier === "string" &&
    verifier.length >= 43 &&
    verifier.length <= 128 &&
    /^[A-Za-z0-9\-._~]+$/.test(verifier)
  );
}

export function isValidPkceCodeChallenge(challenge: string): boolean {
  return (
    typeof challenge === "string" &&
    challenge.length >= 43 &&
    challenge.length <= 128 &&
    /^[A-Za-z0-9\-_]+$/.test(challenge)
  );
}

export function verifyPkceS256(
  codeVerifier: string,
  codeChallenge: string
): boolean {
  if (
    !isValidPkceCodeVerifier(codeVerifier) ||
    !isValidPkceCodeChallenge(codeChallenge)
  ) {
    return false;
  }
  return timingSafeStringEqual(sha256Base64Url(codeVerifier), codeChallenge);
}

function parseRequestedScopes(rawScope: string | undefined): string[] {
  if (!rawScope || !rawScope.trim()) {
    return ["read", "write", "mcp"];
  }
  const unique = Array.from(
    new Set(
      rawScope
        .split(/\s+/)
        .map((s) => s.trim())
        .filter((s) => SUPPORTED_SCOPES.has(s))
    )
  );
  return unique;
}

const allowedRedirectUriSchema = z
  .string()
  .trim()
  .refine((uri) => isAllowedOAuthRedirectUri(uri), {
    message:
      "redirect_uri must use https:// (or loopback http://127.0.0.1, http://localhost, http://[::1])",
  });

const registerClientSchema = z.object({
  client_name: z.string().trim().min(1).max(120).default("MCP Agent Client"),
  redirect_uris: z.array(allowedRedirectUriSchema).min(1).max(10),
  grant_types: z
    .array(z.enum(["authorization_code", "refresh_token"]))
    .default(["authorization_code", "refresh_token"]),
  token_endpoint_auth_method: z
    .enum(["none", "client_secret_post", "client_secret_basic"])
    .default("none"),
});

const approveConsentSchema = z.object({
  client_id: z.string().trim().min(1).max(128),
  redirect_uri: allowedRedirectUriSchema,
  code_challenge: z
    .string()
    .trim()
    .refine((value) => isValidPkceCodeChallenge(value), {
      message: "Invalid PKCE S256 code_challenge",
    }),
  code_challenge_method: z.literal("S256").default("S256"),
  state: z.string().max(512).optional(),
  scope: z.string().max(200).default("read write mcp"),
  workspace_id: z.string().trim().min(1).max(128).optional(),
});

function getIssuerUrl(): string {
  return (process.env.BETTER_AUTH_URL ?? "http://localhost:4000").replace(
    /\/+$/,
    ""
  );
}

function getAppUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
}

function isAllowedCliRedirect(uri: string): boolean {
  if (!isAllowedOAuthRedirectUri(uri)) return false;
  try {
    const parsed = new URL(uri);
    return (
      parsed.protocol === "http:" &&
      CLI_LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase()) &&
      parsed.pathname === "/callback"
    );
  } catch {
    return false;
  }
}

async function parseFormOrJsonParams(
  c: Context
): Promise<Record<string, string>> {
  const contentType = c.req.header("content-type") ?? "";
  const params: Record<string, string> = {};

  if (contentType.includes("application/json")) {
    const json = (await c.req.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (json && typeof json === "object") {
      for (const [k, v] of Object.entries(json)) {
        if (typeof v === "string") params[k] = v;
      }
    }
  } else {
    const form = await c.req.parseBody().catch(() => ({}));
    for (const [k, v] of Object.entries(form)) {
      if (typeof v === "string") params[k] = v;
    }
  }
  return params;
}

function extractClientCredentials(
  authHeader: string | undefined,
  params: Record<string, string>
): { clientId: string; clientSecret?: string } {
  let clientId = params.client_id ?? "";
  let clientSecret = params.client_secret;

  if (authHeader?.startsWith("Basic ")) {
    try {
      const decoded = Buffer.from(authHeader.slice(6).trim(), "base64").toString(
        "utf8"
      );
      const separatorIndex = decoded.indexOf(":");
      if (separatorIndex !== -1) {
        const basicId = decodeURIComponent(decoded.slice(0, separatorIndex));
        const basicSecret = decodeURIComponent(decoded.slice(separatorIndex + 1));
        if (!clientId) clientId = basicId;
        if (!clientSecret) clientSecret = basicSecret;
      }
    } catch {
      // Ignore malformed Basic Authorization header
    }
  }

  return { clientId, clientSecret };
}

function verifyClientSecret(
  client: RegisteredOAuthClient,
  clientSecret: string | undefined
): boolean {
  if (client.isPublic) {
    return true;
  }
  if (!client.clientSecretHash || !clientSecret) {
    return false;
  }
  return timingSafeStringEqual(sha256Hex(clientSecret), client.clientSecretHash);
}

export async function resolveRegisteredClient(
  clientId: string,
  redirectUri?: string
): Promise<RegisteredOAuthClient | null> {
  if (!clientId.trim()) return null;

  if (redirectUri !== undefined && !isAllowedOAuthRedirectUri(redirectUri)) {
    return null;
  }

  if (clientId === BUILTIN_CLI_CLIENT_ID) {
    if (redirectUri !== undefined && !isAllowedCliRedirect(redirectUri)) {
      return null;
    }
    return {
      clientId: BUILTIN_CLI_CLIENT_ID,
      name: "ParrotRank CLI",
      isPublic: true,
      clientSecretHash: null,
    };
  }

  const db = getDb();
  const [client] = await db
    .select()
    .from(oauthClient)
    .where(eq(oauthClient.clientId, clientId))
    .limit(1);
  if (!client) return null;
  if (redirectUri !== undefined && !client.redirectUris.includes(redirectUri)) {
    return null;
  }
  return {
    clientId: client.clientId,
    name: client.name,
    isPublic: client.isPublic,
    clientSecretHash: client.clientSecretHash,
  };
}

export interface OAuthRouteDependencies {
  resolveClient?: (
    clientId: string,
    redirectUri?: string
  ) => Promise<RegisteredOAuthClient | null>;
  authMiddleware?: MiddlewareHandler<{ Variables: AppVariables }>;
  checkWorkspaceMember?: typeof assertWorkspaceMember;
}

export function createOAuthRoutes(deps: OAuthRouteDependencies = {}) {
  const resolveClient = deps.resolveClient ?? resolveRegisteredClient;
  const authMiddleware = deps.authMiddleware ?? requireAuth;
  const checkWorkspaceMember = deps.checkWorkspaceMember ?? assertWorkspaceMember;

  const router = new Hono<{ Variables: AppVariables }>();

  // RFC 9728 — OAuth 2.0 Protected Resource Metadata (required for ChatGPT/Claude MCP discovery)
  router.get("/.well-known/oauth-protected-resource", (c) => {
    const issuer = getIssuerUrl();
    return c.json({
      resource: `${issuer}/mcp`,
      authorization_servers: [issuer],
      scopes_supported: ["read", "write", "mcp"],
      bearer_methods_supported: ["header"],
    });
  });

  // RFC 8414 — OAuth 2.0 Authorization Server Metadata
  router.get("/.well-known/oauth-authorization-server", (c) => {
    const issuer = getIssuerUrl();
    return c.json({
      issuer,
      authorization_endpoint: `${issuer}/oauth/authorize`,
      token_endpoint: `${issuer}/oauth/token`,
      revocation_endpoint: `${issuer}/oauth/revoke`,
      registration_endpoint: `${issuer}/oauth/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: ["read", "write", "mcp"],
      token_endpoint_auth_methods_supported: [
        "none",
        "client_secret_post",
        "client_secret_basic",
      ],
    });
  });

  // Verified OAuth client lookup for the Web Consent UI (prevents spoofed query params / XSS)
  router.get("/oauth/client-info", async (c) => {
    const clientId = (c.req.query("client_id") ?? "").trim();
    const redirectUri = (c.req.query("redirect_uri") ?? "").trim();

    if (!clientId || !redirectUri) {
      return c.json(
        {
          valid: false,
          error: "client_id and redirect_uri are required",
        },
        400
      );
    }

    if (!isAllowedOAuthRedirectUri(redirectUri)) {
      return c.json(
        {
          valid: false,
          error: "Disallowed redirect_uri scheme or host",
        },
        400
      );
    }

    const client = await resolveClient(clientId, redirectUri);
    if (!client) {
      return c.json(
        {
          valid: false,
          error: "Unknown client_id or unregistered redirect_uri",
        },
        400
      );
    }

    return c.json({
      valid: true,
      clientName: client.name,
      redirectUri,
    });
  });

  // RFC 7591 — OAuth 2.1 Dynamic Client Registration (ChatGPT Connectors & Claude Marketplace)
  router.post("/oauth/register", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = registerClientSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: "invalid_client_metadata", details: parsed.error.flatten() },
        400
      );
    }

    const isPublic = parsed.data.token_endpoint_auth_method === "none";
    const clientId = `pr_cid_${crypto.randomBytes(16).toString("hex")}`;
    const rawSecret = isPublic
      ? null
      : `pr_csec_${crypto.randomBytes(24).toString("hex")}`;

    const db = getDb();
    await db.insert(oauthClient).values({
      id: crypto.randomUUID(),
      clientId,
      clientSecretHash: rawSecret ? sha256Hex(rawSecret) : null,
      name: parsed.data.client_name,
      redirectUris: parsed.data.redirect_uris,
      grantTypes: parsed.data.grant_types,
      isPublic,
    });

    return c.json(
      {
        client_id: clientId,
        ...(rawSecret ? { client_secret: rawSecret } : {}),
        client_name: parsed.data.client_name,
        redirect_uris: parsed.data.redirect_uris,
        grant_types: parsed.data.grant_types,
        token_endpoint_auth_method: parsed.data.token_endpoint_auth_method,
      },
      201
    );
  });

  // OAuth 2.1 Authorization Endpoint -> redirects browser to Web Consent screen
  router.get("/oauth/authorize", async (c) => {
    const clientId = (c.req.query("client_id") ?? "").trim();
    const redirectUri = (c.req.query("redirect_uri") ?? "").trim();
    const responseType = (c.req.query("response_type") ?? "").trim();
    const codeChallenge = (c.req.query("code_challenge") ?? "").trim();
    const codeChallengeMethod = (
      c.req.query("code_challenge_method") ?? "S256"
    ).trim();
    const state = c.req.query("state") ?? "";
    const rawScope = c.req.query("scope");

    if (responseType !== "code") {
      return c.json({ error: "unsupported_response_type" }, 400);
    }
    if (
      codeChallengeMethod !== "S256" ||
      !isValidPkceCodeChallenge(codeChallenge)
    ) {
      return c.json(
        {
          error: "invalid_request",
          error_description: "Valid PKCE S256 code_challenge is required",
        },
        400
      );
    }
    if (!redirectUri || !isAllowedOAuthRedirectUri(redirectUri)) {
      return c.json(
        {
          error: "invalid_request",
          error_description: "Disallowed or missing redirect_uri",
        },
        400
      );
    }

    const client = await resolveClient(clientId, redirectUri);
    if (!client) {
      return c.json(
        {
          error: "invalid_client",
          error_description: "Unknown client_id or redirect_uri",
        },
        400
      );
    }

    const scopes = parseRequestedScopes(rawScope);
    if (scopes.length === 0) {
      return c.json({ error: "invalid_scope" }, 400);
    }

    // Do NOT pass client_name via query params; Web Consent verifies client metadata via /oauth/client-info.
    const consentUrl = new URL(`${getAppUrl()}/oauth/consent`);
    consentUrl.searchParams.set("client_id", client.clientId);
    consentUrl.searchParams.set("redirect_uri", redirectUri);
    consentUrl.searchParams.set("code_challenge", codeChallenge);
    consentUrl.searchParams.set("code_challenge_method", "S256");
    consentUrl.searchParams.set("scope", scopes.join(" "));
    if (state) consentUrl.searchParams.set("state", state);

    return c.redirect(consentUrl.toString(), 302);
  });

  // Called by authenticated user from Web Consent UI to issue single-use authorization code
  router.post("/oauth/approve", authMiddleware, async (c) => {
    const authUser = c.get("authUser");

    // Prevent Bearer token self-escalation: consent approval requires an interactive browser session.
    if (authUser.authMethod !== "session") {
      return c.json(
        {
          error:
            "OAuth consent approval requires an interactive browser session",
        },
        403
      );
    }

    const body = await c.req.json().catch(() => null);
    const parsed = approveConsentSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }

    const scopes = parseRequestedScopes(parsed.data.scope);
    if (scopes.length === 0) {
      return c.json({ error: "invalid_scope" }, 400);
    }

    const client = await resolveClient(
      parsed.data.client_id,
      parsed.data.redirect_uri
    );
    if (!client) {
      return c.json({ error: "Invalid client or redirect_uri" }, 400);
    }

    if (parsed.data.workspace_id) {
      const memberCheck = await checkWorkspaceMember(
        authUser.id,
        parsed.data.workspace_id
      );
      if (!memberCheck) return c.json({ error: "Forbidden workspace" }, 403);
    }

    const authCode = `pr_code_${crypto.randomBytes(24).toString("hex")}`;
    const db = getDb();
    await db.insert(verification).values({
      id: crypto.randomUUID(),
      identifier: `oauth_code:${sha256Hex(authCode)}`,
      value: JSON.stringify({
        clientId: client.clientId,
        redirectUri: parsed.data.redirect_uri,
        codeChallenge: parsed.data.code_challenge,
        userId: authUser.id,
        workspaceId: parsed.data.workspace_id ?? null,
        scopes,
      }),
      expiresAt: new Date(Date.now() + AUTH_CODE_TTL_MS),
    });

    const redirect = new URL(parsed.data.redirect_uri);
    redirect.searchParams.set("code", authCode);
    if (parsed.data.state) redirect.searchParams.set("state", parsed.data.state);

    const redirectUrl = redirect.toString();
    if (!isAllowedOAuthRedirectUri(redirectUrl)) {
      return c.json({ error: "Unsafe redirect_uri blocked" }, 400);
    }

    return c.json({ redirectUrl });
  });

  // OAuth 2.1 Token Endpoint (supports application/x-www-form-urlencoded & JSON)
  router.post("/oauth/token", async (c) => {
    c.header("Cache-Control", "no-store");
    c.header("Pragma", "no-cache");

    const params = await parseFormOrJsonParams(c);
    const grantType = params.grant_type;
    const { clientId, clientSecret } = extractClientCredentials(
      c.req.header("authorization"),
      params
    );
    const db = getDb();

    if (grantType === "authorization_code") {
      const code = params.code ?? "";
      const codeVerifier = params.code_verifier ?? "";
      const redirectUri = params.redirect_uri ?? "";

      if (!code || !codeVerifier || !clientId || !redirectUri) {
        return c.json({ error: "invalid_request" }, 400);
      }

      if (!isValidPkceCodeVerifier(codeVerifier)) {
        return c.json(
          {
            error: "invalid_request",
            error_description: "Invalid PKCE code_verifier format",
          },
          400
        );
      }

      if (!isAllowedOAuthRedirectUri(redirectUri)) {
        return c.json({ error: "invalid_request" }, 400);
      }

      const client = await resolveClient(clientId, redirectUri);
      if (!client || !verifyClientSecret(client, clientSecret)) {
        return c.json({ error: "invalid_client" }, 401);
      }

      // Consume single-use authorization code atomically to prevent concurrent replay
      const identifier = `oauth_code:${sha256Hex(code)}`;
      const now = new Date();
      const [verRow] = await db
        .delete(verification)
        .where(
          and(
            eq(verification.identifier, identifier),
            gt(verification.expiresAt, now)
          )
        )
        .returning();

      if (!verRow) {
        return c.json({ error: "invalid_grant" }, 400);
      }

      const stored = JSON.parse(verRow.value) as {
        clientId: string;
        redirectUri: string;
        codeChallenge: string;
        userId: string;
        workspaceId: string | null;
        scopes: string[];
      };

      if (
        stored.clientId !== clientId ||
        stored.redirectUri !== redirectUri ||
        !verifyPkceS256(codeVerifier, stored.codeChallenge)
      ) {
        return c.json({ error: "invalid_grant" }, 400);
      }

      const accessToken = `pr_oat_${crypto.randomBytes(28).toString("hex")}`;
      const refreshToken = `pr_ort_${crypto.randomBytes(28).toString("hex")}`;

      await db.insert(oauthToken).values({
        id: crypto.randomUUID(),
        clientId,
        userId: stored.userId,
        workspaceId: stored.workspaceId,
        accessTokenHash: sha256Hex(accessToken),
        refreshTokenHash: sha256Hex(refreshToken),
        scopes: stored.scopes,
        expiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000),
        refreshExpiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      });

      return c.json({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: ACCESS_TOKEN_TTL_SECONDS,
        refresh_token: refreshToken,
        scope: stored.scopes.join(" "),
      });
    }

    if (grantType === "refresh_token") {
      const refreshToken = params.refresh_token ?? "";
      if (!refreshToken || !clientId) {
        return c.json({ error: "invalid_request" }, 400);
      }

      const client = await resolveClient(clientId);
      if (!client || !verifyClientSecret(client, clientSecret)) {
        return c.json({ error: "invalid_client" }, 401);
      }

      const hashedRefresh = sha256Hex(refreshToken);
      const now = new Date();
      const [existing] = await db
        .select()
        .from(oauthToken)
        .where(eq(oauthToken.refreshTokenHash, hashedRefresh))
        .limit(1);

      if (
        !existing ||
        existing.clientId !== clientId ||
        existing.revokedAt !== null ||
        (existing.refreshExpiresAt !== null && existing.refreshExpiresAt <= now)
      ) {
        return c.json({ error: "invalid_grant" }, 400);
      }

      const newAccess = `pr_oat_${crypto.randomBytes(28).toString("hex")}`;
      const newRefresh = `pr_ort_${crypto.randomBytes(28).toString("hex")}`;

      // Rotate atomically; if 0 rows match, concurrent reuse occurred -> revoke token family
      const [rotated] = await db
        .update(oauthToken)
        .set({
          accessTokenHash: sha256Hex(newAccess),
          refreshTokenHash: sha256Hex(newRefresh),
          expiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000),
          refreshExpiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        })
        .where(
          and(
            eq(oauthToken.id, existing.id),
            eq(oauthToken.clientId, clientId),
            eq(oauthToken.refreshTokenHash, hashedRefresh),
            isNull(oauthToken.revokedAt)
          )
        )
        .returning();

      if (!rotated) {
        await db
          .update(oauthToken)
          .set({ revokedAt: new Date() })
          .where(eq(oauthToken.id, existing.id));
        return c.json({ error: "invalid_grant" }, 400);
      }

      return c.json({
        access_token: newAccess,
        token_type: "Bearer",
        expires_in: ACCESS_TOKEN_TTL_SECONDS,
        refresh_token: newRefresh,
        scope: existing.scopes.join(" "),
      });
    }

    return c.json({ error: "unsupported_grant_type" }, 400);
  });

  // RFC 7009 — OAuth 2.0 Token Revocation
  router.post("/oauth/revoke", async (c) => {
    const params = await parseFormOrJsonParams(c);
    const token = (params.token ?? "").trim();
    const refreshToken = (params.refresh_token ?? "").trim();

    if (!token && !refreshToken) {
      return c.json({ error: "invalid_request" }, 400);
    }

    const hashes = Array.from(
      new Set([token, refreshToken].filter(Boolean).map((raw) => sha256Hex(raw)))
    );

    const db = getDb();
    await db
      .update(oauthToken)
      .set({ revokedAt: new Date() })
      .where(
        and(
          isNull(oauthToken.revokedAt),
          or(
            inArray(oauthToken.accessTokenHash, hashes),
            inArray(oauthToken.refreshTokenHash, hashes)
          )
        )
      );

    return c.json({ revoked: true }, 200);
  });

  return router;
}

export const oauthRoutes = createOAuthRoutes();
