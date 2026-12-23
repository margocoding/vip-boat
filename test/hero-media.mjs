import assert from "node:assert/strict";
import { expect } from "@playwright/test";

export async function verifyHeroMedia({ page, base, uploadedVideo, engine, json, version, database }) {
  const api = "/api/admin/site";
  const initial = await json(api);
  const fields = page.locator("textarea[name=heroPhotos]");
  const save = page.getByRole("button", { name: "Сохранить", exact: true });
  const visitor = await page.context().browser().newPage({
    viewport: page.viewportSize(), reducedMotion: engine === "webkit" ? "reduce" : "no-preference",
  });
  if (engine === "webkit") {
    // WebKit on Linux can ignore the emulated preference in matchMedia.
    await visitor.addInitScript(() => {
      const match = window.matchMedia.bind(window);
      window.matchMedia = query => {
        const result = match(query);
        if (query === "(prefers-reduced-motion: reduce)") {
          Object.defineProperty(result, "matches", { value: true });
        }
        return result;
      };
    });
  }
  const hero = visitor.locator(".hero--carousel");
  const video = hero.locator("video");
  const plays = () => expect.poll(() => video.evaluate(el =>
    el.videoWidth && !el.paused ? el.currentTime : 0), { timeout: 12000 }).toBeGreaterThan(.1);
  try {
    await fields.fill("hero\nmeridian-381\nalta");
    if (engine === "chromium") {
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
      const library = page.locator("details.assets").filter({ has: page.locator("[data-asset-list]") });
      if (!(await library.evaluate(element => element.open))) await library.locator("summary").first().click();
      const link = library.locator(".file-link").filter({ has: page.locator("input[value=" + JSON.stringify(uploadedVideo) + "]") });
      await link.getByRole("button", { name: "Копировать ссылку" }).click();
      await expect(link.getByRole("status")).toHaveText("Ссылка скопирована.");
      await fields.focus();
      await fields.evaluate(el => el.setSelectionRange(0, 0));
      await fields.press(process.platform === "darwin" ? "Meta+v" : "Control+v");
    } else {
      await fields.evaluate((el, url) => {
        el.focus();
        el.setSelectionRange(0, 0);
        const clipboardData = new DataTransfer();
        clipboardData.setData("text/plain", url);
        el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
      }, uploadedVideo);
    }
    await expect(fields).toHaveValue([uploadedVideo, "meridian-381", "alta"].join("\n"));
    await save.click();
    await expect(page.locator(".saved")).toBeVisible();
    await page.reload();
    await expect(fields).toHaveValue([uploadedVideo, "meridian-381", "alta"].join("\n"));
    await visitor.bringToFront();
    await visitor.goto(base);
    if (engine === "webkit") {
      await expect(hero.getByRole("button", { name: "Включить видео" })).toBeVisible().catch(async error => {
        console.error("Hero diagnostics", await hero.evaluate(element => ({
          buttons: [...element.querySelectorAll("button")].map(button => button.getAttribute("aria-label")),
          videos: [...element.querySelectorAll("video")].map(video => ({ src: video.getAttribute("data-src"), paused: video.paused })),
          reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
          boot: !!element.querySelector("[data-media-boot]"),
        })));
        throw error;
      });
      expect(await video.getAttribute("src")).toBeNull();
      await hero.getByRole("button", { name: "Включить видео" }).click();
    }
    await plays();
    await expect(video).toHaveAttribute("src", uploadedVideo);
    await expect(video).toHaveCSS("opacity", "1");
    assert.ok(!(await visitor.locator('meta[property="og:image"]').getAttribute("content")).includes(".mp4"));
    await hero.getByRole("button", { name: "Приостановить видео" }).click();
    await expect.poll(() => video.evaluate(el => el.paused)).toBe(true);
    await hero.getByRole("button", { name: "Следующий кадр" }).click();
    await expect(hero.locator(".carousel-position")).toContainText("2 / 3");
    await expect(video).toHaveCount(0);

    const valid = await json(api);
    const broken = uploadedVideo + "hero";
    await fields.fill([broken, "alta"].join("\n"));
    await save.click();
    await expect(fields).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#error-heroPhotos")).toContainText("Строка 1.");
    assert.deepEqual((await json(api)).heroPhotos, valid.heroPhotos);
    if (engine === "chromium") {
      const site = await database.db.boatRecord.findUniqueOrThrow({ where: { key: "settings/site" } });
      await database.db.boatRecord.update({ where: { key: "settings/site" }, data: { payload: { ...site.payload, heroPhotos: [broken] } } });
      assert.deepEqual((await json(api)).heroPhotos, [uploadedVideo]);
      await visitor.reload();
      await plays();
      await expect(video).toHaveJSProperty("loop", true);
      await expect(hero.locator("img").first()).toHaveJSProperty("complete", true);
      await expect(hero.getByRole("button", { name: "Следующий кадр" })).toHaveCount(0);
    }
    await visitor.emulateMedia({ reducedMotion: "reduce" });
    let release;
    const scripts = new Promise(resolve => { release = resolve; });
    await visitor.route(/\/_next\/static\/.*\.js(?:\?|$)/, async route => { await scripts; await route.continue(); });
    try {
      await visitor.goto(base, { waitUntil: "commit" });
      await expect(hero.locator("[data-media-boot]")).toHaveCount(1);
      await hero.getByRole("button", { name: "Включить видео" }).click();
      await plays();
    } finally { release(); }
    await visitor.waitForLoadState("load");
    await expect(hero.locator("[data-media-boot]")).toHaveCount(0);
    await plays();
  } finally {
    await visitor.close();
    const latest = await json(api);
    await json(api, "PATCH", { heroPhotos: initial.heroPhotos }, version(latest.revision));
  }
}
