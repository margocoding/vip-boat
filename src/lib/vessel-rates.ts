export const seasonNames = {
  spring: "Весна · низкий сезон", summer: "Лето · средний сезон",
  peak: "Лето · высокий сезон", autumn: "Осень · низкий сезон",
} as const;
export type Season = keyof typeof seasonNames;
export type SeasonRate = { from: string; to: string };
export type SpecialRate = { label: string; from: string; to: string; price?: number };
export type HourlyPrice = {
  label: string;
  season?: Season;
  from: string;
  to: string;
  startHour: number;
  endHour: number;
  weekdayPrice: number;
  weekendPrice: number;
};

export type VesselRates = {
  specialDates: SpecialRate[];
  hourlyPrices?: HourlyPrice[];
  calendarReferenceHour?: number;
};

export function categoryRates(): VesselRates {
  return { hourlyPrices: [], specialDates: [] };
}

export function inSeason(day: string, range: Pick<SeasonRate, "from" | "to">) {
  return range.from <= range.to ? day >= range.from && day <= range.to : day >= range.from || day <= range.to;
}


export function specialDate(date: string, rates: VesselRates) {
  return rates.specialDates.find(row => row.from <= date && date <= row.to);
}

function matchesDate(date: string, row: Pick<HourlyPrice, "from" | "to">) {
  return row.from.length === 10 && row.to.length === 10
    ? row.from <= date && date <= row.to
    : row.from.length === 5 && row.to.length === 5 && inSeason(date.slice(5), row);
}

export function directHourlyPrice(date: string, hour: number, rates: VesselRates) {
  let matched: HourlyPrice | undefined;
  for (const row of rates.hourlyPrices ?? []) {
    if (matchesDate(date, row) && withinHours(hour, row.startHour, row.endHour)) matched = row;
  }
  return matched ? (isWeekend(date) ? matched.weekendPrice : matched.weekdayPrice) : undefined;
}

export function seasonOf(date: string, rates: VesselRates) {
  let matched: Season | undefined;
  for (const row of rates.hourlyPrices ?? [])
    if (row.season && matchesDate(date, row)) matched = row.season;
  return matched;
}

export function isWeekend(date: string) {
  return [0, 5, 6].includes(new Date(date + "T00:00:00.000Z").getUTCDay());
}

export function withinHours(hour: number, startHour: number, endHour: number) {
  if (startHour === endHour || (startHour === 0 && endHour === 24)) return true;
  return startHour < endHour ? hour >= startHour && hour < endHour : hour >= startHour || hour < endHour;
}


export function hourlyRate(base: number, hour: Date, rates: VesselRates) {
  const date = hour.toISOString().slice(0, 10);
  return specialDate(date, rates)?.price ?? directHourlyPrice(date, hour.getUTCHours(), rates) ?? base;
}

export function elevatedHour(date: string, hour: number, rates: VesselRates, base?: number) {
  const selected = new Date(date + "T00:00:00.000Z");
  selected.setUTCMinutes(hour * 60);
  return hourlyRate(base ?? 0, selected, rates) > (base ?? 0);
}
export function elevatedDate(date: string, rates: VesselRates, base: number) {
  return elevatedHour(date, rates.calendarReferenceHour ?? 12, rates, base);
}

export function elevatedTime(date: string, hour: number, rates: VesselRates, base: number) {
  const referenceHour = rates.calendarReferenceHour ?? 12;
  if (hour === referenceHour) return false;
  const reference = new Date(date + "T00:00:00.000Z");
  reference.setUTCHours(referenceHour);
  const selected = new Date(date + "T00:00:00.000Z");
  selected.setUTCMinutes(hour * 60);
  return hourlyRate(base, selected, rates) > hourlyRate(base, reference, rates);
}
