import { rentalYear } from "./fixtures/rental-dates.mjs";
import { selectRentalDate } from "./fixtures/rental-calendar.mjs";
import assert from "node:assert/strict";
import { devices, webkit } from "@playwright/test";

export async function verifyVesselRates({ base, password, call, json, version, restart }) {
  const path = "/api/admin/vessels/nord";
  const trip = { date: `${rentalYear}-05-09`, hour: 19, hours: 2, guests: 4, catering: "none", extras: ["serving"] };
  const quote = (slug, selection = trip) => json("/api/v1/estimate", "POST", { slug, selection });
  const others = ["moulin-rouge", "meridian-381"];
  const vessel = await json(path);
  await json(path, "PATCH", { rentalRates: null }, version(vessel.revision));
  const before = await Promise.all(["nord", ...others].map(slug => quote(slug)));
  const browser = await webkit.launch();
  try {
    const customer = await browser.newPage({ ...devices["iPhone 13"] });
    await customer.clock.setFixedTime(new Date(`${rentalYear}-05-01T08:00:00Z`));
    await customer.goto(base + "/arenda-catera/nord#estimate", { waitUntil: "domcontentloaded" });
    const calc = customer.locator("#estimate-drawer[open]");
    const manager = await browser.newPage({ ...devices["iPhone 13"], httpCredentials: { username: "admin", password } });
    await manager.goto(base + "/admin?boat=nord");
    const rates = manager.locator("#edit-rental-rates");
    assert.equal(await rates.getByLabel("Тарифы аренды").inputValue(), "category");
    await rates.getByLabel("Тарифы аренды").selectOption("vessel");
    const hourly = rates.getByRole("group", { name: "Цены по сезону и времени" });
    await hourly.getByRole("button", { name: "Добавить диапазон цен" }).click();
    const spring = hourly.locator("[data-editor-row]").last();
    await spring.getByLabel("Период для правил длительности").selectOption("spring");
    await spring.getByLabel("Сезон или название тарифа").fill("Весенний ночной тариф");
    await spring.getByLabel("Действует с (день.месяц или точная дата)").fill("01.03");
    const end = spring.getByLabel("По (включительно)");
    await end.fill("21.05");
    await spring.getByLabel("Начало времени").selectOption("21");
    await spring.getByLabel("Конец времени").selectOption("7");
    await spring.getByLabel("Пн–чт, ₽ за час").fill("9000");
    await spring.getByLabel("Пт–вс, ₽ за час").fill("9000");
    await rates.getByRole("button", { name: "Добавить событие" }).click();
    await rates.getByLabel("Название события").fill("Салют 9 мая");
    await rates.getByLabel("Первый день").fill(trip.date);
    await rates.getByLabel("Цена за час, ₽").fill("12000");
    await rates.getByRole("button", { name: "Добавить событие" }).click();
    const forum = rates.getByRole("group", { name: "Особые даты" }).locator("[data-editor-row]").last();
    await forum.getByLabel("Название события").fill("Форум");
    await forum.getByLabel("Первый день").fill(`${rentalYear}-06-03`);
    await forum.getByLabel("Последний день, если их несколько").fill(`${rentalYear}-06-05`);
    await forum.getByLabel("Цена за час, ₽").fill("14000");
    assert.ok(await manager.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const save = async (expected = 303) => {
      const [response] = await Promise.all([
        manager.waitForResponse(response => response.request().method() === "POST" && new URL(response.url()).pathname === "/admin"),
        manager.getByRole("button", { name: "Сохранить изменения" }).click(),
      ]);
      assert.equal(response.status(), expected);
      await manager.locator(expected === 303 ? ".saved" : '[role="alert"]').waitFor();
    };
    await end.fill("30.02");
    await save(422);
    assert.match(await manager.getByRole("alert").innerText(), /укажите день и месяц/i);
    assert.equal(await forum.getByLabel("Цена за час, ₽").inputValue(), "14000");
    assert.deepEqual(await quote("nord"), before[0]);
    await end.fill("21.05");
    await save();
    assert.equal(await rates.getByLabel("Цена за час, ₽").first().inputValue(), "12000");
    const saved = await json(path);
    const rules = saved.rentalRates;
    const night = { label: "Весенний ночной тариф", season: "spring", from: "03-01", to: "05-21",
      startHour: 21, endHour: 7, weekdayPrice: 9000, weekendPrice: 9000 };
    assert.deepEqual(rules.hourlyPrices, [night]);
    assert.deepEqual(rules.specialDates[0], { label: "Салют 9 мая", from: trip.date, to: trip.date, price: 12000 });
    assert.deepEqual((await json("/api/v1/vessels/nord")).rentalRates, rules);
    const actual = await quote("nord");
    assert.equal(actual.hire, 24000);
    assert.equal(actual.total, 29000);
    for (const date of [`${rentalYear}-06-03`, `${rentalYear}-06-04`, `${rentalYear}-06-05`]) {
      assert.equal((await quote("nord", { ...trip, date })).hire, 28000);
    }
    assert.deepEqual(await Promise.all(others.map(slug => quote(slug))), before.slice(1));
    assert.equal((await quote("nord", { ...trip, hour: 23 })).hire, 12000 + 9000);
    const quoted = await call("/api/v1/estimate", "POST", { slug: "nord", selection: trip, pricingRevision: before[0].pricingRevision });
    assert.equal(quoted.status, 409);

    await customer.reload({ waitUntil: "domcontentloaded" });
    await selectRentalDate(calc, trip.date);
    await calc.getByLabel("Начало", { exact: true }).selectOption(String(trip.hour));
    await calc.getByLabel("Часов", { exact: true }).selectOption(String(trip.hours));
    await calc.getByLabel("Гостей", { exact: true }).selectOption(String(trip.guests));
    await calc.getByRole("checkbox", { name: /Сервировка/ }).check();
    const money = node => node.innerText().then(value => Number(value.replace(/\D/g, "")));
    assert.deepEqual(await Promise.all((await calc.locator(".estimate__lines dd").all()).map(money)), [24000,5000]);
    assert.equal(await money(calc.locator(".estimate__total strong")), actual.total);
    await calc.getByRole("button", { name: "Продолжить к заявке" }).click();
    const snapshot = JSON.parse(await customer.locator('dialog.enquire-dialog input[name="estimate"]').inputValue());
    assert.equal(snapshot.pricingRevision, actual.pricingRevision);
    assert.equal(snapshot.expectedTotal, actual.total);
    const lead = await json("/api/v1/enquiries", "POST", { name: "Гость", contact: "rates@example.invalid", privacy: true, data: true, terms: true, estimate: snapshot }, {}, 201);
    assert.deepEqual(JSON.parse((await json("/api/admin/enquiries/" + lead.id)).estimate), actual);
    await restart();
    assert.deepEqual((await json(path)).rentalRates, rules);
    assert.deepEqual(await quote("nord"), actual);

    const special = rules.specialDates[0];
    for (const invalid of [
      { hourlyPrices: [{ ...night, to: "02-30" }] },
      { hourlyPrices: [{ ...night, weekdayPrice: 0 }] },
      { specialDates: [{ ...special, to: `${rentalYear}-05-08` }] },
      { hourlyPrices: [{ ...night, endHour: night.startHour }] },
    ]) {
      const response = await call(path, "PATCH", { rentalRates: { ...rules, ...invalid } }, version(saved.revision));
      assert.equal(response.status, 422);
    }
    assert.equal((await json(path)).revision, saved.revision);
    await manager.goto(base + "/admin?boat=nord");
    await forum.getByRole("button", { name: "Удалить событие" }).click();
    await save();
    assert.equal((await json(path)).rentalRates.specialDates.length, 1);
    assert.notEqual((await quote("nord", { ...trip, date: `${rentalYear}-06-04` })).hire, 28000);
    await manager.goto(base + "/admin?boat=nord");
    await rates.getByLabel("Тарифы аренды").selectOption("category");
    await save();
    assert.equal((await json(path)).rentalRates, null);
    assert.deepEqual(await quote("nord"), before[0]);
    assert.deepEqual(JSON.parse((await json("/api/admin/enquiries/" + lead.id)).estimate), actual);

    // Each ship can have a shorter/longer minimum and its own cleaning fee,
    // while both still inherit the rest of the category calculator.
    const shipScope = "/api/admin/pricing/arenda-teplohoda";
    const shipSettings = await json(shipScope);
    const cleaningService = { id:"test-cleaning", label:"Уборка после рейса", price:5000, unit:"booking", enabled:true };
    const category = await json(shipScope, "PATCH", {
      minHours:2,
      minHoursRules:[{days:"weekend",period:"any",fromHour:0,toHour:24,hours:4}],
      extras:[...shipSettings.extras, cleaningService],
    }, version(shipSettings.revision));
    const date = `${rentalYear}-01-08`; // Friday by the fixture calendar.
    const shipTrip = {...trip,date,hour:12,hours:4,extras:["test-cleaning"]};
    const peerBefore = await quote("alta",shipTrip);
    const shipBefore = await quote("siesta",shipTrip);
    assert.equal(shipBefore.extras[0].price,5000);
    const invalidShort = await call("/api/v1/estimate","POST",{slug:"siesta",selection:{...shipTrip,hours:2}});
    assert.equal(invalidShort.status,422);
    await manager.goto(base + "/admin?boat=siesta");
    const custom = manager.locator("#edit-vessel-calculator");
    const durationMode = custom.getByRole("combobox", { name: "Минимальная длительность", exact: true });
    await durationMode.selectOption("vessel");
    await custom.getByLabel("Базовый минимум часов").fill("2");
    await custom.getByRole("button",{name:"Добавить правило"}).click();
    const rule = custom.locator("[data-editor-row]").last();
    await rule.getByRole("combobox", { name: "Дни", exact: true }).selectOption("fri_sat");
    await rule.getByLabel("С даты (необязательно)").fill(`${rentalYear}-01-07`);
    await rule.getByLabel("По дату включительно").fill(`${rentalYear}-01-10`);
    await rule.getByLabel("Начало аренды с").selectOption("23.5");
    await rule.getByLabel("До (не включая)").selectOption("8");
    await rule.getByLabel("Минимум часов",{exact:true}).fill("3");
    await custom.getByLabel("Уборка после рейса, ₽ за аренду").fill("2500");
    await save();
    const savedShip = await json("/api/admin/vessels/siesta");
    assert.deepEqual(savedShip.calculatorOverrides,{
      duration:{minHours:2,minHoursRules:[{days:"fri_sat",period:"any",fromDate:`${rentalYear}-01-07`,toDate:`${rentalYear}-01-10`,fromHour:23.5,toHour:8,hours:3}]},
      cleaningPrice:2500,
    });
    const revisedTrip = {...shipTrip,hours:2};
    const shipActual = await quote("siesta",revisedTrip);
    assert.equal(shipActual.extras[0].price,2500);
    assert.deepEqual(await quote("alta",shipTrip),peerBefore);
    assert.notEqual(shipActual.pricingRevision,shipBefore.pricingRevision);
    assert.equal((await call("/api/v1/estimate","POST",{slug:"siesta",selection:{...revisedTrip,hour:23.5}})).status,422);
    assert.equal((await call("/api/v1/estimate","POST",{slug:"siesta",selection:revisedTrip,pricingRevision:shipBefore.pricingRevision})).status,409);
    assert.equal((await call("/api/admin/vessels/siesta","PATCH",{calculatorOverrides:{cleaningPrice:-1}},version(savedShip.revision))).status,422);

    await customer.clock.setFixedTime(new Date(`${rentalYear}-01-01T08:00:00Z`));
    await customer.goto(base + "/arenda-teplohoda/siesta#estimate",{waitUntil:"domcontentloaded"});
    await selectRentalDate(calc,date);
    await calc.getByLabel("Начало",{exact:true}).selectOption("12");
    await calc.getByLabel("Часов",{exact:true}).selectOption("2");
    await calc.getByLabel("Гостей",{exact:true}).selectOption(String(revisedTrip.guests));
    await calc.getByRole("checkbox",{name:/Уборка после рейса/}).check();
    assert.equal(await money(calc.locator(".estimate__total strong")),shipActual.total);
    await calc.getByRole("button",{name:"Продолжить к заявке"}).click();
    const shipSnapshot = JSON.parse(await customer.locator('dialog.enquire-dialog input[name="estimate"]').inputValue());
    assert.equal(shipSnapshot.pricingRevision,shipActual.pricingRevision);
    assert.equal(shipSnapshot.expectedTotal,shipActual.total);

    await restart();
    assert.deepEqual(await quote("siesta",revisedTrip),shipActual);
    await manager.goto(base+"/admin?boat=siesta");
    await durationMode.selectOption("category");
    await custom.getByLabel("Уборка после рейса, ₽ за аренду").fill("");
    await save();
    assert.equal((await json("/api/admin/vessels/siesta")).calculatorOverrides,null);
    assert.deepEqual(await quote("siesta",shipTrip),shipBefore);
    await json(shipScope,"PATCH",{inherit:true},version(category.revision));
  } finally {
    await browser.close();
  }
  console.log("OK · vessel calendar, special date, overnight quote, mobile admin and customer, unchanged peers, immutable enquiry");
}
