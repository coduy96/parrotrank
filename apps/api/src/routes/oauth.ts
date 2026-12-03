import crypto from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import {
  eq,
  getDb,
  oauthClient,
  oauthToken,
  verification,
} from "@parrotrank/db";
import {
  assertWorkspaceMember,
  requireAuth,
  type AppVariables,
} from "../middleware/auth.js";

const BUILTIN_CLI_CLIENT_ID = "parrotrank-cli";

const registerClientSchema = z.object({
  client_name: z.string().trim().min(1).max(120).default("MCP Agent Client"),
  redirect_uris: z.array(z.string().url()).min(1).max(10),
  grant_types: z
    .array(z.enum(["authorization_code", "refresh_token"]))
    .default(["authorization_code", "refresh_token"]),
  token_endpoint_auth_method: z
    .enum(["none", "client_secret_post", "client_secret_basic"])
    .default("none"),
});

const approveConsentSchema = z.object({
  client_id: z.string().min(1),
  redirect_uri: z.string().url(),
  code_challenge: z.string().min(20),
  code_challenge_method: z.literal("S256").default("S256"),
  state: z.string().optional(),
  scope: z.string().default("read write mcp"),
  workspace_id: z.string().min(1).optional(),
});

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function sha256Base64Url(value: string): string {
  return crypto
    .createHash("sha256")
    .update(value)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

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
  try {
    const parsed = new URL(uri);
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") &&
      parsed.pathname === "/callback"
    );
  } catch {
    return false;
  }
}

async function resolveRegisteredClient(
  clientId: string,
  redirectUri?: string
): Promise<{
  clientId: string;
  name: string;
  isPublic: boolean;
  clientSecretHash: string | null;
} | null> {
  if (clientId === BUILTIN_CLI_CLIENT_ID) {
    if (redirectUri && !isAllowedCliRedirect(redirectUri)) return null;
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
  if (redirectUri && !client.redirectUris.includes(redirectUri)) return null;
  return {
    clientId: client.clientId,
    name: client.name,
    isPublic: client.isPublic,
    clientSecretHash: client.clientSecretHash,
  };
}

export const oauthRoutes = new Hono<{ Variables: AppVariables }>();

// RFC 9728 — OAuth 2.0 Protected Resource Metadata (required for ChatGPT/Claude MCP discovery)
oauthRoutes.get("/.well-known/oauth-protected-resource", (c) => {
  const issuer = getIssuerUrl();
  return c.json({
    resource: `${issuer}/mcp`,
    authorization_servers: [issuer],
    scopes_supported: ["read", "write", "mcp"],
    bearer_methods_supported: ["header"],
  });
});

// RFC 8414 — OAuth 2.0 Authorization Server Metadata
oauthRoutes.get("/.well-known/oauth-authorization-server", (c) => {
  const issuer = getIssuerUrl();
  return c.json({
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/token`,
    registration_endpoint: `${issuer}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: ["read", "write", "mcp"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post"],
  });
});

// RFC 7591 — OAuth 2.1 Dynamic Client Registration (ChatGPT Connectors & Claude Marketplace)
oauthRoutes.post("/oauth/register", async (c) => {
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
oauthRoutes.get("/oauth/authorize", async (c) => {
  const clientId = c.req.query("client_id") ?? "";
  const redirectUri = c.req.query("redirect_uri") ?? "";
  const responseType = c.req.query("response_type") ?? "";
  const codeChallenge = c.req.query("code_challenge") ?? "";
  const codeChallengeMethod = c.req.query("code_challenge_method") ?? "S256";
  const state = c.req.query("state") ?? "";
  const scope = c.req.query("scope") ?? "read write mcp";

  if (responseType !== "code") {
    return c.json({ error: "unsupported_response_type" }, 400);
  }
  if (!codeChallenge || codeChallengeMethod !== "S256") {
    return c.json(
      { error: "invalid_request", error_description: "PKCE S256 is required" },
      400
    );
  }

  const client = await resolveRegisteredClient(clientId, redirectUri);
  if (!client) {
    return c.json(
      { error: "invalid_client", error_description: "Unknown client_id or redirect_uri" },
      400
    );
  }

  const consentUrl = new URL(`${getAppUrl()}/oauth/consent`);
  consentUrl.searchParams.set("client_id", client.clientId);
  consentUrl.searchParams.set("client_name", client.name);
  consentUrl.searchParams.set("redirect_uri", redirectUri);
  consentUrl.searchParams.set("code_challenge", codeChallenge);
  consentUrl.searchParams.set("code_challenge_method", "S256");
  consentUrl.searchParams.set("scope", scope);
  if (state) consentUrl.searchParams.set("state", state);

  return c.redirect(consentUrl.toString(), 302);
});

// Called by authenticated user from Web Consent UI to issue single-use authorization code
oauthRoutes.post("/oauth/approve", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const body = await c.req.json().catch(() => null);
  const parsed = approveConsentSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const client = await resolveRegisteredClient(
    parsed.data.client_id,
    parsed.data.redirect_uri
  );
  if (!client) {
    return c.json({ error: "Invalid client or redirect_uri" }, 400);
  }

  if (parsed.data.workspace_id) {
    const memberCheck = await assertWorkspaceMember(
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
      scopes: parsed.data.scope.split(/\s+/).filter(Boolean),
    }),
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  });

  const redirect = new URL(parsed.data.redirect_uri);
  redirect.searchParams.set("code", authCode);
  if (parsed.data.state) redirect.searchParams.set("state", parsed.data.state);

  return c.json({ redirectUrl: redirect.toString() });
});

// OAuth 2.1 Token Endpoint (supports application/x-www-form-urlencoded & JSON)
oauthRoutes.post("/oauth/token", async (c) => {
  const contentType = c.req.header("content-type") ?? "";
  let params: Record<string, string> = {};

  if (contentType.includes("application/json")) {
    const json = (await c.req.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    for (const [k, v] of Object.entries(json)) {
      if (typeof v === "string") params[k] = v;
    }
  } else {
    const form = await c.req.parseBody();
    for (const [k, v] of Object.entries(form)) {
      if (typeof v === "string") params[k] = v;
    }
  }

  const grantType = params.grant_type;
  const db = getDb();

  if (grantType === "authorization_code") {
    const code = params.code ?? "";
    const codeVerifier = params.code_verifier ?? "";
    const clientId = params.client_id ?? "";
    const redirectUri = params.redirect_uri ?? "";
    const clientSecret = params.client_secret;

    if (!code || !codeVerifier || !clientId || !redirectUri) {
      return c.json({ error: "invalid_request" }, 400);
    }

    const client = await resolveRegisteredClient(clientId, redirectUri);
    if (!client) return c.json({ error: "invalid_client" }, 401);
    if (
      !client.isPublic &&
      client.clientSecretHash &&
      (!clientSecret || sha256Hex(clientSecret) !== client.clientSecretHash)
    ) {
      return c.json({ error: "invalid_client" }, 401);
    }

    const identifier = `oauth_code:${sha256Hex(code)}`;
    const [verRow] = await db
      .select()
      .from(verification)
      .where(eq(verification.identifier, identifier))
      .limit(1);

    if (!verRow || verRow.expiresAt < new Date()) {
      return c.json({ error: "invalid_grant" }, 400);
    }

    // Consume single-use code immediately
    await db.delete(verification).where(eq(verification.id, verRow.id));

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
      sha256Base64Url(codeVerifier) !== stored.codeChallenge
    ) {
      return c.json({ error: "invalid_grant" }, 400);
    }

    const accessToken = `pr_oat_${crypto.randomBytes(28).toString("hex")}`;
    const refreshToken = `pr_ort_${crypto.randomBytes(28).toString("hex")}`;
    const expiresIn = 24 * 60 * 60;

    await db.insert(oauthToken).values({
      id: crypto.randomUUID(),
      clientId,
      userId: stored.userId,
      workspaceId: stored.workspaceId,
      accessTokenHash: sha256Hex(accessToken),
      refreshTokenHash: sha256Hex(refreshToken),
      scopes: stored.scopes,
      expiresAt: new Date(Date.now() + expiresIn * 1000),
    });

    return c.json({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: expiresIn,
      refresh_token: refreshToken,
      scope: stored.scopes.join(" "),
    });
  }

  if (grantType === "refresh_token") {
    const refreshToken = params.refresh_token ?? "";
    if (!refreshToken) return c.json({ error: "invalid_request" }, 400);

    const [existing] = await db
      .select()
      .from(oauthToken)
      .where(eq(oauthToken.refreshTokenHash, sha256Hex(refreshToken)))
      .limit(1);

    if (!existing) return c.json({ error: "invalid_grant" }, 400);

    const newAccess = `pr_oat_${crypto.randomBytes(28).toString("hex")}`;
    const newRefresh = `pr_ort_${crypto.randomBytes(28).toString("hex")}`;
    const expiresIn = 24 * 60 * 60;

    await db
      .update(oauthToken)
      .set({
        accessTokenHash: sha256Hex(newAccess),
        refreshTokenHash: sha256Hex(newRefresh),
        expiresAt: new Date(Date.now() + expiresIn * 1000),
      })
      .where(eq(oauthToken.id, existing.id));

    return c.json({
      access_token: newAccess,
      token_type: "Bearer",
      expires_in: expiresIn,
      refresh_token: newRefresh,
      scope: existing.scopes.join(" "),
    });
  }

  return c.json({ error: "unsupported_grant_type" }, 400);
});
