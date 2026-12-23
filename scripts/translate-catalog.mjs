import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { accessToken, complete as generate, FatalError } from "./gigachat-client.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { values: options } = parseArgs({
  options: {
    only: { type: "string" },
    limit: { type: "string" },
    concurrency: { type: "string", default: "1" },
    model: { type: "string" },
    out: { type: "string", default: resolve(root, "prisma/migrations/0006_catalog_translations/migration.sql") },
    cache: { type: "string", default: resolve(root, ".cache/catalog-translations.json") },
    "dry-run": { type: "boolean", default: false },
    upsert: { type: "boolean", default: false },
  },
});

if (existsSync(resolve(root, ".env"))) process.loadEnvFile(resolve(root, ".env"));

const complete = (system, text) => generate(system, text, { model: options.model || process.env.GIGACHAT_TRANSLATE_MODEL || "GigaChat-2-Max" });
const cyrillic = text => text.match(/[а-яё]/gi)?.length ?? 0;
const refusal = /языков\S* модел|не облада\S* собственн\S* мнени|не транслиру\S* мнени|ответ сгенерирован|не могу (?:помочь|ответить|перевести)|давайте поговорим|as an ai|i cannot (?:help|translate)/i;
const languages = {
  en: { label: "английский", strict: "В ответе не должно быть ни одной буквы кириллицы: русские названия улиц, набережных и судов транслитерируй латиницей." },
  zh: { label: "упрощённый китайский", strict: "В ответе не должно быть ни одной буквы кириллицы: русские имена, названия улиц, набережных и судов передай иероглифами по принятой транскрипции или латиницей." },
};
function quality(answer, language, source) {
  if (!answer?.trim() || refusal.test(answer)) return -1;
  if (language === "zh" && cyrillic(source) > 3 && !/[\u4e00-\u9fff]/.test(answer)) return -1;
  return cyrillic(answer);
}
const rules = [
  "Ты профессиональный переводчик сайта VIP Boat об аренде яхт, катеров и теплоходов в Санкт-Петербурге.",
  "Переводи полностью, ничего не добавляй, не сокращай и не пересказывай.",
  "Сохраняй Markdown-разметку (#, **, списки, нумерацию), ссылки и адреса картинок без изменений.",
  "Сохраняй числа, цены, даты, телефоны и единицы измерения. Рубли обозначай как RUB.",
  "Названия судов, моделей и верфей пиши латиницей; если название русское, транслитерируй его.",
  "Адреса, набережные и причалы передавай транслитерацией с переводом типа объекта.",
  "Ответь только переводом, без пояснений, кавычек и вступлений.",
].join("\n");

function readCards() {
  const sql = readFileSync(resolve(root, "prisma/migrations/0005_catalog_source/migration.sql"), "utf8");
  const cards = [];
  for (const match of sql.matchAll(/\('(source-catalog\/[^']+)', \$vipboat\$([\s\S]*?)\$vipboat\$::jsonb, 1\)/g)) {
    const card = JSON.parse(JSON.parse(match[2]));
    cards.push(card);
  }
  return cards.sort((a, b) => a.position - b.position);
}

const cache = existsSync(options.cache) ? JSON.parse(readFileSync(options.cache, "utf8")) : {};
function remember(key, value) {
  cache[key] = value;
  mkdirSync(dirname(options.cache), { recursive: true });
  writeFileSync(options.cache, JSON.stringify(cache, null, 1));
}
const cacheKey = (...parts) => createHash("sha256").update(parts.join("\u0000")).digest("hex");

const vesselTypes = { en: "yacht, motorboat, riverboat, sailing yacht", zh: "游艇、快艇、游船、帆船" };
const chineseTypes = [[/\s+sailing yacht$/i, " 帆船"], [/\s+motorboat$/i, " 快艇"], [/\s+riverboat$/i, " 游船"], [/\s+yacht$/i, " 游艇"]];
async function translateText(text, language, kind = "text") {
  if (!text?.trim()) return text;
  const key = cacheKey(kind, language, text);
  if (cache[key] !== undefined && quality(cache[key], language, text) === 0) return cache[key];
  const base = kind === "vessel"
    ? rules + "\nЭто название судна в каталоге. Переведи его на " + languages[language].label
      + " язык в виде «название модели + тип судна» (" + vesselTypes[language] + "), без слова «аренда» и без кавычек."
      + (language === "en" ? " Пример: «Аренда теплохода «Фицджеральд»» → Fitzgerald riverboat." : " Пример: «Аренда яхты Azimut 62» → Azimut 62 游艇。")
    : rules + "\nПереведи текст пользователя с русского на " + languages[language].label + " язык.";
  let best = cache[key], score = best === undefined ? -1 : quality(best, language, text);
  for (let attempt = 0; attempt < 3 && score !== 0; attempt++) {
    const answer = await complete(attempt ? base + "\n" + languages[language].strict : base, text);
    const value = kind === "vessel" ? answer.replace(/^[«"“]|[»"”]$/g, "") : answer;
    const result = quality(value, language, text);
    if (result >= 0 && (score < 0 || result < score)) { best = value; score = result; }
  }
  if (score < 0) throw new Error(`GigaChat не перевёл фрагмент на ${language} (отказ или пустой ответ): «${text.slice(0, 60)}…». Добавьте перевод карточки в src/data/catalog-translations-manual.json`);
  if (score > 0) problems.push(`${language}: осталась кириллица (${score} букв): «${best.slice(0, 80)}»`);
  remember(key, best);
  return best;
}

async function vesselName(card, language) {
  if (language === "zh") {
    const english = await translateText(card.name, "en", "vessel");
    const rule = chineseTypes.find(([pattern]) => pattern.test(english));
    if (rule && !cyrillic(english)) return english.replace(rule[0], rule[1]);
  }
  return translateText(card.name, language, "vessel");
}

function chunks(text, size = 2500) {
  const parts = [];
  let current = "";
  for (const paragraph of text.split(/\n{2,}/)) {
    if (current && current.length + paragraph.length + 2 > size) { parts.push(current); current = ""; }
    current = current ? current + "\n\n" + paragraph : paragraph;
  }
  if (current) parts.push(current);
  return parts;
}

async function translateLong(text, language) {
  if (!text?.trim()) return undefined;
  const parts = [];
  for (const part of chunks(text)) parts.push(await translateText(part, language));
  return parts.join("\n\n");
}

async function translateLines(items, language) {
  const good = item => { const value = cache[cacheKey("line", language, item)]; return value !== undefined && quality(value, language, item) === 0; };
  const missing = [...new Set(items.filter(item => item?.trim() && !good(item)))];
  for (let start = 0; start < missing.length; start += 30) {
    const batch = missing.slice(start, start + 30);
    const system = rules + "\nПереведи каждую строку пользователя с русского на " + languages[language].label
      + ` язык. В ответе должно быть ровно ${batch.length} строк в том же порядке, по одной строке перевода на строку исходника, без нумерации. `
      + languages[language].strict;
    const lines = (await complete(system, batch.join("\n"))).split("\n").map(line => line.trim()).filter(Boolean);
    if (lines.length === batch.length) batch.forEach((item, index) => { if (quality(lines[index], language, item) === 0) remember(cacheKey("line", language, item), lines[index]); });
    for (const item of batch) if (!good(item)) remember(cacheKey("line", language, item), await translateText(item, language));
  }
  return items.map(item => cache[cacheKey("line", language, item)] ?? item);
}

const problems = [];
const manualFile = resolve(root, "src/data/catalog-translations-manual.json");
const manual = existsSync(manualFile) ? JSON.parse(readFileSync(manualFile, "utf8")) : {};
async function translateCard(card) {
  const result = { path: "/" + card.section + "/" + card.slug };
  if (manual[result.path]) return { ...result, ...manual[result.path] };
  for (const language of Object.keys(languages)) {
    const vessel = card.section.startsWith("arenda-");
    const copy = {
      name: vessel ? await vesselName(card, language) : (await translateLines([card.name], language))[0],
      description: await translateLong(card.description, language),
      body: await translateLong(card.body, language),
      faq: await translateLong(card.faqRu, language),
      specifications: card.attributes?.length ? await translateLines(card.attributes, language) : undefined,
      amenities: card.amenities?.length ? await translateLines(card.amenities, language) : undefined,
      pier: card.pier?.name ? (await translateLines([card.pier.name], language))[0] : undefined,
    };
    result[language] = Object.fromEntries(Object.entries(copy).filter(([, value]) => value !== undefined));
  }
  return result;
}

let cards = readCards();
if (options.only) cards = cards.filter(card => options.only.split(",").includes(card.slug));
if (options.limit) cards = cards.slice(0, Number(options.limit));
if (!cards.length) throw new Error("No catalog cards found");

if (options["dry-run"]) {
  const size = cards.reduce((sum, card) => sum + [card.name, card.description, card.body, card.faqRu, ...(card.attributes ?? []), ...(card.amenities ?? []), card.pier?.name]
    .filter(Boolean).join("\n").length, 0);
  console.log(`${cards.length} карточек, ${size} символов русского текста, перевод на ${Object.keys(languages).join(" и ")}.`);
  process.exit(0);
}

const results = new Array(cards.length);
let next = 0, done = 0, fatal;
try {
  await accessToken();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
await Promise.all(Array.from({ length: Math.max(1, Number(options.concurrency)) }, async () => {
  while (next < cards.length && !fatal) {
    const index = next++;
    try {
      results[index] = await translateCard(cards[index]);
      console.log(`[${++done}/${cards.length}] ${cards[index].section}/${cards[index].slug}`);
    } catch (error) {
      done++;
      if (error instanceof FatalError) { fatal = error; next = cards.length; }
      problems.push(`${cards[index].section}/${cards[index].slug}: ${error.message}`);
      console.error(`[${done}/${cards.length}] ошибка ${cards[index].section}/${cards[index].slug}: ${error.message}`);
    }
  }
}));

if (fatal) {
  console.error("Остановлено: " + fatal.message + `\nГотовые переводы сохранены в ${options.cache}, повторный запуск продолжит с того же места.`);
  process.exit(1);
}
const incomplete = results.filter(item => !item?.en?.description || !item?.zh?.description).length;
for (const problem of problems) console.warn("! " + problem);
if (incomplete) {
  console.error(`Не переведено карточек: ${incomplete}. Запустите скрипт ещё раз: готовые части берутся из кэша ${options.cache}.`);
  process.exit(1);
}

const rows = results.map(item => {
  const json = JSON.stringify(item);
  if (json.includes("$vipboat$")) throw new Error("Unexpected delimiter in translation");
  return `  ('source-translation${item.path}', $vipboat$${json}$vipboat$::jsonb, 1)`;
});
mkdirSync(dirname(options.out), { recursive: true });
const conflict = options.upsert
  ? "ON CONFLICT (key) DO UPDATE SET payload = EXCLUDED.payload, revision = vip_boat_records.revision + 1;"
  : "ON CONFLICT (key) DO NOTHING;";
writeFileSync(options.out, "INSERT INTO vip_boat_records (key, payload, revision) VALUES\n" + rows.join(",\n") + "\n" + conflict + "\n");
console.log(`Готово: ${rows.length} карточек, миграция ${options.out}`);
