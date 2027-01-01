import { editorGroup, escape, InvalidInput } from "./admin-layout";
import { type HourlyPrice, type SpecialRate, type VesselRates } from "./vessel-rates";
import type { MinHoursRule, VesselCalculatorOverrides } from "./estimate";

const numeric = (value: string | null) => value?.trim() ? Number(value) : undefined;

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
  return labels.map((label, index) => ({
    label: label.trim(), from: dates[index] ?? "", to: ends[index] ?? "", price: prices[index] ?? "",
  }));
}

function fixedEventEditor(event: Partial<Omit<SpecialRate, "price"> & { price: number | string }> = {}) {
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
    <label>Период для правил длительности<select name="hourly.season">      <option value=""${row.season === "" ? " selected" : ""}>Без отметки</option>
      <option value="spring"${row.season === "spring" ? " selected" : ""}>Весна</option>
      <option value="summer"${row.season === "summer" ? " selected" : ""}>Лето</option>
      <option value="peak"${row.season === "peak" ? " selected" : ""}>Высокий сезон</option>
      <option value="autumn"${row.season === "autumn" ? " selected" : ""}>Осень</option>
    </select></label>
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

export function vesselRatesEditor(saved: VesselRates | null | undefined, inherited: VesselRates, draft?: URLSearchParams) {
  const rates = saved ?? inherited;
  const form = draft?.has("rateMode") ? draft : undefined;
  const custom = form ? form.get("rateMode") === "vessel" : !!saved;
  const hourlyRows = form?.has("hourlyPriceEditor") ? hourlyPriceValues(form) : rates.hourlyPrices ?? [];
  const events = form ? eventValues(form) : rates.specialDates;
  return editorGroup("rental-rates", "Фиксированные цены аренды",
    `<label>Тарифы аренды<select name="rateMode">
      <option value="category"${custom ? "" : " selected"}>Базовая цена судна</option>
      <option value="vessel"${custom ? " selected" : ""}>Фиксированные цены для этого судна</option></select></label>
    <fieldset class="vessel-rates" data-rate-fields ${custom ? "" : "hidden disabled"}><legend>Цены судна</legend>
    <p>Укажите цену в рублях за час. Пятница, суббота и воскресенье используют цену «Пт–вс». При пересечении действует последняя строка. Вне диапазонов действует базовая цена.</p>
    <input type="hidden" name="calendarReferenceHour" value="12">
    <input type="hidden" name="hourlyPriceEditor" value="1">
    <fieldset data-editor><legend>Цены по сезону и времени</legend>
    <div data-editor-rows>${hourlyRows.map(hourlyPriceEditor).join("")}</div><template>${hourlyPriceEditor()}</template>
    <button type="button" data-editor-action="add">Добавить диапазон цен</button></fieldset>
    <fieldset data-editor><legend>Особые даты</legend><p>Укажите фиксированную цену за час и период.</p>
    <div data-editor-rows>${events.map(fixedEventEditor).join("")}</div><template>${fixedEventEditor()}</template>
    <button type="button" data-editor-action="add">Добавить событие</button></fieldset></fieldset>`);
}

export const vesselRatesScript = `
document.addEventListener("change", event => {
  const selector = event.target.name === "rateMode" ? "[data-rate-fields]"
    : event.target.name === "durationMode" ? "[data-duration-fields]" : null;
  if (!selector) return;
  const fields = event.target.form.querySelector(selector);
  fields.disabled = fields.hidden = event.target.value !== "vessel";
});
`;

export function parseVesselRates(form: URLSearchParams) {
  if (form.get("rateMode") === "category") return null;
  if (form.get("rateMode") !== "vessel") throw new InvalidInput("Выберите базовую цену или фиксированные цены судна.");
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
  throw new InvalidInput("Не указан календарь фиксированных цен.");
}

const ruleDays = { all: "Все дни", mon_thu: "Понедельник — четверг", fri_sat: "Пятница — суббота", weekend: "Пятница — воскресенье" } as const;
const rulePeriods = { any: "Круглый год", low: "Низкий сезон", season: "Средний и высокий сезон", summer: "Только средний сезон", peak: "Только высокий сезон" } as const;

function ruleSelect<T extends Record<string, string>>(name: string, label: string, options: T, value?: string) {
  return `<label>${label}<select name="${name}">${Object.entries(options).map(([id, text]) =>
    `<option value="${id}"${id === value ? " selected" : ""}>${text}</option>`).join("")}</select></label>`;
}

function ruleEditor(rule: Partial<Record<"days" | "period" | "fromDate" | "toDate" | "fromHour" | "toHour" | "hours", string | number>> = {}) {
  const halfHourSelect = (name: string, label: string, value: string | number, last: number) => {
    const options = Array.from({ length: last * 2 + 1 }, (_, index) => index / 2).map(hour =>
      `<option value="${hour}"${Number(value) === hour ? " selected" : ""}>${String(Math.floor(hour)).padStart(2, "0")}:${hour % 1 ? "30" : "00"}</option>`).join("");
    return `<label>${label}<select name="${name}">${options}</select></label>`;
  };
  return `<div data-editor-row><div class="fields">
    ${ruleSelect("rule.days", "Дни", ruleDays, String(rule.days ?? "all"))}
    ${ruleSelect("rule.period", "Период", rulePeriods, String(rule.period ?? "any"))}
    ${input("rule.fromDate", "С даты (необязательно)", rule.fromDate, 'type="date"')}
    ${input("rule.toDate", "По дату включительно", rule.toDate, 'type="date"')}
    ${halfHourSelect("rule.from", "Начало аренды с", rule.fromHour ?? 0, 23.5)}
    ${halfHourSelect("rule.to", "До (не включая)", rule.toHour ?? 24, 24)}
    ${input("rule.hours", "Минимум часов", rule.hours, 'type="number" min="1" max="24" step="1" required')}
    </div><button type="button" data-editor-action="remove">Удалить правило</button></div>`;
}

function minHoursFields(rules: MinHoursRule[] | undefined, draft?: URLSearchParams) {
  const rows = draft?.has("minHoursEditor") ? ruleValues(draft) : rules ?? [];
  return `<input type="hidden" name="minHoursEditor" value="1"><fieldset data-editor><legend>Правила</legend>
    <p>Правило срабатывает, если аренда начинается в указанные часы. Например, для теплоходов: пятница — воскресенье, весь день (00:00–24:00), минимум 4 часа; все дни с 17:00 до 08:00, минимум 4 часа. Для высокого сезона: с 10:00 до 15:00 — 2 часа, с 15:00 до 18:00 — 4 часа. Из подходящих правил действует самое строгое.</p>
    <div data-editor-rows>${rows.map(ruleEditor).join("")}</div><template>${ruleEditor()}</template>
    <button type="button" data-editor-action="add">Добавить правило</button></fieldset>`;
}

export function minHoursEditor(rules: MinHoursRule[] | undefined, draft?: URLSearchParams) {
  return editorGroup("min-hours", "Минимальная длительность по времени", minHoursFields(rules, draft));
}

export function vesselCalculatorEditor(saved: VesselCalculatorOverrides | null | undefined, draft?: URLSearchParams) {
  const form = draft?.has("vesselCalculatorEditor") ? draft : undefined;
  const custom = form ? form.get("durationMode") === "vessel" : !!saved?.duration;
  return editorGroup("vessel-calculator", "Калькулятор этого судна",
    `<input type="hidden" name="vesselCalculatorEditor" value="1">
    <label>Минимальная длительность<select name="durationMode">
      <option value="category"${custom ? "" : " selected"}>Как у категории</option>
      <option value="vessel"${custom ? " selected" : ""}>Свои правила для этого судна</option></select></label>
    <fieldset data-duration-fields ${custom ? "" : "hidden disabled"}><legend>Индивидуальная длительность</legend>
    <p>Заменяет правила категории. Базовый минимум действует круглый год. Сезон берётся из фиксированных цен этого судна.</p>
    ${input("vesselMinHours", "Базовый минимум часов", form ? form.get("vesselMinHours") ?? "" : saved?.duration?.minHours ?? 2,
      'type="number" min="1" max="24" step="1" required')}
    ${minHoursFields(saved?.duration?.minHoursRules, form)}</fieldset>
    ${input("vesselCleaningPrice", "Уборка после рейса, ₽ за аренду", form ? form.get("vesselCleaningPrice") ?? "" : saved?.cleaningPrice,
      'type="number" min="0" max="10000000" step="1"')}
    <p>Пустое поле — настройки услуги категории. Если указана цена, услуга доступна в калькуляторе этого судна по индивидуальной цене.</p>`);
}

export function parseVesselCalculator(form: URLSearchParams) {
  const mode = form.get("durationMode");
  if (mode !== "vessel" && mode !== "category") throw new InvalidInput("Выберите минимальную длительность аренды.");
  const cleaningPrice = numeric(form.get("vesselCleaningPrice"));
  const duration = mode === "vessel" ? {
    minHours: numeric(form.get("vesselMinHours")),
    minHoursRules: parseMinHoursRules(form),
  } : undefined;
  return duration || cleaningPrice !== undefined ? { duration, cleaningPrice } : null;
}

function ruleValues(form: URLSearchParams) {
  const days = form.getAll("rule.days"), periods = form.getAll("rule.period");
  const from = form.getAll("rule.from"), to = form.getAll("rule.to"), hours = form.getAll("rule.hours");
  const starts = form.getAll("rule.fromDate"), ends = form.getAll("rule.toDate");
  return days.map((day, index) => ({ fromDate: starts[index], toDate: ends[index], days: day, period: periods[index], fromHour: from[index], toHour: to[index], hours: hours[index] }));
}

export function parseMinHoursRules(form: URLSearchParams) {
  if (!form.has("minHoursEditor")) return undefined;
  return ruleValues(form).map(rule => ({
    fromDate: rule.fromDate || undefined, toDate: rule.toDate || undefined,
    days: rule.days, period: rule.period, fromHour: numeric(rule.fromHour), toHour: numeric(rule.toHour), hours: numeric(rule.hours),
  }));
}
