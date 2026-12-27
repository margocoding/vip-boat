import type { Language } from "@/data/locale";
import { categoryRates, hourlyRate, isWeekend, seasonOf, withinHours, type VesselRates } from "./vessel-rates.ts";

export type CateringOption = "none" | "buffet" | "banquet";
export type ServiceUnit = "booking" | "hour" | "guest";
export type ExtraService = {
  id: string;
  label: string;
  en?: string;
  zh?: string;
  price: number;
  unit: ServiceUnit;
  enabled: boolean;
};

export type MinHoursRule = {
  days: "all" | "weekend" | "fri_sat" | "mon_thu";
  period: "any" | "low" | "season" | "peak";
  fromDate?: string;
  toDate?: string;
  fromHour: number;
  toHour: number;
  hours: number;
};

export const riverboatMinHours: MinHoursRule[] = [
  { days: "weekend", period: "any", fromHour: 0, toHour: 24, hours: 4 },
  { days: "all", period: "any", fromHour: 18, toHour: 8, hours: 4 },
];

export type CalculatorConfig = {
  minHoursRules?: MinHoursRule[];
  minHours: number;
  maxHours: number;
  technicalTimeHours: number;
  technicalTimePercent: number;
  buffetEnabled: boolean;
  buffetPerGuest: number;
  buffetMinimum: number;
  banquetEnabled: boolean;
  banquetPerGuest: number;
  banquetMinimum: number;
  extras: ExtraService[];
};

type RentalCalculator = CalculatorConfig & { rentalRates?: VesselRates };
export type PublishedCalculator = RentalCalculator & { revision: number };

export const defaultCalculator: CalculatorConfig = {
  minHours: 1,
  maxHours: 12,
  technicalTimeHours: 1.5,
  technicalTimePercent: 50,
  buffetEnabled: true,
  buffetPerGuest: 2200,
  buffetMinimum: 20000,
  banquetEnabled: true,
  banquetPerGuest: 3200,
  banquetMinimum: 35000,
  extras: [
    {
      id: "serving",
      label: "Сервировка",
      en: "Table setup",
      zh: "餐桌布置",
      price: 5000,
      unit: "booking",
      enabled: true,
    },
    {
      id: "decor",
      label: "Оформление палубы",
      en: "Deck décor",
      zh: "甲板装饰",
      price: 10000,
      unit: "booking",
      enabled: true,
    },
    {
      id: "photographer",
      label: "Фотограф",
      en: "Photographer",
      zh: "摄影师",
      price: 8000,
      unit: "booking",
      enabled: true,
    },
  ],
};

export type RentalPricing = {
  price: number;
  capacity: number;
  configuration?: { banquet?: number; buffet?: number };
};

export type RentalSelection = {
  date: string;
  hour: number;
  hours: number;
  guests: number;
  catering: CateringOption;
  extras: string[];
  technicalTime: boolean;
};

const moscowClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", hourCycle: "h23",
});

export function moscowRentalTime(now: Date): Pick<RentalSelection, "date" | "hour"> {
  const parts = moscowClock.formatToParts(now);
  const { year, month, day, hour } = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return { date: `${year}-${month}-${day}`, hour: Number(hour) };
}

export function nextRentalStart(now: Date): Pick<RentalSelection, "date" | "hour"> {
  const nextHour = new Date(now.getTime());
  nextHour.setUTCMinutes(60, 0, 0);
  return moscowRentalTime(nextHour);
}

export function serviceLabel(
  service: Pick<ExtraService, "label" | "en" | "zh">,
  language: Language,
) {
  return language === "ru" ? service.label : service[language] || service.label;
}

export function cateringOptions(config: CalculatorConfig) {
  const options: { id: CateringOption; perGuest: number; minimum: number }[] = [
    { id: "none", perGuest: 0, minimum: 0 },
  ];
  if (config.buffetEnabled)
    options.push({ id: "buffet", perGuest: config.buffetPerGuest, minimum: config.buffetMinimum });
  if (config.banquetEnabled)
    options.push({ id: "banquet", perGuest: config.banquetPerGuest, minimum: config.banquetMinimum });
  return options;
}

export function cateringCapacity(vessel: RentalPricing, format: CateringOption) {
  if (format === "none") return vessel.capacity;
  return Math.min(vessel.capacity, vessel.configuration?.[format] ?? vessel.capacity);
}

export function calculatorRates(config: RentalCalculator) {
  return config.rentalRates ?? categoryRates();
}

export function minimumHours(config: RentalCalculator, date: string, hour: number) {
  let minimum = config.minHours;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return minimum;
  const rates = calculatorRates(config);
  const season = seasonOf(date, rates);
  for (const rule of config.minHoursRules ?? []) {
    if (rule.fromDate && date < rule.fromDate) continue;
    if (rule.toDate && date > rule.toDate) continue;
    if (rule.days === "weekend" && !isWeekend(date)) continue;
    const weekday = new Date(date + "T00:00:00.000Z").getUTCDay();
    if (rule.days === "fri_sat" && ![5, 6].includes(weekday)) continue;
    if (rule.days === "mon_thu" && ![1, 2, 3, 4].includes(weekday)) continue;
    if (rule.period === "peak" && season !== "peak") continue;
    if (rule.period === "season" && season !== "peak" && season !== "summer") continue;
    if (rule.period === "low" && season !== "spring" && season !== "autumn") continue;
    if (!withinHours(hour, rule.fromHour, rule.toHour)) continue;
    minimum = Math.max(minimum, rule.hours);
  }
  return Math.min(minimum, config.maxHours);
}

export function technicalTimeCharge(hire: number, hours: number, config: CalculatorConfig) {
  return hours > 0
    ? Math.round((hire / hours) * config.technicalTimeHours * config.technicalTimePercent / 100)
    : 0;
}

export function estimateRental(
  vessel: RentalPricing,
  selection: RentalSelection,
  config: RentalCalculator = defaultCalculator,
) {
  const { date, hour, hours, guests } = selection;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isInteger(hour * 2) ||
    hour < 0 ||
    hour > 23.5 ||
    !Number.isInteger(hours) ||
    hours < minimumHours(config, date, hour) ||
    hours > config.maxHours ||
    !Number.isInteger(guests) ||
    guests < 1 ||
    guests > cateringCapacity(vessel, selection.catering)
  )
    return null;

  const firstHour = new Date(date + "T00:00:00.000Z");
  if (!Number.isFinite(firstHour.getTime()) || firstHour.toISOString().slice(0, 10) !== date) return null;
  const catering = cateringOptions(config).find((option) => option.id === selection.catering);
  if (!catering) return null;

  const selected = new Set(selection.extras);
  const services = config.extras.filter((service) => service.enabled && selected.has(service.id));
  if (services.length !== selected.size) return null;
  const extras = services.map(({ id, label, en, zh, unit, price: unitPrice }) => {
    const quantity = unit === "hour" ? hours : unit === "guest" ? guests : 1;
    return { id, label, en, zh, unit, unitPrice, quantity, price: unitPrice * quantity };
  });
  firstHour.setUTCMinutes(hour * 60);
  const rates = calculatorRates(config);
  let hire = 0;
  for (let offset = 0; offset < hours * 2; offset++) {
    hire += hourlyRate(vessel.price, new Date(firstHour.getTime() + offset * 1800000), rates) / 2;
  }
  const technicalTime = selection.technicalTime ? technicalTimeCharge(hire, hours, config) : 0;
  const food = Math.max(catering.minimum, catering.perGuest * guests);
  return { hire, technicalTime, food, extras, total: hire + technicalTime + food + extras.reduce((sum, item) => sum + item.price, 0) };
}
