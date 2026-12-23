import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parseDocument } from "htmlparser2";
import { render } from "dom-serializer";
import { accessToken, complete, FatalError } from "./gigachat-client.mjs";
import { trustExtraCertificates } from "../src/lib/trusted-ca.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
if (existsSync(resolve(root, ".env"))) process.loadEnvFile(resolve(root, ".env"));
trustExtraCertificates();
const { values } = parseArgs({ options: {
  concurrency: { type: "string", default: "1" },
  cache: { type: "string", default: resolve(root, ".cache/news-translations.json") },
  out: { type: "string", default: resolve(root, "prisma/migrations/0014_news_translations/migration.sql") },
} });
const migration = name => readFileSync(resolve(root, "prisma/migrations", name, "migration.sql"), "utf8");
const currentBodies = new Map([...migration("0013_news_archive_blocks").matchAll(/^  \('news-articles\/([^']+)', '[a-f0-9]{32}', '[a-f0-9]{32}', '((?:[^']|'')*)'\)/gm)]
  .map(([, slug, body]) => [slug, body.replaceAll("''", "'")]));
const articles = [...migration("0011_news_articles").matchAll(/^  \('news-articles\/([^']+)', '((?:[^']|'')*)'::jsonb, 1\)/gm)]
  .map(([, slug, payload]) => ({ ...JSON.parse(payload.replaceAll("''", "'")), slug, body: currentBodies.get(slug) }));
if (!articles.length || articles.some(article => !article.body)) throw new Error("Some original article bodies are missing");

const cache = existsSync(values.cache) ? JSON.parse(readFileSync(values.cache, "utf8")) : {};
const fields = ["title", "summary", "author", "imageAlt", "seoTitle", "seoDescription"];
const languages = { en: "English", zh: "Simplified Chinese (简体中文)" };
const russian = /\p{Script=Cyrillic}/u;
const refusal = /не могу (?:перевести|помочь)|as an ai|i (?:cannot|can't) (?:help|translate)|无法翻译|作为(?:一名)?人工智能/i;
const hash = text => createHash("sha256").update(text).digest("hex");
const keyOf = (language, text) => hash(language + "\0" + text);

function chunks(items) {
  const batches = [];
  let batch = [], size = 0;
  for (const [key, text] of items) {
    if (batch.length && (size + text.length > 5600 || batch.length >= 50)) {
      batches.push(batch);
      batch = [];
      size = 0;
    }
    batch.push([key, text]);
    size += text.length;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

function collect(article, language) {
  const translated = { published: article.published };
  const document = parseDocument(article.body);
  const entries = [];
  function use(original, replace) {
    const text = original?.trim();
    if (!text || !russian.test(text)) return;
    const key = keyOf(language, text);
    entries.push({ key, text, replace: value => replace(original.replace(text, () => value)) });
  }
  for (const field of fields) {
    if (article[field] === undefined) continue;
    translated[field] = article[field];
    use(article[field], value => { translated[field] = value; });
  }
  function visit(node) {
    if (node.type === "text") use(node.data, value => { node.data = value; });
    if (node.attribs) for (const attr of ["alt", "title"]) {
      use(node.attribs[attr], value => { node.attribs[attr] = value; });
    }
    for (const child of node.children ?? []) visit(child);
  }
  visit(document);
  return {
    entries,
    finish() {
      for (const { key, replace } of entries) replace(cache[key]);
      return { ...translated, body: render(document, { encodeEntities: "utf8" }) };
    },
  };
}

function isTranslation(source, result) {
  if (typeof result !== "string" || !result.trim() || russian.test(result) || refusal.test(result)) return false;
  // Keep the figures, including multiplicity, when a language places the year before the month.
  const figures = value => (value.match(/\d+/g) ?? []).sort().join(" ");
  const digits = value => value.replace(/\D/g, "");
  return digits(source) === digits(result) || figures(source) === figures(result);
}

async function translate(batch, language, attempt = 0) {
  const numericText = /\d+(?:[.,:–-]\d+)*|\b[IVXLCDM]{2,}\b/g;
  const protectedText = batch.map(([, text]) => {
    const numerals = [];
    const phrase = text.replace(numericText, value => {
      numerals.push(value);
      return `[N${numerals.length}]`;
    });
    return { phrase, numerals };
  });
  const numericCopy = language === "zh"
    ? "原文的数字以 [N1] 等占位符表示。逐一完整保留占位符。占位符之外禁止加入阿拉伯数字。若原文使用文字表示月份、数量或时间，译文也须用汉字，例如四月、十一月、一小时。"
    : "Preserve each numbered placeholder exactly as written. Spell out numbers written in words in the source.";
  const system = `You are a professional Rentmarine magazine translator. Translate each item from Russian to ${languages[language]}.
Return only a JSON array with exactly ${batch.length} non-empty strings in the same order. Items may be consecutive parts of a sentence because of inline formatting. Use the other items for context but do not merge or shift them. ${numericCopy} Do not copy any Cyrillic. Transliterate boat models and personal names or use the standard Chinese name. Translate the given text in full, without comments or new facts.`;
  const answer = await complete(system, JSON.stringify(protectedText.map(item => item.phrase)), {
    model: process.env.GIGACHAT_MODEL, maxTokens: 7000,
  });
  let received;
  try { received = JSON.parse(answer.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")); } catch { /* Retry malformed responses in smaller groups. */ }
  const aligned = Array.isArray(received) && received.length === batch.length;
  const remaining = batch.filter(([key, text], index) => {
    if (!aligned || typeof received[index] !== "string") return true;
    const { numerals } = protectedText[index];
    const markers = [...received[index].matchAll(/\[N(\d+)\]/g)].map(match => Number(match[1]));
    if (markers.length !== numerals.length || !numerals.every((_, index) => markers.includes(index + 1))) return true;
    const result = received[index].replace(/\[N(\d+)\]/g, (_, number) => numerals[Number(number) - 1]);
    if (!isTranslation(text, result)) return true;
    cache[key] = result.trim();
    return false;
  });
  if (remaining.length < batch.length) {
    mkdirSync(dirname(values.cache), { recursive: true });
    writeFileSync(values.cache, JSON.stringify(cache, null, 2));
  }
  if (!remaining.length || attempt >= 5) return remaining;
  const middle = Math.max(1, Math.ceil(remaining.length / 2));
  const failed = await translate(remaining.slice(0, middle), language, attempt + 1);
  if (remaining.length > middle) failed.push(...await translate(remaining.slice(middle), language, attempt + 1));
  return failed;
}

const prepared = articles.map(article => ({ article, languageJobs: Object.fromEntries(Object.keys(languages).map(language => [language, collect(article, language)])) }));
const jobs = Object.keys(languages).flatMap(language => {
  const needed = new Map();
  for (const { languageJobs } of prepared) for (const { key, text } of languageJobs[language].entries) {
    if (!isTranslation(text, cache[key])) needed.set(key, text);
  }
  return chunks(needed).map(batch => ({ batch, language }));
});
if (jobs.length) {
  console.log(`GigaChat: осталось ${jobs.length} групп, ${jobs.reduce((sum, job) => sum + job.batch.length, 0)} фрагментов.`);
  await accessToken();
}
let index = 0, finished = 0, fatal;
const failures = [];
await Promise.all(Array.from({ length: Math.max(1, Math.min(8, Number(values.concurrency) || 1)) }, async () => {
  while (index < jobs.length && !fatal) {
    const { batch, language } = jobs[index++];
    try {
      const failed = await translate(batch, language);
      if (failed.length) failures.push(`${language}: не прошли проверку ${failed.length} фрагментов`);
      console.log(`[${++finished}/${jobs.length}] ${language}`);
    } catch (error) {
      if (error instanceof FatalError) fatal = error;
      failures.push(error.message);
    }
  }
}));
if (failures.length) throw Error([...new Set(failures)].join("\n"));

const literal = value => "'" + value.replaceAll("'", "''") + "'";
const rows = prepared.map(({ article, languageJobs }) => {
  const payload = Object.fromEntries(Object.entries(languageJobs).map(([language, job]) => [language, job.finish()]));
  // Respect wording changed since the archive import and translations already added in the admin.
  const source = Object.fromEntries([...fields, "body"].filter(field => article[field] !== undefined).map(field => [field, article[field]]));
  return `  (${literal("news-articles/" + article.slug)}, ${literal(JSON.stringify(source))}::jsonb, ${literal(JSON.stringify(payload))}::jsonb)`;
});
const sql = `-- English and Simplified Chinese translations of the Rentmarine archive.\nWITH translations(key, source, copy) AS (VALUES\n${rows.join(",\n")}\n)\nUPDATE vip_boat_records AS article\nSET payload = article.payload || (\n      jsonb_set(jsonb_set(translations.copy, '{en,published}', COALESCE(article.payload->'published', 'false'::jsonb)),\n        '{zh,published}', COALESCE(article.payload->'published', 'false'::jsonb))\n      - ARRAY(SELECT edition FROM jsonb_object_keys(article.payload) AS edition)\n    ),\n    revision = article.revision + 1\nFROM translations\nWHERE article.key = translations.key AND article.payload @> translations.source\n  AND NOT article.payload ?& ARRAY['en', 'zh'];\n`;
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, sql);
console.log(`Translations ready for ${prepared.length} articles in ${values.out}`);
