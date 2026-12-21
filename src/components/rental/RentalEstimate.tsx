"use client";

import { useId, useRef, useState } from "react";
import type { Language } from "@/data/locale";
import { calculatorRates, cateringCapacity, cateringOptions, estimateRental, minimumHours, moscowRentalTime, nextRentalStart, serviceLabel, technicalTimeCharge, type PublishedCalculator, type RentalPricing, type RentalSelection } from "@/lib/estimate";
import { elevatedDate, elevatedHour, elevatedTime, hourlyRate, isWeekend, seasonOf, specialDate } from "@/lib/vessel-rates";
import { rub } from "@/lib/img";
import { t } from "@/i18n/messages";
import type { EnquireQuote } from "../EnquireForm";

export function RentalEstimate({ vessel, config, language, onEnquire }: {
  vessel: RentalPricing & { name: string; slug: string }; config: PublishedCalculator; language: Language; onEnquire: (quote: EnquireQuote) => void;
}) {
  const copy = t(language).ui.rentalEstimate;
  const guestField = useRef<HTMLSelectElement>(null);
  const summary = useRef<HTMLElement>(null);
  const dateErrorId = useId();
  const [today, setToday] = useState(() => moscowRentalTime(new Date()).date);
  const [selection, setSelection] = useState<RentalSelection>(() => ({
    ...nextRentalStart(new Date()),
    hours: Math.max(config.minHours, Math.min(2, config.maxHours)),
    guests: Math.min(8, vessel.capacity),
    catering: "none",
    extras: [],
    technicalTime: false,
  }));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => selection.date.slice(0, 7));
  const meals = cateringOptions(config);
  const services = config.extras.filter(service => service.enabled);
  const pastDate = !!selection.date && selection.date < today;
  const rates = calculatorRates(config);
  const minimum = minimumHours(config, selection.date, selection.hour);
  const chosen = { ...selection, hours: Math.max(selection.hours, minimum) };
  const estimate = pastDate ? null : estimateRental(vessel, chosen, config);
  const technicalTimePrice = estimate ? technicalTimeCharge(estimate.hire, chosen.hours, config) : 0;
  const clock = (hour: number) => String(hour % 24).padStart(2, "0") + ":00";
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(selection.date);
  const special = validDate ? specialDate(selection.date, rates) : undefined;
  const season = validDate ? seasonOf(selection.date, rates) ?? seasonOf(selection.date, calculatorRates(config)) : undefined;
  const seasonRates = season ? rates.seasons?.[season] ?? calculatorRates(config).seasons?.[season] : undefined;
  const band = rates.timeBand;
  const selectedHourElevated = validDate && elevatedHour(selection.date, selection.hour, rates, vessel.price);
  const selectedTimeElevated = validDate && elevatedTime(selection.date, selection.hour, rates, vessel.price);
  const locale = language === "ru" ? "ru-RU" : language === "zh" ? "zh-CN" : "en-GB";
  const selectedDateLabel = validDate
    ? new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" })
      .format(new Date(selection.date + "T00:00:00.000Z"))
    : copy.chooseDate;
  const [calendarYear, calendarMonthNumber] = calendarMonth.split("-").map(Number);
  const monthStart = new Date(Date.UTC(calendarYear, calendarMonthNumber - 1, 1));
  const monthTitle = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(monthStart);
  const firstWeekday = (monthStart.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(calendarYear, calendarMonthNumber, 0)).getUTCDate();
  const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, index + 1))),
  );
  const tariff = [
    special ? { text: copy.special(special.label, Boolean(special.price)), high: selectedHourElevated } : null,
    !special && season === "peak" ? { text: copy.peak, high: rates.hourlyPrices?.length ? selectedHourElevated : (seasonRates?.factor ?? 1) > 1 } : null,
    !special && season === "summer" ? { text: copy.season, high: rates.hourlyPrices?.length ? selectedHourElevated : (seasonRates?.factor ?? 1) > 1 } : null,
    !rates.hourlyPrices?.length && validDate && (rates.weekend ?? 1) > 1 && isWeekend(selection.date) ? { text: copy.weekend, high: true } : null,
    !rates.hourlyPrices?.length && band && band.factor > 1 && band.startHour !== band.endHour ? { text: copy.band(clock(band.startHour), clock(band.endHour)), high: elevatedTime(selection.date, selection.hour, rates, vessel.price) } : null,
    minimum > config.minHours ? { text: copy.minimumHours(minimum), high: false } : null,
  ].filter(item => item !== null);
  const update = <K extends keyof RentalSelection>(key: K, value: RentalSelection[K]) =>
    setSelection(current => ({ ...current, [key]: value }));
  const money = estimate ? rub(estimate.total) : "—";
  const limit = cateringCapacity(vessel, selection.catering);
  const validation = selection.guests > limit ? copy.tooMany(copy.choices[selection.catering], limit) : null;

  function moveCalendarMonth(amount: number) {
    const target = new Date(Date.UTC(calendarYear, calendarMonthNumber - 1 + amount, 1));
    setCalendarMonth(`${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, "0")}`);
  }

  function selectCalendarDate(date: string) {
    const currentDate = moscowRentalTime(new Date()).date;
    setToday(currentDate);
    if (date < currentDate) return;
    update("date", date);
    setCalendarOpen(false);
  }

  function editGuests() {
    guestField.current?.scrollIntoView({ block: "center" });
    guestField.current?.focus({ preventScroll: true });
  }

  function continueToEnquiry() {
    const currentDate = moscowRentalTime(new Date()).date;
    setToday(currentDate);
    if (!estimate || selection.date < currentDate) return;
    onEnquire({
      vessel: vessel.name, slug: vessel.slug, selection: chosen, pricingRevision: config.revision,
      date: selection.date,
      start: `${String(selection.hour).padStart(2, "0")}:00`,
      duration: `${chosen.hours} ${copy.hour}`,
      guests: selection.guests,
      options: [copy.choices[selection.catering], ...estimate.extras.map(item => serviceLabel(item, language))],
      total: estimate.total,
      technicalTime: estimate.technicalTime,
      technicalTimeHours: config.technicalTimeHours,
      technicalTimePercent: config.technicalTimePercent,
    });
  }
  return (
    <section className="estimate" id="estimate" aria-labelledby="estimate-title">
      <header className="estimate__header pt-1.5 pb-6 px-0">
        <h2 id="estimate-title" className="h2">{copy.title}</h2>
        <p>{copy.notice}</p>
      </header>
      <div className="estimate__mobile-total hidden">
        <div><span>{copy.total}</span><strong>{money}</strong></div>
        <a className="link-arrow" href="#estimate-summary" onClick={event => {
          event.preventDefault();
          summary.current?.scrollIntoView({ block: "start" });
          summary.current?.focus({ preventScroll: true });
        }}>{copy.breakdown} ↓</a>
      </div>
      <div className="estimate__grid grid items-start">
        <div className="estimate__controls">
          <fieldset>
            <legend>{copy.trip}</legend>
            <div className="estimate__fields grid gap-2.5">
              <div className="estimate__date estimate__date-picker">
                <span>{copy.date}</span>
                <button type="button" className="estimate__date-control" aria-haspopup="dialog" aria-expanded={calendarOpen}
                  aria-label={`${copy.date}: ${selectedDateLabel}`} aria-invalid={pastDate || undefined}
                  aria-describedby={pastDate ? dateErrorId : undefined}
                  onClick={() => {
                    setToday(moscowRentalTime(new Date()).date);
                    setCalendarMonth(selection.date.slice(0, 7));
                    setCalendarOpen(open => !open);
                  }}>{selectedDateLabel}</button>
                {calendarOpen && <div className="estimate__calendar" role="dialog" aria-label={copy.calendarTitle}>
                  <div className="estimate__calendar-header">
                    <button type="button" aria-label={copy.previousMonth} onClick={() => moveCalendarMonth(-1)}>‹</button>
                    <strong>{monthTitle}</strong>
                    <button type="button" aria-label={copy.nextMonth} onClick={() => moveCalendarMonth(1)}>›</button>
                  </div>
                  <div className="estimate__calendar-weekdays" aria-hidden="true">
                    {weekdayLabels.map((weekday, index) => <span key={index}>{weekday}</span>)}
                  </div>
                  <div className="estimate__calendar-days">
                    {Array.from({ length: firstWeekday + daysInMonth }, (_, index) => {
                      const day = index - firstWeekday + 1;
                      if (day < 1) return <span key={`empty-${index}`} aria-hidden="true" />;
                      const date = `${calendarMonth}-${String(day).padStart(2, "0")}`;
                      const high = elevatedDate(date, rates, vessel.price);
                      return <button key={date} type="button" disabled={date < today} aria-pressed={date === selection.date}
                        data-high={high || undefined} onClick={() => selectCalendarDate(date)}>{day}</button>;
                    })}
                  </div>
                </div>}
              </div>
              <label>{copy.start}<select aria-label={copy.start} value={selection.hour} onChange={e => update("hour", Number(e.target.value))}
                data-high={selectedTimeElevated || undefined}>
                {Array.from({ length: 24 }, (_, hour) => {
                  const date = validDate ? selection.date : today;
                  const rateDate = new Date(date + "T00:00:00.000Z");
                  rateDate.setUTCHours(hour);
                  const high = elevatedTime(date, hour, rates, vessel.price);
                  return <option key={hour} value={hour} data-high={high || undefined}>{clock(hour)} · {rub(hourlyRate(vessel.price, rateDate, rates))}</option>;
                })}
              </select></label>
              <label>{copy.hours}<select aria-label={copy.hours} value={chosen.hours} onChange={e => update("hours", Number(e.target.value))}>
                {Array.from({ length: config.maxHours - minimum + 1 }, (_, i) => <option key={i} value={i + minimum}>{i + minimum}</option>)}
              </select></label>
              <label>{copy.guests}<select ref={guestField} aria-label={copy.guests} value={selection.guests} onChange={e => update("guests", Number(e.target.value))}>
                {Array.from({ length: vessel.capacity }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
              </select></label>
            </div>
          </fieldset>
          {tariff.length > 0 && <ul className="estimate__tariff" aria-live="polite">
            {tariff.map(item => <li key={item.text} data-high={item.high || undefined}>{item.text}</li>)}
          </ul>}
          {pastDate && <p className="estimate__validation mt-2.5 text-[#8e3027] text-sm" id={dateErrorId} role="status">{t(language).enquiries.pastDate}</p>}
          {meals.length > 1 && <fieldset>
            <legend>{copy.food}</legend>
            <div className="estimate__choices grid grid-cols-3 gap-2">
              {meals.map(item => {
                const seats = cateringCapacity(vessel, item.id);
                return (
                  <label key={item.id}>
                    <input type="radio" name="catering" value={item.id} checked={selection.catering === item.id} onChange={() => update("catering", item.id)} />
                    <span>
                      {copy.choices[item.id]}
                      {(item.perGuest > 0 || item.minimum > 0) && <>
                        <small>{rub(item.perGuest)} / {copy.perGuest}</small>
                        <small>{copy.minimum} {rub(item.minimum)}</small>
                      </>}
                      {seats < vessel.capacity && <small>{seats} {copy.servings}</small>}
                    </span>
                  </label>
                );
              })}
            </div>
            {validation && (
              <div className="estimate__validation mt-2.5 text-[#8e3027] text-sm">
                <p role="status">{validation}</p>
                <button className="plain-link" type="button" onClick={editGuests}>{copy.editGuests}</button>
              </div>
            )}
          </fieldset>}
          {(services.length > 0 || (config.technicalTimeHours > 0 && config.technicalTimePercent > 0)) && <fieldset>
            <legend>{copy.extras}</legend>
            {config.technicalTimeHours > 0 && config.technicalTimePercent > 0 && <label className="estimate__extra grid gap-2.5 min-h-11 border-b border-b-rule text-sm cursor-pointer">
              <input type="checkbox" checked={selection.technicalTime} onChange={e => update("technicalTime", e.target.checked)} />
              <span>{copy.technicalTime(config.technicalTimeHours, config.technicalTimePercent)}</span>
              <span>{estimate ? rub(technicalTimePrice) : "—"}</span>
            </label>}
            {services.map(item => (
              <label className="estimate__extra grid gap-2.5 min-h-11 border-b border-b-rule text-sm cursor-pointer" key={item.id}>
                <input type="checkbox" value={item.id} checked={selection.extras.includes(item.id)} onChange={e =>
                  update("extras", e.target.checked ? [...selection.extras, item.id] : selection.extras.filter(id => id !== item.id))
                } />
                <span>{serviceLabel(item, language)}</span><span>{rub(item.price)} <small>{copy.units[item.unit]}</small></span>
              </label>
            ))}
          </fieldset>}
        </div>
        <aside ref={summary} className="estimate__summary sticky" id="estimate-summary" tabIndex={-1} aria-label={copy.result}>
          <h3>{copy.result}</h3>
          <p className="mt-2 text-muted">{vessel.name}</p>
          {estimate ? (
            <dl className="estimate__lines text-sm mt-3.5 mb-4.5 mx-0">
              <div><dt>{copy.hire} · {chosen.hours} {copy.hour}</dt><dd>{rub(estimate.hire)}</dd></div>
              {!!estimate.technicalTime && <div><dt>{copy.technicalTime(config.technicalTimeHours, config.technicalTimePercent)}</dt><dd>{rub(estimate.technicalTime)}</dd></div>}
              {!!estimate.food && <div><dt>{copy.food} · {selection.guests}</dt><dd>{rub(estimate.food)}</dd></div>}
              {estimate.extras.map(item => (
                <div key={item.id}><dt>{serviceLabel(item, language)}{item.quantity > 1 && <small> · {item.quantity} × {rub(item.unitPrice)}</small>}</dt><dd>{rub(item.price)}</dd></div>
              ))}
            </dl>
          ) : <p>{validation ?? copy.chooseDate}</p>}
          <div className="estimate__total grid gap-1 my-4 mx-0" aria-live="polite">
            <span>{copy.price}</span>
            <strong>{money}</strong>
          </div>
          <button className="btn btn--solid" type="button" disabled={!estimate} onClick={continueToEnquiry}>{copy.ready}</button>
        </aside>
      </div>
    </section>
  );
}
