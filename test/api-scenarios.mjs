import assert from "node:assert/strict";

// Runs against the production build and an isolated PostgreSQL schema.
export async function verifyApiScenarios({ base, password, call, json, version }) {
  const collections = ["vessels", "partners", "routes", "events", "cruises", "catering", "sales"];
  const settings = ["pricing", "media", "landing", "site"];
  const status = async (path, method, body, headers, expected) => {
    const response = await call(path, method, body, headers);
    assert.equal(response.status, expected, method + " " + path + ": " + await response.clone().text());
    return response;
  };
  for (const resource of [...collections, ...settings, "enquiries", "seo"]) {
    const path = "/api/admin/" + resource;
    assert.equal((await fetch(base + path)).status, 401, path);
    await status(path, "GET", undefined, {}, 200);
  }
  for (const resource of collections) {
    for (const prefix of ["/api/v1/", "/api/admin/"]) {
      const path = prefix + resource;
      const page = await json(path + "?page=1&limit=1");
      assert.equal(page.page, 1, path);
      assert.equal(page.limit, 1, path);
      assert.ok(Array.isArray(page.items) && page.items.length <= 1, path);
      assert.ok(Number.isInteger(page.total) && page.total >= page.items.length, path);
      await status(path + "?page=0", "GET", undefined, {}, 400);
      await status(path + "?limit=201", "GET", undefined, {}, 400);
      await status(path + "/missing-api-test-record", "GET", undefined, {}, 404);
      if (prefix === "/api/v1/") {
        await status(path, "POST", {}, {}, 405);
        for (const row of page.items) {
          assert.ok(!("revision" in row) && !("published" in row), path);
        }
      } else {
        await status(path, "POST", {}, { Origin: "https://other.invalid" }, 403);
        await status(path, "POST", {}, {}, 422);
      }
    }
  }
  for (const resource of settings) {
    const path = "/api/admin/" + resource;
    const current = await json(path);
    assert.ok(Number.isInteger(current.revision), path);
    await status(path, "PATCH", {}, {}, 428);
    await status(path, "PATCH", {}, { "If-Match": "invalid" }, 400);
    await status(path, "POST", {}, {}, 405);
    await status(path, "PATCH", {}, { ...version(current.revision), Origin: "https://other.invalid" }, 403);
    const publicResponse = await status("/api/v1/" + resource, "GET", undefined, {}, 200);
    const publicData = await publicResponse.json();
    assert.ok(!("revision" in publicData), resource);
  }
  await status("/api/admin/enquiries?status=unknown", "GET", undefined, {}, 400);
  await status("/api/v1/enquiries/missing", "GET", undefined, {}, 404);
  await status("/api/v1/unknown", "GET", undefined, {}, 404);
  await status("/api/admin/unknown", "GET", undefined, {}, 404);
  await status("/api/v1/estimate", "POST", {}, {}, 422);
  await status("/api/v1/enquiries", "POST", {}, {}, 422);
  for (const path of ["/api/v1/estimate", "/api/v1/enquiries"]) {
    const response = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
    assert.equal(response.status, 400, path);
  }
  const malformed = await fetch(base + "/api/admin/site", {
    method: "PATCH",
    headers: { Authorization: "Basic " + Buffer.from("admin:" + password).toString("base64"), "Content-Type": "application/json", ...version(0) },
    body: "{",
  });
  assert.equal(malformed.status, 400);
  const comment = "/api/news/missing-api-test-record/comments";
  assert.equal((await fetch(base + comment, { method: "POST", body: new URLSearchParams({ name: "Test", text: "Hello" }) })).status, 404);
  assert.equal((await fetch(base + comment, { method: "POST", headers: { Origin: "https://other.invalid" } })).status, 403);
}
