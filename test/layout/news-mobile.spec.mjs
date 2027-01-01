import { expect, test } from "@playwright/test";

test("news ticker keeps one readable line and the same colours across screen sizes", async ({ page }) => {
  await page.goto("/news");
  const ticker = page.locator("[data-news-ticker]");
  const window = ticker.locator("[data-news-ticker-window]");
  const links = window.locator("a");
  await expect(links.first()).toBeVisible();
  const colours = [];
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    // WebKit may still be painting the previous breakpoint during the resize.
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const state = await ticker.evaluate(root => ({
      background: getComputedStyle(root).backgroundColor,
      color: getComputedStyle(root).color,
      titles: [...root.querySelectorAll("a")].map(link => ({
        font: getComputedStyle(link).fontSize,
        lineHeight: getComputedStyle(link).lineHeight,
        whiteSpace: getComputedStyle(link).whiteSpace,
        height: link.getBoundingClientRect().height,
      })),
    }));
    colours.push([state.background, state.color]);
    expect(new Set(state.titles.map(title => title.font))).toEqual(new Set(["13px"]));
    expect(new Set(state.titles.map(title => title.lineHeight))).toEqual(new Set(["20px"]));
    expect(state.titles.every(title => title.whiteSpace === "nowrap" && title.height <= 21)).toBe(true);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      { message: `Horizontal overflow at ${width}px` }).toBeLessThanOrEqual(0);
  }
  expect(colours[1]).toEqual(colours[0]);
  expect(colours[2]).toEqual(colours[0]);
  await ticker.getByRole("button", { name: "Остановить ленту" }).click();
  await expect(ticker).toHaveAttribute("data-paused", "true");
  await expect(ticker.getByRole("button", { name: "Запустить ленту" })).toBeVisible();
});
