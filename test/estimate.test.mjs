import assert from "node:assert/strict";
import { test } from "node:test";
import { applyVesselCalculatorOverrides, defaultCalculator, estimateRental, minimumHours, moscowRentalTime, nextRentalStart } from "../src/lib/estimate.ts";
import { elevatedHour, elevatedDate, elevatedTime, categoryRates } from "../src/lib/vessel-rates.ts";

const vessel = { price: 23_000, capacity: 50, configuration: { banquet: 35, buffet: 50 } };
const selection = { date: "2027-06-17", hour: 16, hours: 2, guests: 8, catering: "none", extras: [] };

test("minimum duration distinguishes Friday and Saturday from Sunday", () => {
  const config = { ...defaultCalculator, minHours: 2, minHoursRules: [{ days: "fri_sat", period: "any", fromHour: 0, toHour: 24, hours: 3 }] };
  assert.equal(minimumHours(config, "2027-06-18", 12), 3);
  assert.equal(minimumHours(config, "2027-06-19", 12), 3);
  assert.equal(minimumHours(config, "2027-06-20", 12), 2);
});

test("half-hour starts respect minimum duration and split hourly prices", () => {
  const config = { ...defaultCalculator, minHours: 2, minHoursRules: [{ days: "all", period: "any", fromHour: 23.5, toHour: 10, hours: 3 }], rentalRates: { specialDates: [], hourlyPrices: [
    { label: "daily", from: "01-01", to: "12-31", startHour: 0, endHour: 24, weekdayPrice: 30000, weekendPrice: 40000 },
  ] } };
  assert.equal(minimumHours(config, "2027-06-17", 23), 2);
  assert.equal(minimumHours(config, "2027-06-17", 23.5), 3);
  assert.equal(estimateRental(vessel, { ...selection, hour: 23.5, hours: 3 }, config).hire, 115000);
});

test("charters start at the next St Petersburg hour across days and years", () => {
  assert.equal(moscowRentalTime(new Date("2026-12-31T20:59:59Z")).date, "2026-12-31");
  assert.equal(moscowRentalTime(new Date("2026-12-31T21:00:00Z")).date, "2027-01-01");
  assert.deepEqual(nextRentalStart(new Date("2026-12-04T10:27:12Z")), { date: "2026-12-04", hour: 14 });
  assert.deepEqual(nextRentalStart(new Date("2026-12-31T20:45:00Z")), { date: "2027-01-01", hour: 0 });
  assert.deepEqual(nextRentalStart(new Date("2026-12-31T21:00:00Z")), { date: "2027-01-01", hour: 1 });
});

test("banquet uses the seated capacity, while buffet uses its own limit", () => {
  assert.equal(estimateRental(vessel, { ...selection, catering: "banquet", guests: 36 }), null);
  assert.equal(estimateRental(vessel, { ...selection, catering: "banquet", guests: 35 }).food, 112_000);
  assert.equal(estimateRental(vessel, { ...selection, catering: "buffet", guests: 50 }).food, 110_000);
});

test("each hour uses its fixed price across midnight", () => {
  const rates = { specialDates: [], hourlyPrices: [
    {label:"Чт",from:"01-01",to:"12-31",startHour:0,endHour:24,weekdayPrice:30000,weekendPrice:40000}
  ] };
  const config = {...defaultCalculator, rentalRates:rates};
  assert.equal(estimateRental(vessel,{...selection,hour:23},config).hire,70000);
  assert.equal(estimateRental(vessel,{...selection,hour:12},config).hire,60000);
});

test("fixed dates, seasonal ranges and overlapping hours use the last matching price", () => {
  const rates = {specialDates:[{label:"Праздник",from:"2027-05-09",to:"2027-05-10",price:18000}], hourlyPrices:[
    {label:"Лето",season:"summer",from:"05-01",to:"09-30",startHour:0,endHour:24,weekdayPrice:12000,weekendPrice:13000},
    {label:"Пик",season:"peak",from:"06-18",to:"06-24",startHour:0,endHour:24,weekdayPrice:16000,weekendPrice:17000},
    {label:"Ночь",from:"05-01",to:"09-30",startHour:21,endHour:7,weekdayPrice:15000,weekendPrice:19000}
  ]};
  const config = {...defaultCalculator,rentalRates:rates};
  const hire = (date,hour=12,hours=1) => estimateRental({price:10000,capacity:10},{...selection,date,hour,hours},config).hire;
  assert.equal(hire("2027-06-18"),17000);
  assert.equal(hire("2028-06-24"),17000);
  assert.equal(hire("2027-05-09",23),18000);
  assert.equal(hire("2027-05-11",6,2),15000+12000);
  assert.equal(hire("2027-12-01"),10000);
});

test("minimum catering charge and optional service appear once in the total", () => {
  const quote = estimateRental(vessel, { ...selection, catering: "buffet", extras: ["serving", "serving"] });
  assert.equal(quote.food, 20_000);
  assert.equal(quote.extras.length, 1);
  assert.equal(quote.total, 46_000 + 20_000 + 5_000);
});

test("invalid calendar dates, durations and guest counts cannot produce an estimate", () => {
  for (const change of [{ date: "" }, { date: "2027-02-29" }, { hour: 24 }, { hours: 0 }, { hours: 13 }, { guests: 51 }]) {
    assert.equal(estimateRental(vessel, { ...selection, ...change }), null);
  }
});

test("each category charges its services by booking, rental hour or guest", () => {
  const profile = { ...defaultCalculator, minHours: 3, maxHours: 6, buffetEnabled: false,
    extras: [
      {id:"guide", label:"Гид", price:1200, enabled:true, unit:"hour"},
      {id:"blanket", label:"Плед", price:300, enabled:true, unit:"guest"},
      {id:"flowers", label:"Цветы", price:400, enabled:true, unit:"booking"},
      {id:"music", label:"Музыка", price:900, enabled:false, unit:"booking"},
    ],
  };
  const trip = {...selection,date:"2027-01-11",hour:12,hours:3,guests:4,extras:["guide","blanket","flowers"]};
  const result = estimateRental({price:7000,capacity:6},trip,profile);
  assert.deepEqual(result.extras.map(({id,quantity,price}) => [id,quantity,price]), [["guide",3,3600],["blanket",4,1200],["flowers",1,400]]);
  assert.equal(result.total,26200);
  for (const invalid of [{hours:2},{hours:7},{catering:"buffet"},{extras:["music"]},{extras:["decor"]}]) {
    assert.equal(estimateRental(vessel,{...trip,...invalid},profile),null);
  }
  assert.equal(estimateRental(vessel,trip),null);
});

test("minimum duration depends on the start time, weekdays and season", () => {
  const config = {
    ...defaultCalculator, minHours: 1,
    rentalRates: {specialDates:[], hourlyPrices:[{label:"Пик",season:"peak",from:"06-10",to:"07-05",startHour:0,endHour:24,weekdayPrice:10000,weekendPrice:10000}]},
    minHoursRules: [
      { days: "weekend", period: "any", fromHour: 0, toHour: 24, hours: 4 },
      { days: "all", period: "any", fromHour: 17, toHour: 8, hours: 4 },
      { days: "all", period: "peak", fromHour: 10, toHour: 15, hours: 2 },
      { days: "all", period: "peak", fromHour: 15, toHour: 18, hours: 3 },
    ],
  };
  assert.equal(minimumHours(config, "2027-03-03", 12), 1);
  assert.equal(minimumHours(config, "2027-03-05", 12), 4);
  assert.equal(minimumHours(config, "2027-03-03", 19), 4);
  assert.equal(minimumHours(config, "2027-03-03", 6), 4);
  assert.equal(minimumHours(config, "2027-06-16", 11), 2);
  assert.equal(minimumHours(config, "2027-06-16", 16), 3);
  assert.equal(minimumHours(config, "2027-06-16", 17), 4);
  assert.equal(estimateRental(vessel, { ...selection, date: "2027-03-05", hour: 12, hours: 3 }, config), null);
  assert.ok(estimateRental(vessel, { ...selection, date: "2027-03-05", hour: 12, hours: 4 }, config));
});

test("fixed tariffs distinguish elevated dates from elevated hours", () => {
  const rates = { specialDates: [], calendarReferenceHour: 12, hourlyPrices: [
    { label: "День", from: "05-01", to: "09-30", startHour: 8, endHour: 18, weekdayPrice: 12000, weekendPrice: 15000 },
    { label: "Ночь", from: "05-01", to: "09-30", startHour: 18, endHour: 8, weekdayPrice: 15000, weekendPrice: 18000 },
  ] };
  assert.equal(elevatedDate("2027-05-12", rates, 12000), false);
  assert.equal(elevatedDate("2027-05-14", rates, 12000), true);
  assert.equal(elevatedTime("2027-05-14", 10, rates, 12000), false);
  assert.equal(elevatedTime("2027-05-14", 19, rates, 12000), true);
  assert.equal(elevatedTime("2027-05-14", 8, rates, 12000), false);
  assert.equal(elevatedTime("2027-05-14", 0, rates, 12000), true);
  assert.equal(elevatedDate("2027-01-14", rates, 12000), false);
});

test("riverboats need at least 4 hours on Friday to Sunday and in the evening by default", async () => {
  const { minimumHours, riverboatMinHours, defaultCalculator } = await import("../src/lib/estimate.ts");
  const config = { ...defaultCalculator, minHoursRules: riverboatMinHours };
  assert.equal(minimumHours(config, "2027-06-02", 12), defaultCalculator.minHours);
  assert.equal(minimumHours(config, "2027-06-02", 17), defaultCalculator.minHours);
  assert.equal(minimumHours(config, "2027-06-02", 18), 4);
  assert.equal(minimumHours(config, "2027-06-02", 7), 4);
  assert.equal(minimumHours(config, "2027-06-04", 12), 4);
});

test("technical time is optional and charged at half the average fixed hourly price", () => {
  const config = {...defaultCalculator, rentalRates:{specialDates:[], hourlyPrices:[
    {label:"День",from:"01-01",to:"12-31",startHour:0,endHour:12,weekdayPrice:10000,weekendPrice:10000},
    {label:"Вечер",from:"01-01",to:"12-31",startHour:12,endHour:24,weekdayPrice:14000,weekendPrice:14000}
  ]}};
  const trip = {...selection,hour:11,hours:2};
  assert.equal(estimateRental(vessel,trip,config).technicalTime,0);
  assert.equal(estimateRental(vessel,{...trip,technicalTime:true},config).technicalTime,9000);
});


test("individual ship duration rules replace group rules, and cleaning fees inherit or override independently", () => {
  const category = {
    ...defaultCalculator,
    minHours: 3,
    minHoursRules: [{days:"weekend", period:"any", fromHour:0, toHour:24, hours:4}],
    extras: [...defaultCalculator.extras, { id:"extra-123", label:"Уборка после рейса", price:6000, unit:"booking", enabled:true }],
  };
  const date = "2027-06-18";
  const privateRules = [
    {days:"fri_sat", period:"peak", fromDate:"2027-06-15", toDate:"2027-06-20", fromHour:23.5, toHour:8, hours:3},
  ];
  const rates = { specialDates: [], hourlyPrices: [
    { label:"Сезон данного судна", season:"peak", from:"06-10", to:"06-25", startHour:0, endHour:24, weekdayPrice:27000, weekendPrice:29000 },
  ]};
  const single = { ...applyVesselCalculatorOverrides(category, { duration:{minHours:2,minHoursRules:privateRules}, cleaningPrice:2500 }), rentalRates:rates };
  const double = applyVesselCalculatorOverrides(category, { duration:{minHours:4,minHoursRules:[]}, cleaningPrice:9000 });
  assert.equal(minimumHours(category,date,12),4);
  assert.equal(minimumHours(single,date,12),2);
  assert.equal(minimumHours(single,date,23.5),3);
  assert.equal(minimumHours(single,"2027-06-25",23.5),2);
  assert.equal(minimumHours(double,date,12),4);
  const trip = {...selection,date,hour:12,hours:2,extras:["extra-123"]};
  assert.equal(estimateRental(vessel,trip,single).extras[0].price,2500);
  assert.equal(estimateRental(vessel,trip,double),null);
  assert.equal(estimateRental(vessel,{...trip,hours:4},double).extras[0].price,9000);
  assert.equal(estimateRental(vessel,{...trip,hours:4},category).extras[0].price,6000);
  assert.equal(single.extras.filter(s => s.label === "Уборка после рейса").length,1);
  assert.equal(applyVesselCalculatorOverrides(category,null),category);
  const zero = applyVesselCalculatorOverrides(defaultCalculator, { cleaningPrice:0 });
  assert.equal(estimateRental(vessel,{...trip,extras:["cleaning"]},zero).extras[0].price,0);
});

test("odd hourly tariffs at half-hour boundaries keep the quote in whole rubles", () => {
  const config = { ...defaultCalculator, rentalRates: {specialDates:[], hourlyPrices:[
    { label:"daily", from:"01-01", to:"12-31", startHour:0, endHour:24, weekdayPrice:30001, weekendPrice:40000 },
  ]}};
  const quote = estimateRental(vessel, {...selection, hour:23.5, hours:3}, config);
  assert.equal(quote.hire,115001);
  assert.equal(quote.total,115001);
  assert.ok(Number.isInteger(quote.total));
});

test("a ship's exact-year seasonal price dates also apply to its duration rules", () => {
  const config = {
    ...defaultCalculator,
    rentalRates:{specialDates:[],hourlyPrices:[
      {label:"Средний сезон",season:"summer",from:"2027-06-01",to:"2027-06-20",startHour:0,endHour:24,weekdayPrice:25000,weekendPrice:25000},
      {label:"Высокий сезон",season:"peak",from:"2027-06-21",to:"2027-07-15",startHour:0,endHour:24,weekdayPrice:30000,weekendPrice:30000},
    ]},
    minHoursRules:[{days:"all",period:"summer",fromHour:0,toHour:24,hours:3},{days:"all",period:"peak",fromHour:0,toHour:24,hours:5}],
  };
  assert.equal(minimumHours(config,"2027-06-01",12),3);
  assert.equal(minimumHours(config,"2027-06-21",12),5);
  assert.equal(minimumHours(config,"2028-06-01",12),1);
  assert.equal(estimateRental(vessel,{...selection,date:"2027-06-21",hours:5},config).hire,150000);
});
