import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { testDatabase } from "./database.mjs";

test("rebrand migrates nested editorial content without changing addresses or customer records", async () => {
  const database = await testDatabase();
  try {
    await database.db.boatRecord.createMany({ data: [
      { key: "settings/rebrand-test", revision: 4, payload: {
        title: "RENTMARINE и Rent-Marine / Rentmarine",
        nested: ["Rentmarine", { body: '<a href="https://rentmarine.ru/media/rentmarine-test.png">Rentmarine</a>', email: "info@rentmarine.ru" }],
      } },
      { key: "seo-pages/rebrand-test", revision: 1, payload: { title: "Rentmarine — аренда яхт" } },
      { key: "leads/rebrand-test", revision: 3, payload: { name: "Rentmarine" } },
    ] });
    const sql = await readFile(new URL("../prisma/migrations/0015_vipboat_rebrand/migration.sql", import.meta.url), "utf8");
    const [createFunction, update] = sql.split("\nWITH updated AS (");
    await database.db.$transaction(async tx => {
      await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${database.schema}"`);
      await tx.$executeRawUnsafe(createFunction);
      await tx.$executeRawUnsafe("WITH updated AS (" + update);
      const content = await tx.boatRecord.findUniqueOrThrow({ where: { key: "settings/rebrand-test" } });
      assert.equal(content.revision, 5);
      assert.equal(content.payload.title, "VipBoat и VipBoat / VipBoat");
      assert.deepEqual(content.payload.nested, ["VipBoat", { body: '<a href="https://rentmarine.ru/media/rentmarine-test.png">VipBoat</a>', email: "info@rentmarine.ru" }]);
      const seo = await tx.boatRecord.findUniqueOrThrow({ where: { key: "seo-pages/rebrand-test" } });
      assert.equal(seo.payload.title, "VipBoat — аренда яхт");
      const lead = await tx.boatRecord.findUniqueOrThrow({ where: { key: "leads/rebrand-test" } });
      assert.deepEqual(lead.payload, { name: "Rentmarine" });
      assert.equal(lead.revision, 3);
      await tx.$executeRawUnsafe("WITH updated AS (" + update);
      assert.equal((await tx.boatRecord.findUniqueOrThrow({ where: { key: "settings/rebrand-test" } })).revision, 5);
    });
  } finally {
    await database.close();
  }
});
