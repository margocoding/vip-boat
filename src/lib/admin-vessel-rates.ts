import { editorGroup, escape, InvalidInput } from "./admin-layout";
import { seasonNames, type HourlyPrice, type Season, type SpecialRate, type VesselRates } from "./vessel-rates";
import type { MinHoursRule } from "./estimate";

const seasons = Object.keys(seasonNames) as Season[];
const numeric = (value: string | null) => value?.trim() ? Number(value) : undefined;
const amount = 'type="number" step="any" min="0" max="20" required';

function input(name: string, label: string, value: string | number | undefined, props: string) {
  return `<label>${label}<input name="${name}" value="${escape(value)}" ${props}></label>`;
}

function hourSelect(name: string, label: string, value: string | number, last: number, first = 0) {
  const options = Array.from({ length: last - first + 1 }, (_, index) => index + first)
    .map(hour =>
    `<option value="${hour}"${String(hour) === String(value) ? " selected" : ""}>${String(hour).padStart(2, "0")}:00</option>`);
  return `<label>${label}<select name="${name}">${options.join("")}</select></label>`;
}

function eventValues(form: URLSearchParams) {
  const labels = form.getAll("special.label");
  const dates = form.getAll("special.from"), ends = form.getAll("special.to"), prices = form.getAll("special.price");
  const factors = form.getAll("special.factor");
  return labels.map((label, index) => ({
    label: label.trim(), from: dates[index] ?? "", to: ends[index] ?? "", price: prices[index] ?? "", factor: factors[index] ?? "",
  }));
}

function eventEditor(event: Partial<Omit<SpecialRate, "price" | "factor"> & { price: number | string; factor: number | string }> = {}) {
  return `<div data-editor-row><div class="fields">
    ${input("special.label", "Название события", event.label, 'maxlength="120" required')}
    ${input("special.price", "Цена за час, ₽ (если задана, коэффициенты не действуют)", event.price, 'type="number" min="1" max="10000000" step="1"')}
    ${input("special.factor", "Или коэффициент вместо сезонного", event.factor, 'type="number" step="any" min="0" max="20"')}
    ${input("special.from", "Первый день", event.from, 'type="date" required')}
    ${input("special.to", "Последний день, если их несколько", event.to === event.from ? "" : event.to, 'type="date"')}
    </div><button type="button" data-editor-action="remove">Удалить событие</button></div>`;
}

function fixedEventEditor(event: Partial<Omit<SpecialRate, "price" | "factor"> & { price: number | string }> = {}) {
  return `<div data-editor-row><div class="fields">
    ${input("special.label", "Название события", event.label, 'maxlength="120" required')}
    ${input("special.price", "Фиксированная цена за час, ₽", event.price, 'type="number" min="1" max="10000000" step="1" required')}
    ${input("special.from", "Первый день", event.from, 'type="date" required')}
    ${input("special.to", "Последний день, если их несколько", event.to === event.from ? "" : event.to, 'type="date"')}
    </div><button type="button" data-editor-action="remove">Удалить событие</button></div>`;
}

function hourlyPriceValues(form: URLSearchParams) {
  const from = form.getAll("hourly.from"), to = form.getAll("hourly.to");
  const starts = form.getAll("hourly.start"), ends = form.getAll("hourly.end");
  const weekdays = form.getAll("hourly.weekday"), weekends = form.getAll("hourly.weekend");
  const labels = form.getAll("hourly.label");
  return from.map((date, index) => ({
    label: labels[index] ?? "", season: form.getAll("hourly.season")[index] ?? "", from: date, to: to[index] ?? "",
    startHour: starts[index] ?? "", endHour: ends[index] ?? "",
    weekdayPrice: weekdays[index] ?? "", weekendPrice: weekends[index] ?? "",
  }));
}

function hourlyPriceEditor(row: Partial<Record<keyof HourlyPrice, string | number>> = {}) {
  const dates = 'type="text" inputmode="text" placeholder="ДД.ММ или ГГГГ-ММ-ДД" maxlength="10" pattern="([0-9]{1,2}[.][0-9]{1,2}|[0-9]{4}-[0-9]{2}-[0-9]{2})" required';
  return `<div data-editor-row><div class="fields">
    <input type="hidden" name="hourly.season" value="${escape(row.season)}">
    ${input("hourly.label", "Сезон или название тарифа", row.label, 'maxlength="120" required')}
    ${input("hourly.from", "Действует с (день.месяц или точная дата)", displayRateDate(row.from as string | undefined), dates)}
    ${input("hourly.to", "По (включительно)", displayRateDate(row.to as string | undefined), dates)}
    ${hourSelect("hourly.start", "Начало времени", row.startHour ?? 10, 23)}
    ${hourSelect("hourly.end", "Конец времени", row.endHour ?? 18, 24, 1)}
    ${input("hourly.weekday", "Пн–чт, ₽ за час", row.weekdayPrice, 'type="number" min="1" max="10000000" step="1" required')}
    ${input("hourly.weekend", "Пт–вс, ₽ за час", row.weekendPrice, 'type="number" min="1" max="10000000" step="1" required')}
    </div><button type="button" data-editor-action="remove">Удалить строку</button></div>`;
}

const displayDay = (day?: string) => day ? day.split("-").reverse().join(".") : "";
const displayRateDate = (day?: string) => day?.length === 10 ? day : displayDay(day);
const monthDay = (value: string) => value.split(".").reverse().map(n => n.padStart(2, "0")).join("-");
const rateDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : monthDay(value);

const modeLabels = {
  vessel: { inherited: "По правилам категории", custom: "Фиксированные цены для этого судна", calendar: "Цены судна" },
  pricing: { inherited: "Стандартный: коэффициенты выше, сезоны 22.05–13.09 и 10.06–05.07, вечер с 18:00", custom: "Свой календарь: даты сезонов, время, особые даты", calendar: "Календарь категории" },
};

export function vesselRatesEditor(saved: VesselRates | null | undefined, inherited: VesselRates, draft?: URLSearchParams, scope: keyof typeof modeLabels = "vessel") {
  const modes = modeLabels[scope];
  const rates = saved ?? inherited;
  const form = draft?.has("rateMode") ? draft : undefined;
  const custom = form ? form.get("rateMode") === "vessel" : !!saved;
  const value = (name: string, fallback: string | number) => form?.get(name) ?? fallback;
  const dates = 'type="text" inputmode="text" placeholder="ДД.ММ" maxlength="5" pattern="[0-9]{1,2}[.][0-9]{1,2}"';
  if (scope === "vessel") {
    const hourlyRows = form?.has("hourlyPriceEditor") ? hourlyPriceValues(form) : rates.hourlyPrices ?? [];
    const events = form ? eventValues(form) : rates.specialDates;
    return editorGroup("rental-rates", "Фиксированные цены аренды",
      `<label>Тарифы аренды<select name="rateMode">
        <option value="category"${custom ? "" : " selected"}>${modes.inherited}</option>
        <option value="vessel"${custom ? " selected" : ""}>${modes.custom}</option></select></label>
      <fieldset class="vessel-rates" data-rate-fields ${custom ? "" : "hidden disabled"}><legend>${modes.calendar}</legend>
      <p>Укажите готовую цену в рублях за час. Пятница, суббота и воскресенье используют цену «Пт–вс». Если строки пересекаются, действует последняя строка. Миграция автоматически перенесёт существующие тарифы сюда из коэффициентов.</p>
      <input type="hidden" name="calendarReferenceHour" value="12">
      <input type="hidden" name="hourlyPriceEditor" value="1">
      <fieldset data-editor><legend>Цены по сезону и времени</legend>
      <div data-editor-rows>${hourlyRows.map(hourlyPriceEditor).join("")}</div><template>${hourlyPriceEditor()}</template>
      <button type="button" data-editor-action="add">Добавить диапазон цен</button></fieldset>
      <fieldset data-editor><legend>Особые даты</legend><p>Для события укажите фиксированную цену за час и период действия.</p>
      <div data-editor-rows>${events.map(fixedEventEditor).join("")}</div><template>${fixedEventEditor()}</template>
      <button type="button" data-editor-action="add">Добавить событие</button></fieldset></fieldset>`);
  }
  const seasonsHtml = seasons.map(key => {
    const range = rates.seasons?.[key];
    const prefix = "season." + key + ".";
    const from = value(prefix + "from", displayDay(range?.from)), to = value(prefix + "to", displayDay(range?.to));
    const factor = value(prefix + "factor", range?.factor ?? 1);
    const summary = from || to ? `${from} – ${to} · ×${String(factor).replace(".", ",")}` : "Даты не заданы";
    return `<details class="rate-season border-b border-b-rule"${form && (from || to) ? " open" : ""}><summary>${seasonNames[key]} <small>${escape(summary)}</small></summary><div class="fields">
      ${input(prefix + "from", "С какого дня", from, dates)}
      ${input(prefix + "to", "По какой день включительно", to, dates)}
      ${input(prefix + "factor", "Коэффициент", factor, amount)}
      </div></details>`;
  }).join("");
  const events = form ? eventValues(form) : rates.specialDates;
  return editorGroup("rental-rates", "Коэффициенты аренды",
    `<label>Тарифы аренды<select name="rateMode">
      <option value="category"${custom ? "" : " selected"}>${modes.inherited}</option>
      <option value="vessel"${custom ? " selected" : ""}>${modes.custom}</option></select></label>
    <fieldset class="vessel-rates" data-rate-fields ${custom ? "" : "hidden disabled"}><legend>${modes.calendar}</legend>
    <p>Сезоны повторяются каждый год. Укажите день и месяц. Чтобы пропустить сезон, оставьте обе даты пустыми. Высокий сезон имеет приоритет. Вне сезонов действует базовая цена.</p>
    ${seasonsHtml}
    <fieldset><legend>Дни недели и время</legend><div class="fields">
    ${input("rateWeekend", "Коэффициент с пятницы по воскресенье", value("rateWeekend", rates.weekend ?? 1), amount)}
    ${hourSelect("band.start", "Начало интервала", value("band.start", rates.timeBand?.startHour ?? 18), 23)}
    ${hourSelect("band.end", "Конец интервала", value("band.end", rates.timeBand?.endHour ?? 8), 24)}
    ${input("band.factor", "Коэффициент времени суток", value("band.factor", rates.timeBand?.factor ?? 1), amount)}
    </div><p>Время петербургское. Конечный час считается по обычному тарифу. Коэффициент 1 сохраняет цену.</p></fieldset>
    <fieldset data-editor><legend>Особые даты</legend><p>Для салюта можно задать один день, для форума или Алых парусов — период. Укажите цену за час или коэффициент. Цена заменяет все коэффициенты, коэффициент заменяет сезонный. В календаре на сайте эти даты подсвечиваются.</p>
    <div data-editor-rows>${events.map(eventEditor).join("")}</div><template>${eventEditor()}</template>
    <button type="button" data-editor-action="add">Добавить событие</button></fieldset></fieldset>`);
}

export const vesselRatesScript = `
document.addEventListener("change", event => {
  if (event.target.name !== "rateMode") return;
  const fields = event.target.form.querySelector("[data-rate-fields]");
  fields.disabled = fields.hidden = event.target.value !== "vessel";
});
document.addEventListener("input", event => {
  const season = event.target.closest(".rate-season");
  if (!season) return;
  const [from, to, factor] = Array.from(season.querySelectorAll("input"), field => field.value);
  season.querySelector("small").textContent = from || to ? from + " – " + to + " · ×" + factor.replace(".", ",") : "Даты не заданы";
});`;

export function parseVesselRates(form: URLSearchParams) {
  if (form.get("rateMode") === "category") return null;
  if (form.get("rateMode") !== "vessel") throw new InvalidInput("Выберите правила категории или собственный тариф судна.");
  if (form.has("hourlyPriceEditor")) {
    const rows = hourlyPriceValues(form).map(row => ({
      label: row.label.trim(), season: row.season || undefined, from: rateDate(row.from.trim()), to: rateDate(row.to.trim()),
      startHour: numeric(row.startHour as string), endHour: numeric(row.endHour as string),
      weekdayPrice: numeric(row.weekdayPrice as string), weekendPrice: numeric(row.weekendPrice as string),
    }));
    return {
      hourlyPrices: rows,
      specialDates: eventValues(form).map(row => ({
        label: row.label, from: row.from, to: row.to || row.from, price: numeric(row.price),
      })),
      calendarReferenceHour: numeric(form.get("calendarReferenceHour")) ?? 12,
    };
  }
  const ranges = Object.fromEntries(seasons.map(key => {
    const prefix = "season." + key + ".";
    const from = form.get(prefix + "from")?.trim() ?? "", to = form.get(prefix + "to")?.trim() ?? "";
    if (Boolean(from) !== Boolean(to)) throw new InvalidInput("Укажите обе даты сезона «" + seasonNames[key] + "».");
    return [key, from || to ? { from: monthDay(from), to: monthDay(to), factor: numeric(form.get(prefix + "factor")) } : null];
  }));
  return {
    seasons: ranges, weekend: numeric(form.get("rateWeekend")),
    timeBand: { startHour: numeric(form.get("band.start")), endHour: numeric(form.get("band.end")), factor: numeric(form.get("band.factor")) },
    specialDates: eventValues(form).map(row => ({ ...row, to: row.to || row.from, price: numeric(row.price), factor: numeric(row.factor) })),
  };
}

const ruleDays = { all: "Все дни", weekend: "Пятница — воскресенье" } as const;
const rulePeriods = { any: "Круглый год", season: "Сезон и высокий сезон", peak: "Только высокий сезон" } as const;

function ruleSelect<T extends Record<string, string>>(name: string, label: string, options: T, value?: string) {
  return `<label>${label}<select name="${name}">${Object.entries(options).map(([id, text]) =>
    `<option value="${id}"${id === value ? " selected" : ""}>${text}</option>`).join("")}</select></label>`;
}

function ruleEditor(rule: Partial<Record<"days" | "period" | "fromHour" | "toHour" | "hours", string | number>> = {}) {
  return `<div data-editor-row><div class="fields">
    ${ruleSelect("rule.days", "Дни", ruleDays, String(rule.days ?? "all"))}
    ${ruleSelect("rule.period", "Период", rulePeriods, String(rule.period ?? "any"))}
    ${hourSelect("rule.from", "Начало аренды с", rule.fromHour ?? 0, 23)}
    ${hourSelect("rule.to", "До (не включая)", rule.toHour ?? 24, 24)}
    ${input("rule.hours", "Минимум часов", rule.hours, 'type="number" min="1" max="24" step="1" required')}
    </div><button type="button" data-editor-action="remove">Удалить правило</button></div>`;
}

export function minHoursEditor(rules: MinHoursRule[] | undefined, draft?: URLSearchParams) {
  const rows = draft?.has("minHoursEditor") ? ruleValues(draft) : rules ?? [];
  return editorGroup("min-hours", "Минимальная длительность по времени",
    `<input type="hidden" name="minHoursEditor" value="1"><fieldset data-editor><legend>Правила</legend>
    <p>Правило срабатывает, если аренда начинается в указанные часы. Например, для теплоходов: пятница — воскресенье, весь день (00:00–24:00), минимум 4 часа; все дни с 17:00 до 08:00, минимум 4 часа. Для высокого сезона: с 10:00 до 15:00 — 2 часа, с 15:00 до 18:00 — 4 часа. Из подходящих правил действует самое строгое.</p>
    <div data-editor-rows>${rows.map(ruleEditor).join("")}</div><template>${ruleEditor()}</template>
    <button type="button" data-editor-action="add">Добавить правило</button></fieldset>`);
}

function ruleValues(form: URLSearchParams) {
  const days = form.getAll("rule.days"), periods = form.getAll("rule.period");
  const from = form.getAll("rule.from"), to = form.getAll("rule.to"), hours = form.getAll("rule.hours");
  return days.map((day, index) => ({ days: day, period: periods[index], fromHour: from[index], toHour: to[index], hours: hours[index] }));
}

export function parseMinHoursRules(form: URLSearchParams) {
  if (!form.has("minHoursEditor")) return undefined;
  return ruleValues(form).map(rule => ({
    days: rule.days, period: rule.period, fromHour: numeric(rule.fromHour), toHour: numeric(rule.toHour), hours: numeric(rule.hours),
  }));
}
