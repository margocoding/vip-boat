import assert from "node:assert/strict";

async function formattedDate(control, date, options) {
  return control.evaluate((_, { date, options }) => {
    const locale = { ru: "ru-RU", en: "en-GB", zh: "zh-CN" }[document.documentElement.lang] || "ru-RU";
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
  }, { date, options });
}

export async function assertRentalDate(drawer, date) {
  const control = drawer.locator(".estimate__date-control");
  assert.equal(await control.innerText(), await formattedDate(control, date, { day: "2-digit", month: "2-digit", year: "numeric" }));
}

export async function selectRentalDate(drawer, date) {
  const control = drawer.locator(".estimate__date-control");
  const target = await formattedDate(control, date, { month: "long", year: "numeric" });
  await control.click();
  const calendar = drawer.locator(".estimate__calendar");
  const title = calendar.locator(".estimate__calendar-header strong");
  for (let i = 0; await title.innerText() !== target; i++) {
    assert.ok(i < 36, "Дата за пределами календаря: " + date);
    await calendar.locator(".estimate__calendar-header button").last().click();
  }
  await calendar.getByRole("button", { name: String(Number(date.slice(-2))), exact: true }).click();
  await assertRentalDate(drawer, date);
}
