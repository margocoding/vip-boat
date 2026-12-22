import test from "node:test";
import assert from "node:assert/strict";
import { saleMedia } from "../src/lib/sale-media.ts";

test("sale gallery includes interior-only uploads once and preserves the cover order", () => {
  const result = saleMedia({ image: "cover.webp", photos: ["deck.webp", "cover.webp", "deck.webp"], interiorPhotos: ["cabin.webp", "cabin.webp"] });
  assert.deepEqual(result.assets, ["deck.webp", "cover.webp", "cabin.webp"]);
  assert.deepEqual(result.interior, ["cabin.webp"]);
  assert.deepEqual(result.exterior, ["deck.webp", "cover.webp"]);
});

test("an existing photo marked as interior moves groups without duplication", () => {
  const result = saleMedia({ image: "cover.webp", photos: ["cover.webp", "salon.webp"], interiorPhotos: ["salon.webp"] });
  assert.deepEqual(result.assets, ["cover.webp", "salon.webp"]);
  assert.deepEqual(result.interior, ["salon.webp"]);
  assert.deepEqual(result.exterior, ["cover.webp"]);
  assert.deepEqual(saleMedia({ image: "" }).assets, []);
  assert.deepEqual(saleMedia({ image: "cover.webp" }).exterior, ["cover.webp"]);
});
