import test from "node:test";
import assert from "node:assert/strict";
import { ParrotRankApi, ParrotRank, ParrotRankTrigger } from "./index.js";

test("ParrotRankApi credentials expose configurable Base URL and Bearer auth", () => {
  const creds = new ParrotRankApi();
  assert.equal(creds.name, "parrotRankApi");
  assert.ok(creds.properties.some((p) => p.name === "baseUrl"));
  assert.ok(creds.properties.some((p) => p.name === "apiKey"));
});

test("ParrotRank action and trigger nodes define valid n8n descriptors", () => {
  const action = new ParrotRank();
  const trigger = new ParrotRankTrigger();
  assert.equal(action.description.name, "parrotRank");
  assert.equal(trigger.description.polling, true);
});
