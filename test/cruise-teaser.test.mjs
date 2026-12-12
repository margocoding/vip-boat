import test from "node:test";
import assert from "node:assert/strict";
import { cruiseTeaser } from "../src/lib/cruise-teaser.ts";
import { ladogaIntro, ladogaStory } from "./layout/cruise-copy.mjs";

test("a cruise teaser prefers complete sentences and preserves short descriptions", () => {
  assert.equal(cruiseTeaser(ladogaStory, "ru"), ladogaIntro);
  assert.equal(cruiseTeaser("  Lake Ladoga\n\nby boat  ", "en"), "Lake Ladoga by boat");
  assert.equal(cruiseTeaser("船上有三间客舱。", "zh"), "船上有三间客舱。");
  assert.equal(cruiseTeaser("а".repeat(160), "ru"), "а".repeat(160));
});

test("long descriptions cut at a word or grapheme, with room for an ellipsis", () => {
  assert.equal(cruiseTeaser("sailing ".repeat(30), "en"), "sailing ".repeat(20).trimEnd() + "…");
  assert.equal(cruiseTeaser("я".repeat(158) + "⛵️".repeat(8), "ru"), "я".repeat(158) + "…");
  const zh = cruiseTeaser("游览拉多加湖的宁静海湾".repeat(15), "zh");
  assert.ok(zh.endsWith("…") && zh.length <= 80);
});
