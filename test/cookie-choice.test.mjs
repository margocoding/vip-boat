import test from "node:test";
import assert from "node:assert/strict";
import { parseCookieChoice, cookieChoiceVersion, cookieChoiceLifetime } from "../src/lib/cookie-choice.ts";

const now = Date.parse("2026-12-21T12:00:00Z");
const choice = { necessary: true, analytics: true, version: cookieChoiceVersion, savedAt: new Date(now).toISOString() };

test("missing, malformed and old blanket consent do not authorize analytics", () => {
  for (const raw of [null, "invalid", "null", "[]", JSON.stringify({ ...choice, analytics: "true" }), JSON.stringify({ necessary: true, optional: true, version: 1 }), JSON.stringify({ ...choice, version: "old" })]) {
    assert.equal(parseCookieChoice(raw, now), null);
  }
});

test("both explicit choices survive reload only within their validity period", () => {
  for (const analytics of [true, false]) {
    const saved = { ...choice, analytics };
    assert.deepEqual(parseCookieChoice(JSON.stringify(saved), now), saved);
    assert.equal(parseCookieChoice(JSON.stringify(saved), now + cookieChoiceLifetime), null);
    assert.equal(parseCookieChoice(JSON.stringify(saved), now - 1), null);
  }
  assert.equal(parseCookieChoice(JSON.stringify({ ...choice, savedAt: "invalid" }), now), null);
});
