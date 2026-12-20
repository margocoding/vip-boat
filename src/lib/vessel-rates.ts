export const seasonNames = {
  spring: "Весна · низкий сезон",
  summer: "Лето · средний сезон",
  peak: "Лето · высокий сезон",
  autumn: "Осень · низкий сезон",
} as const;

export type Season = keyof typeof seasonNames;
export type SeasonRate = { from: string; to: string; factor: number };
export type SpecialRate = { label: string; from: string; to: string; price?: number; factor?: number };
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
  seasons?: Record<Season, SeasonRate | null>;
  weekend?: number;
  timeBand?: { startHour: number; endHour: number; factor: number };
  specialDates: SpecialRate[];
  hourlyPrices?: HourlyPrice[];
  calendarReferenceHour?: number;
};

export function categoryRates(config: { season: number; peak: number; weekend: number; evening: number; rates?: VesselRates | null }): VesselRates {
  if (config.rates) return config.rates;
  return {
    seasons: {
      spring: null,
      summer: { from: "05-22", to: "09-13", factor: config.season },
      peak: { from: "06-10", to: "07-05", factor: config.peak },
      autumn: null,
    },
    weekend: config.weekend,
    timeBand: { startHour: 18, endHour: 8, factor: config.evening },
    specialDates: [],
  };
}

export function inSeason(day: string, range: Pick<SeasonRate, "from" | "to">) {
  return range.from <= range.to ? day >= range.from && day <= range.to : day >= range.from || day <= range.to;
}

const priority: Season[] = ["peak", "spring", "summer", "autumn"];

export function specialDate(date: string, rates: VesselRates) {
  return rates.specialDates.find(row => row.from <= date && date <= row.to);
}

export function directHourlyPrice(date: string, hour: number, rates: VesselRates) {
  let matched: HourlyPrice | undefined;
  for (const row of rates.hourlyPrices ?? []) {
    const dateMatches = row.from.length === 10 && row.to.length === 10
      ? row.from <= date && date <= row.to
      : inSeason(date.slice(5), row);
    if (dateMatches && withinHours(hour, row.startHour, row.endHour)) matched = row;
  }
  return matched ? (isWeekend(date) ? matched.weekendPrice : matched.weekdayPrice) : undefined;
}

export function seasonOf(date: string, rates: VesselRates) {
  const day = date.slice(5);
  if (rates.hourlyPrices?.length) {
    let matched: Season | undefined;
    for (const row of rates.hourlyPrices)
      if (row.season && row.from.length === 5 && inSeason(day, row)) matched = row.season;
    if (matched) return matched;
  }
  return priority.find(key => {
    const range = rates.seasons?.[key];
    return range && inSeason(day, range);
  });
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
  const special = specialDate(date, rates);
  if (special?.price) return special.price;

  if (rates.hourlyPrices?.length) {
    const direct = directHourlyPrice(date, hour.getUTCHours(), rates);
    if (direct !== undefined) return direct;
    return base;
  }

  const season = seasonOf(date, rates);
  const seasonFactor = special?.factor ?? (season ? rates.seasons?.[season]?.factor ?? 1 : 1);
  const weekend = [0, 5, 6].includes(hour.getUTCDay()) ? rates.weekend ?? 1 : 1;
  const { startHour = 18, endHour = 8, factor = 1 } = rates.timeBand ?? {};
  const withinBand = withinHours(hour.getUTCHours(), startHour, endHour) && startHour !== endHour;
  return Math.round(base * seasonFactor * weekend * (withinBand ? factor : 1));
}

export function elevatedHour(date: string, hour: number, rates: VesselRates, base?: number) {
  const special = specialDate(date, rates);
  if (special) {
    if (base === undefined) return true;
    const exact = new Date(date + "T00:00:00.000Z");
    exact.setUTCHours(hour);
    return hourlyRate(base, exact, rates) > base;
  }
  if (rates.hourlyPrices?.length) {
    const direct = directHourlyPrice(date, hour, rates);
    return direct !== undefined && (base === undefined || direct > base);
  }
  const season = seasonOf(date, rates);
  if (season && (rates.seasons?.[season]?.factor ?? 1) > 1) return true;
  const { startHour = 18, endHour = 8, factor = 1 } = rates.timeBand ?? {};
  if (factor > 1 && startHour !== endHour && withinHours(hour, startHour, endHour)) return true;
  return (rates.weekend ?? 1) > 1 && isWeekend(date);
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
  selected.setUTCHours(hour);
  return hourlyRate(base, selected, rates) > hourlyRate(base, reference, rates);
}
