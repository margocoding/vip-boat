import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, devices, expect } from "@playwright/test";
import sharp from "sharp";

async function saveVessel(page) {
  const [submitted] = await Promise.all([
    page.waitForResponse(response => response.request().method() === "POST" && new URL(response.url()).pathname === "/admin"),
    page.getByRole("button", { name: "Сохранить изменения", exact: true }).tap(),
  ]);
  assert.equal(submitted.status(), 303, "Сохранение карточки судна");
  await expect(page.getByText("Изменения сохранены.", { exact: true })).toBeVisible({ timeout: 15_000 });
}

async function verifyPhotoOrder(page, context, json) {
  const vesselApi = "/api/v1/vessels/meridian-381";
  const initial = await json(vesselApi);
  await page.goto("/admin?boat=meridian-381#edit-photos");
  const list = page.getByRole("list", { name: "Фотографии экстерьера" });
  const first = list.locator("li").first();
  const second = list.locator("li").nth(1);
  const a = await first.getAttribute("data-photo");
  const b = await second.getAttribute("data-photo");
  const field = page.locator('textarea[name="photos"]');
  const draft = await field.inputValue();
  assert.deepEqual([a, b], initial.images.slice(0, 2));
  await expect(first.locator("img")).toBeVisible();
  await first.locator("img").evaluate(image => image.decode());

  const touch = await context.newCDPSession(page);
  async function dragSecondToFirst(finish) {
    await first.scrollIntoViewIfNeeded();
    const from = await second.locator("[data-photo-grip]").boundingBox();
    const to = await first.locator("[data-photo-grip]").boundingBox();
    const point = y => ({ x: Math.round(from.x + from.width / 2), y: Math.round(y) });
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point(from.y + from.height / 2)] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point(to.y + to.height / 3)] });
    await expect(page.locator(".photo-order-floating")).toBeVisible();
    await expect(first).toHaveAttribute("data-photo", b);
    assert.deepEqual((await json(vesselApi)).images, initial.images);
    await touch.send("Input.dispatchTouchEvent", { type: finish, touchPoints: [] });
    await expect(page.locator(".photo-order-floating")).toHaveCount(0);
  }
  try {
    await dragSecondToFirst("touchCancel");
    await expect(first).toHaveAttribute("data-photo", a);
    await expect(field).toHaveValue(draft);
    await dragSecondToFirst("touchEnd");
    await expect(first).toHaveAttribute("data-photo", b);
  } finally { await touch.detach(); }

  await list.getByRole("button", { name: "Поднять фото 2", exact: true }).press("Enter");
  await expect(first).toHaveAttribute("data-photo", a);
  await expect(list.getByRole("button", { name: "Опустить фото 1", exact: true })).toBeFocused();
  await list.getByRole("button", { name: "Опустить фото 1", exact: true }).tap();
  await expect(first).toHaveAttribute("data-photo", b);

  await saveVessel(page);
  await page.reload();
  await expect(first).toHaveAttribute("data-photo", b);
  const saved = await json(vesselApi);
  assert.deepEqual(saved.images, [b, a, ...initial.images.slice(2)]);
  assert.deepEqual(saved.interiorImages, initial.interiorImages);
}

async function verifyInteriorPreview(page, browser, base, json) {
  const api = "/api/v1/vessels/meridian-381";
  const before = await json(api);
  const visitor = await browser.newPage({ baseURL: base, viewport: { width: 1440, height: 900 } });
  async function checkPreview(photo) {
    const src = /^[a-z0-9-]+$/i.test(photo) ? new RegExp("^/media/" + photo + "-[0-9]+\\.webp$") : photo;
    await visitor.goto("/arenda-yachty");
    const card = visitor.locator('[data-vessel="meridian-381"]');
    await card.locator(".card-cover").hover();
    await expect(card.locator(".card-cover__interior[data-ready] img")).toHaveAttribute("src", src);
    await visitor.goto("/arenda-yachty/meridian-381");
    const tile = visitor.locator(".vessel-gallery__thumbnail").filter({ hasText: "Интерьер" }).first();
    await expect(tile.locator("img")).toHaveAttribute("src", src);
  }
  try {
    await visitor.goto("/arenda-yachty");
    await visitor.getByRole("dialog", { name: "Cookie и аналитика" })
      .getByRole("button", { name: "Только необходимые" }).click();
    await checkPreview(before.interiorImages[0]);
    await page.goto("/admin?boat=meridian-381#edit-photos");
    const list = page.getByRole("list", { name: "Фотографии интерьера" });
    await list.getByRole("button", { name: "Поднять фото 3", exact: true }).tap();
    await list.getByRole("button", { name: "Поднять фото 2", exact: true }).tap();
    await saveVessel(page);
    const saved = await json(api);
    assert.equal(saved.images[0], before.images[0]);
    assert.equal(saved.interiorImages[0], before.interiorImages[2]);
    await checkPreview(saved.interiorImages[0]);
  } finally { await visitor.close(); }
}

export async function verifyFleetAndPhotoControls({ base, password, json, call, version }) {
  const section = "arenda-catera";
  const api = "/api/admin/fleet-order/" + section;
  const yachts = "/api/admin/fleet-order/arenda-yachty";
  const before = await json(api);
  const peer = await json(yachts);
  const browser = await chromium.launch();
  const context = await browser.newContext({
    ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, baseURL: base,
    httpCredentials: { username: "admin", password },
  });
  const page = await context.newPage();
  const vesselApi = "/api/admin/vessels/nord";
  try {
    await page.goto("/admin?section=fleet-order&category=" + section);
    const list = page.locator(".fleet-order-list");
    const last = list.locator("li").last();
    const moved = await last.locator('[name=slug]').inputValue();
    const label = await last.getByRole("link").textContent();
    await last.getByRole("button", { name: "В начало · " + label }).click();
    await expect(list.locator("li").first().getByRole("link")).toHaveText(label);
    await page.getByRole("button", { name: "Сохранить порядок" }).click();
    await expect(page.getByText("Порядок сохранён.")).toBeVisible();
    const after = await json(api);
    assert.deepEqual(after.order, [moved, ...before.order.slice(0, -1)]);
    assert.deepEqual(await json(yachts), peer);
    await json(api, "PATCH", { order: before.order }, version(before.revision), 409);
    await page.goto("/" + section);
    await expect(page.locator(".catalog-results .fleet-card").first()).toHaveAttribute("data-vessel", moved);
    const publicRows = await (await fetch(base + "/api/v1/vessels?section=" + section + "&limit=200")).json();
    assert.deepEqual(publicRows.items.map(row => row.slug), after.order);
    const least = Math.min(...publicRows.items.map(row => row.price));
    const cheapest = new Set(publicRows.items.filter(row => row.price === least).map(row => row.slug));
    await page.goto("/" + section + "?sort=price-asc");
    const first = await page.locator(".catalog-results .fleet-card").first().getAttribute("data-vessel");
    assert.ok(cheapest.has(first));
    await json(api, "PATCH", { order: before.order }, version(after.revision));

    const saleOrder = "/api/admin/fleet-order/prodazha-yacht";
    const saleA = { slug: "check-order-first", name: "Яхта для продажи А" };
    const saleB = { slug: "check-order-second", name: "Яхта для продажи Б" };
    for (const sale of [saleA, saleB]) {
      await json("/api/admin/sales", "POST", { ...sale, price: "100 ₽", meta: "12 м", image: "hero", href: "/contacts" }, {}, 201);
    }
    const salePrevious = await json(saleOrder);
    const reorderedSales = [saleB.slug, saleA.slug, ...salePrevious.order.filter(slug => slug !== saleA.slug && slug !== saleB.slug)];
    await json(saleOrder, "PATCH", { order: reorderedSales }, version(salePrevious.revision));
    await page.goto("/prodazha-yacht");
    const cards = page.locator("#sale-motor-yachts .sale__cards h3");
    await expect(cards.nth(0)).toHaveText(saleB.name);
    await expect(cards.nth(1)).toHaveText(saleA.name);
    const savedSales = await (await fetch(base + "/api/v1/sales?limit=200")).json();
    assert.deepEqual(savedSales.items.map(row => row.slug), reorderedSales);
    await page.goto("/admin?section=fleet-order&category=prodazha-yacht");
    await expect(list.locator("li a").nth(0)).toHaveText(saleB.name);
    await expect(list.locator("li a").nth(1)).toHaveText(saleA.name);

    await verifyPhotoOrder(page, context, json);
    await verifyInteriorPreview(page, browser, base, json);

    const name = "Проверка удаления фото.png";
    const bytes = await sharp({ create: { width: 37, height: 29, channels: 3, background: "#2c78ab" } }).png().toBuffer();
    const response = await context.request.post("/api/admin/uploads", {
      data: bytes, headers: { "X-File-Name": encodeURIComponent(name) },
    });
    assert.equal(response.status(), 201);
    const file = await response.json();
    assert.match(file.url, /^\/uploads\/[a-f0-9]{64}\.png$/);
    const remove = () => page.getByRole("button", { name: "Удалить фото · " + name });
    const modal = page.getByRole("dialog", { name: "Удалить фотографию?" });
    const confirm = () => modal.getByRole("button", { name: "Удалить файл" }).click();
    await page.goto("/admin?section=media&assetQuery=" + encodeURIComponent(name));
    await remove().click();
    await expect(modal.getByText(name)).toBeVisible();
    await expect(modal.getByRole("button", { name: "Оставить фото" })).toBeFocused();
    await modal.getByRole("button", { name: "Оставить фото" }).click();
    await expect(remove()).toBeVisible();
    assert.equal((await fetch(base + file.url)).status, 200);
    assert.equal((await call("/api/admin/uploads", "DELETE", { url: file.url })).status, 422);

    const vessel = await json(vesselApi);
    const linked = await json(vesselApi, "PATCH", { images: [...vessel.images, file.url] }, version(vessel.revision));
    await remove().click();
    await confirm();
    await expect(modal.getByText(/Фотография используется на сайте/)).toBeVisible();
    await modal.getByRole("button", { name: "Оставить фото" }).click();
    const unlinked = await json(vesselApi, "PATCH", { images: vessel.images }, version(linked.revision));
    await remove().click();
    await confirm();
    await expect(modal).toBeHidden();
    await expect(page.getByText("Фотография удалена.")).toBeVisible();
    await expect(remove()).toHaveCount(0);
    assert.equal((await fetch(base + file.url)).status, 404);
    await json(vesselApi, "PATCH", { images: [...vessel.images, file.url] }, version(unlinked.revision), 409);

    // The article tests use the original ZIP. Add a valid ZIP comment to
    // upload an independent package with a different content hash.
    const zip = await readFile(new URL("./fixtures/article-tour.zip", import.meta.url));
    const comment = Buffer.from("media deletion test");
    const tourZip = Buffer.concat([zip, comment]);
    tourZip.writeUInt16LE(comment.length, zip.length - 2);
    const video = await readFile(new URL("./layout/fixtures/square.mp4", import.meta.url));
    for (const [filename, bytes, button, heading, keep, done] of [
      ["Проверка удаления видео.mp4", video, "Удалить видео", "Удалить видео?", "Оставить видео", "Видео удалено."],
      ["Проверка удаления тура.zip", tourZip, "Удалить 3D-тур", "Удалить 3D-тур?", "Оставить 3D-тур", "3D-тур удалён."],
    ]) {
      const uploaded = await context.request.post("/api/admin/uploads", {
        data: bytes, headers: { "X-File-Name": encodeURIComponent(filename) },
      });
      assert.equal(uploaded.status(), 201);
      const asset = await uploaded.json();
      await page.goto("/admin?section=media&assetQuery=" + encodeURIComponent(filename));
      const removeAsset = page.getByRole("button", { name: button + " · " + filename });
      const dialog = page.getByRole("dialog", { name: heading });
      await removeAsset.click();
      await expect(dialog.getByText(filename)).toBeVisible();
      await expect(dialog.locator("img")).toBeHidden();
      await dialog.getByRole("button", { name: keep }).click();
      await expect(removeAsset).toBeVisible();
      assert.equal((await fetch(base + asset.url)).status, 200);
      await removeAsset.click();
      await dialog.getByRole("button", { name: "Удалить файл" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText(done)).toBeVisible();
      await expect(removeAsset).toHaveCount(0);
      assert.equal((await fetch(base + asset.url)).status, 404);
    }
  } finally { await browser.close(); }
}
