import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAuthRedirectUrl,
  escapeJsonLd,
  formatAuthErrorMessage,
  formatPlanLabel,
  getSafeNextPath,
  isAllowedRedirectUri,
  isFreeCloudWorkspace,
  isInactiveCloudSubscription,
  isSafeHttpUrl,
} from "./url-safety.ts";

test("isAllowedRedirectUri allows https and loopback http, rejects javascript/data/non-loopback http", () => {
  assert.equal(isAllowedRedirectUri("https://claude.ai/api/mcp/auth_callback"), true);
  assert.equal(isAllowedRedirectUri("http://127.0.0.1:4321/callback"), true);
  assert.equal(isAllowedRedirectUri("http://localhost:8080/cb"), true);
  assert.equal(isAllowedRedirectUri("http://[::1]:5000/callback"), true);

  assert.equal(isAllowedRedirectUri("javascript:alert(1)//"), false);
  assert.equal(isAllowedRedirectUri("JAVASCRIPT:alert(1)"), false);
  assert.equal(isAllowedRedirectUri("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isAllowedRedirectUri("vbscript:msgbox(1)"), false);
  assert.equal(isAllowedRedirectUri("file:///etc/passwd"), false);
  assert.equal(isAllowedRedirectUri("http://evil.example/callback"), false);
  assert.equal(isAllowedRedirectUri("https://user:pass@example.com/cb"), false);
  assert.equal(isAllowedRedirectUri(" https://example.com/cb"), false);
  assert.equal(isAllowedRedirectUri(""), false);
});

test("getSafeNextPath rejects protocol-relative and external open redirects", () => {
  assert.equal(getSafeNextPath("/app/projects/123?tab=radar"), "/app/projects/123?tab=radar");
  assert.equal(getSafeNextPath("/oauth/consent?client_id=abc"), "/oauth/consent?client_id=abc");

  assert.equal(getSafeNextPath("//evil.example/phish"), "/app");
  assert.equal(getSafeNextPath("/\\evil.example"), "/app");
  assert.equal(getSafeNextPath("https://evil.example"), "/app");
  assert.equal(getSafeNextPath("javascript:alert(1)"), "/app");
  assert.equal(getSafeNextPath("/foo\r\nbar"), "/app");
  assert.equal(getSafeNextPath(null), "/app");
});

test("isSafeHttpUrl allows only http/https external links", () => {
  assert.equal(isSafeHttpUrl("https://reddit.com/r/saas/comments/123"), true);
  assert.equal(isSafeHttpUrl("http://example.com/docs"), true);

  assert.equal(isSafeHttpUrl("javascript:alert(document.cookie)"), false);
  assert.equal(isSafeHttpUrl("data:text/html,hi"), false);
  assert.equal(isSafeHttpUrl("vbscript:foo"), false);
  assert.equal(isSafeHttpUrl(""), false);
  assert.equal(isSafeHttpUrl(null), false);
});

test("escapeJsonLd escapes <, >, and & to block </script> breakout", () => {
  const escaped = escapeJsonLd({ name: "</script><script>alert(1)&x</script>" });
  assert.equal(escaped.includes("<"), false);
  assert.equal(escaped.includes(">"), false);
  assert.equal(escaped.includes("&"), false);
  assert.match(escaped, /\\u003c\/script\\u003e/);
});

test("cloud free/inactive plan helpers handle free tier cleanly", () => {
  assert.equal(formatPlanLabel("free"), "Free");
  assert.equal(formatPlanLabel("starter"), "Starter");
  assert.equal(formatPlanLabel("self_hosted"), "Self-Hosted");

  assert.equal(isFreeCloudWorkspace("cloud", { planTier: "free", status: "free" }), true);
  assert.equal(isFreeCloudWorkspace("cloud", { planTier: "starter", status: "free" }), true);
  assert.equal(isFreeCloudWorkspace("self_hosted", { planTier: "free", status: "free" }), false);
  assert.equal(isFreeCloudWorkspace("cloud", { planTier: "starter", status: "active" }), false);

  assert.equal(
    isInactiveCloudSubscription("cloud", { planTier: "starter", status: "revoked" }),
    true
  );
  assert.equal(
    isInactiveCloudSubscription("cloud", { planTier: "free", status: "free" }),
    false
  );
});

test("OAuth error formatting and callback redirect builders handle errors and open redirects safely", () => {
  assert.match(formatAuthErrorMessage("access_denied"), /canceled/i);
  assert.match(formatAuthErrorMessage("account_not_linked"), /linked/i);
  assert.match(formatAuthErrorMessage("EMAIL_PASSWORD_DISABLED"), /Google or GitHub/i);
  assert.equal(
    formatAuthErrorMessage("unknown_err", "Line1\nLine2"),
    "Line1 Line2"
  );

  assert.equal(
    buildAuthRedirectUrl("https://parrotrank.com", "/app/settings"),
    "https://parrotrank.com/app/settings"
  );
  assert.equal(
    buildAuthRedirectUrl("https://parrotrank.com", "//evil.example/phish"),
    "https://parrotrank.com/app"
  );
});
