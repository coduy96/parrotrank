import crypto from "node:crypto";
import { Hono } from "hono";
import { detectAiBot, ingestBotEventSchema } from "@parrotrank/core";
import { botEvents, eq, getDb, projects } from "@parrotrank/db";

export const hostedRoutes = new Hono();

hostedRoutes.get("/h/:slug/llms.txt", async (c) => {
  const slug = c.req.param("slug");
  const db = getDb();
  const [project] = await db
    .select({
      id: projects.id,
      brandName: projects.brandName,
      domain: projects.domain,
      llmsTxtContent: projects.llmsTxtContent,
    })
    .from(projects)
    .where(eq(projects.slug, slug))
    .limit(1);

  if (!project) {
    return c.text("# Not Found\n", 404);
  }

  const ua = c.req.header("user-agent") ?? "";
  const detectedBot = detectAiBot(ua);
  if (detectedBot) {
    db.insert(botEvents)
      .values({
        projectId: project.id,
        eventType: "bot_crawl",
        botOrSource: detectedBot,
        path: "/llms.txt",
        statusCode: 200,
        userAgentHash: crypto.createHash("sha256").update(ua).digest("hex").slice(0, 16),
      })
      .catch(() => {});
  }

  const body =
    project.llmsTxtContent ??
    `# ${project.brandName}\n\n> AI summary for https://${project.domain}\n`;

  c.header("Content-Type", "text/plain; charset=utf-8");
  c.header("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  return c.body(body);
});

hostedRoutes.get("/h/:slug/llms-full.txt", async (c) => {
  const slug = c.req.param("slug");
  const db = getDb();
  const [project] = await db
    .select({
      brandName: projects.brandName,
      domain: projects.domain,
      llmsFullTxtContent: projects.llmsFullTxtContent,
      llmsTxtContent: projects.llmsTxtContent,
    })
    .from(projects)
    .where(eq(projects.slug, slug))
    .limit(1);

  if (!project) {
    return c.text("# Not Found\n", 404);
  }

  const body =
    project.llmsFullTxtContent ??
    project.llmsTxtContent ??
    `# ${project.brandName}\n\n> Full AI documentation for https://${project.domain}\n`;

  c.header("Content-Type", "text/plain; charset=utf-8");
  c.header("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  return c.body(body);
});

hostedRoutes.post("/ingest/bot", async (c) => {
  const token = c.req.header("x-parrotrank-token");
  const body = await c.req.json().catch(() => null);
  const parsed = ingestBotEventSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const db = getDb();
  const [project] = await db
    .select({
      id: projects.id,
      edgeIngestToken: projects.edgeIngestToken,
    })
    .from(projects)
    .where(eq(projects.slug, parsed.data.projectSlug))
    .limit(1);

  if (!project) return c.json({ error: "Unknown project" }, 404);

  // Bot crawl beacons require token; public referral script events allow slug-scoped ingest
  if (
    parsed.data.eventType === "bot_crawl" &&
    token !== project.edgeIngestToken
  ) {
    return c.json({ error: "Invalid ingest token" }, 401);
  }

  const uaHash = parsed.data.userAgent
    ? crypto
        .createHash("sha256")
        .update(parsed.data.userAgent)
        .digest("hex")
        .slice(0, 16)
    : null;

  await db.insert(botEvents).values({
    projectId: project.id,
    eventType: parsed.data.eventType,
    botOrSource: parsed.data.botOrSource,
    path: parsed.data.path,
    statusCode: parsed.data.statusCode,
    userAgentHash: uaHash,
  });

  return c.json({ ok: true }, 202);
});

hostedRoutes.get("/p.js", (c) => {
  const apiUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:4000";
  const script = `(function(){try{var s=document.currentScript;if(!s)return;var slug=s.getAttribute("data-project");if(!slug)return;var ref=(document.referrer||"").toLowerCase();var utm=new URLSearchParams(location.search).get("utm_source")||"";var sources=["chatgpt.com","perplexity.ai","claude.ai","gemini.google.com","copilot.microsoft.com"];var hit=sources.find(function(d){return ref.indexOf(d)!==-1||utm.toLowerCase().indexOf(d.split(".")[0])!==-1;});if(!hit)return;navigator.sendBeacon("${apiUrl}/ingest/bot",new Blob([JSON.stringify({projectSlug:slug,eventType:"ai_referral",botOrSource:hit,path:location.pathname})],{type:"application/json"}));}catch(e){}})();`;
  c.header("Content-Type", "application/javascript; charset=utf-8");
  c.header("Cache-Control", "public, max-age=86400");
  return c.body(script);
});
