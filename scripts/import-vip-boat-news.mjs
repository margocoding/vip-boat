import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { QuillDeltaToHtmlConverter } from "quill-delta-to-html";
import sharp from "sharp";
import { isNewsFleetHeading, articleText, cleanArticle } from "../src/lib/news-html.ts";

const [exportFile, cardsFile, imageCache] = process.argv.slice(2);
if (!exportFile || !cardsFile) throw new Error("Usage: node scripts/import-vip-boat-news.mjs pages.json cards.json [image-cache-directory]");

const { pages } = JSON.parse(await readFile(exportFile, "utf8"));
const { content: cards } = JSON.parse(await readFile(cardsFile, "utf8"));
const migrationFile = resolve("prisma/migrations/0013_news_archive_blocks/migration.sql");
const originalMigration = await readFile(resolve("prisma/migrations/0011_news_articles/migration.sql"), "utf8");
const previousMigration = await readFile(resolve("prisma/migrations/0012_news_archive_content/migration.sql"), "utf8");
const unquote = value => value.replaceAll("''", "'");
const originals = new Map([...originalMigration.matchAll(/^  \('news-articles\/([^']+)', '((?:[^']|'')*)'::jsonb, 1\)/gm)]
  .map(([, slug, payload]) => [slug, JSON.parse(unquote(payload)).body]));
const previous = new Map([...previousMigration.matchAll(/^  \('news-articles\/([^']+)', '[a-f0-9]{32}', '((?:[^']|'')*)'\)/gm)]
  .map(([, slug, body]) => [slug, unquote(body)]));
const imageDirectory = resolve("public/media/news");
await Promise.all([mkdir(dirname(migrationFile), { recursive: true }), mkdir(imageDirectory, { recursive: true })]);
const sourceOrigin = "https://vip-boat.ru";
const normalizedSlug = (path) => decodeURIComponent(path.split("/").filter(Boolean).at(-1)).trim().toLowerCase().replace(/\s+/g, "-");
const bySlug = new Map(Object.entries(pages)
  .filter(([, page]) => page?.content?.content?.info?.[0]?.delta?.ops?.length)
  .map(([url, page]) => [normalizedSlug(url), page.content]));
const brands = text => text.replace(/\bvip[ ‑–-]boat\b(?![-.]\w)/gi, "Rentmarine");
const fleetGroups = { 1: "yachts", 3: "ships", 7: "banquet", 15: "boats" };
const wholeArticleBold = new Set(["arenda-katera-pochasovaya-spb", "teplohod-parohod-ili-korabl"]);
const escapeText = text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const attr = text => escapeText(text).replaceAll('"', "&quot;");

function sourceUrl(value) {
  if (!value?.trim()) return "";
  try {
    const url = new URL(value, sourceOrigin);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch { /* Invalid source link. */ }
  return "";
}

function articleLink(value) {
  if (/^(?:#|mailto:|tel:)/i.test(value)) return value;
  const address = sourceUrl(value);
  if (!address) return "";
  const url = new URL(address);
  if (url.origin === sourceOrigin) {
    if (url.pathname.startsWith("/news/") && bySlug.has(normalizedSlug(url.pathname))) return "/news/" + normalizedSlug(url.pathname);
    if (/^\/(?:arenda-yachty|arenda-catera|arenda-teplohoda|arenda-parusnyh-yacht|events|catering|routes|cruises|fotosessiya-na-yachte)(?:\/|$)/.test(url.pathname)) {
      return url.pathname + url.search + url.hash;
    }
  }
  return address;
}

const images = new Map();
async function localImage(value) {
  if (!value) return "";
  if (images.has(value)) return images.get(value);
  const embedded = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(value);
  let bytes;
  if (embedded) bytes = Buffer.from(embedded[1], "base64");
  else {
    const url = sourceUrl(value);
    if (!url.startsWith("https://storage.yandexcloud.net/vip-boat-images/")) return url;
    if (imageCache) {
      try { bytes = await readFile(resolve(imageCache, createHash("sha256").update(value).digest("hex"))); }
      catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    if (!bytes) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: "error" });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw new Error("HTTP " + response.status);
        bytes = Buffer.from(await response.arrayBuffer());
        if (imageCache) await writeFile(resolve(imageCache, createHash("sha256").update(value).digest("hex")), bytes);
      } catch {
        console.warn("Keeping source image URL: " + url);
        images.set(value, url);
        return url;
      }
    }
  }
  const name = createHash("sha256").update(bytes).digest("hex").slice(0, 20) + ".webp";
  await sharp(bytes, { limitInputPixels: 60_000_000 }).rotate().resize({ width: 1440, withoutEnlargement: true }).webp({ quality: 81 })
    .toFile(resolve(imageDirectory, name));
  const url = "/media/news/" + name;
  images.set(value, url);
  return url;
}

async function deltaHtml(delta, { normalizeBold = false, promo = false } = {}) {
  const ops = [];
  let line = [];
  function writeLine(attributes = {}) {
    const { header, list, indent, blockquote } = attributes;
    const fullyBold = line.every(op => typeof op.insert !== "string" || !op.insert.trim() || op.attributes.bold);
    for (const op of line) {
      if (normalizeBold && !header && fullyBold) delete op.attributes.bold;
      ops.push(op);
    }
    ops.push({ insert: "\n", attributes: { header: header && !promo ? Math.min(4, Math.max(2, header)) : undefined, list, indent, blockquote } });
    line = [];
  }
  for (const { insert, attributes = {} } of delta?.ops ?? []) {
    if (typeof insert === "string") {
      const { bold, italic, underline, strike, link } = attributes;
      for (const part of brands(insert).split(/(\r?\n)/)) {
        if (/^\r?\n$/.test(part)) writeLine(attributes);
        else if (part) line.push({ insert: part, attributes: { bold, italic, underline, strike, link: link ? articleLink(link) : undefined } });
      }
    } else if (insert?.image) {
      // Images can share a Quill line with formatted text.
      const url = await localImage(insert.image);
      if (url) {
        const image = { insert: { image: url }, attributes: { alt: attributes.alt || "", link: attributes.link ? articleLink(attributes.link) : undefined } };
        line.push(image);
      }
    } else if (insert?.video) {
      if (line.length) writeLine();
      const url = sourceUrl(insert.video);
      if (url) ops.push({ insert: { articleVideo: url }, attributes: { renderAsBlock: true } });
    } else {
      throw new Error("Unrecognized Quill embed: " + Object.keys(insert ?? {}).join(", "));
    }
  }
  if (line.length) writeLine();
  const converter = new QuillDeltaToHtmlConverter(ops, { linkTarget: "", multiLineParagraph: false });
  converter.renderCustomWith(op => {
    const url = op.insert.value;
    return new URL(url).pathname.endsWith(".mp4") ? `<video src="${attr(url)}"></video>` : `<iframe src="${attr(url)}"></iframe>`;
  });
  return cleanArticle(converter.convert()).replace(/<(p|h[234])>([\s\S]*?)<\/\1>/g, (block, tag, html) =>
    articleText(html) || /<img\b/.test(html) ? block : "");
}

function verifyDelta(slug, delta, html) {
  // Whitespace and HTML entities don't affect the comparison, but punctuation and wording do.
  const normalize = value => value.replace(/\s+/gu, "");
  const source = normalize(brands((delta?.ops ?? []).map(op => typeof op.insert === "string" ? op.insert : "").join("")));
  const result = normalize(articleText(html).replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
  if (source !== result) {
    let index = 0;
    while (index < source.length && source[index] === result[index]) index++;
    throw new Error(`Text mismatch in ${slug} at character ${index}: ${JSON.stringify(source.slice(index, index + 35))} vs ${JSON.stringify(result.slice(index, index + 35))}`);
  }
}

function href(url, label) {
  return url ? `<a href="${attr(url)}">${escapeText(label)}</a>` : "";
}

async function picture(value, alt) {
  const src = await localImage(value);
  return src ? `<img src="${attr(src)}" alt="${attr(alt)}">` : "";
}

async function restoredBlock(component, rows, slug) {
  if (component === "popularTasks") {
    return "<h2>Частые вопросы</h2>" + rows.map(row =>
      `<details><summary>${escapeText(brands(row.name))}</summary><p>${escapeText(brands(row.text))}</p></details>`).join("");
  }
  if (component === "catering") {
    const cards = await Promise.all(rows.map(async row => `<li><p><strong>${escapeText(row.title)}</strong></p>`
      + await picture(row.image_src, row.title) + `<p>${escapeText(brands(row.text))}</p>`
      + `<p>${href(sourceUrl(row.pdf_ref), "Смотреть меню (PDF)")}</p></li>`));
    return `<section data-news-block="catering"><h2>Кейтеринг</h2><ul>${cards.join("")}</ul></section>`;
  }
  if (component === "advertisement") {
    const cards = await Promise.all(rows.map(async row => {
      const body = await deltaHtml(row.delta, { promo: true });
      verifyDelta(`${slug}/advertisement/${row.id}`, row.delta, body);
      const image = await picture(row.image_src, row.button_info || "");
      const link = row.ref_button_info || row.ref || (row.id === 14 ? "/fotosessiya-na-yachte" : "");
      return `<li>${image}${body}${link ? `<p>${href(articleLink(link), row.button_info || "Подробнее")}</p>` : ""}</li>`;
    }));
    return `<section data-news-block="promotion"><h2>Дополнительные услуги</h2><ul>${cards.join("")}</ul></section>`;
  }
  if (component === "leaflet") {
    const maps = await Promise.all(rows.map(async row => {
      const pins = row.piers.map(({ lng, lat }) => `${lng},${lat},pm2rdm`);
      const midpoint = key => (Math.min(...row.piers.map(pier => pier[key])) + Math.max(...row.piers.map(pier => pier[key]))) / 2;
      const query = new URLSearchParams({ pt: pins.join("~"), ll: `${midpoint("lng")},${midpoint("lat")}`, z: pins.length === 1 ? "16" : "10" });
      const map = pins.length ? `<iframe src="${attr("https://yandex.ru/map-widget/v1/?" + query)}"></iframe>`
        + `<p>${href("https://yandex.ru/maps/?" + query, "Открыть причалы в Яндекс Картах")}</p>` : "";
      const promo = await picture(row.image_src, row.desc);
      return map + `<ul><li><p><strong>${escapeText(row.desc)}</strong></p>${promo}<p>${href(articleLink(row.ref), row.button_info)}</p></li></ul>`;
    }));
    return `<section data-news-block="piers">${maps.join("")}</section>`;
  }
  throw new Error(`Unrecognized component ${component} on ${slug}`);
}

const articles = [];
for (const card of cards) {
  const slug = normalizedSlug(card.api_adress);
  const page = bySlug.get(slug);
  if (!page) throw new Error("Missing article body for " + slug);
  const article = page.content.info[0];
  const sections = [];
  const counts = { text: 0, catalogue: 0, questions: 0, catering: 0, promotion: 0, maps: 0 };
  let fleetTitle = "";
  async function addText(delta, standalone = false) {
    const html = await deltaHtml(delta, { normalizeBold: wholeArticleBold.has(slug) });
    verifyDelta(slug, delta, html);
    counts.text++;
    const label = articleText(html);
    if (standalone && isNewsFleetHeading(label)) fleetTitle = label;
    else sections.push(html);
  }
  await addText(article.delta);
  for (const component of [...page.components].sort((a, b) => a.order_id - b.order_id)) {
    if (component.name === "space") continue;
    const rows = [...component.component_content].sort((a, b) => (a.order_id || 0) - (b.order_id || 0));
    if (!rows.length) continue;
    if (component.name === "redactor") {
      for (const row of rows) await addText(row.delta, true);
    } else if (component.name === "simmilarProducts") {
      const [row] = rows;
      const group = fleetGroups[row.id];
      if (rows.length !== 1 || !group) throw new Error("Unrecognized catalogue selection in " + slug);
      sections.push(`<h2 data-news-fleet="${group}">${escapeText(fleetTitle || row.name)}</h2>`);
      fleetTitle = "";
      counts.catalogue++;
    } else {
      sections.push(await restoredBlock(component.name, rows, slug));
      if (component.name === "popularTasks") counts.questions += rows.length;
      if (component.name === "catering") counts.catering += rows.length;
      if (component.name === "advertisement") counts.promotion += rows.length;
      if (component.name === "leaflet") counts.maps += rows.length;
    }
  }
  if (fleetTitle) throw new Error("Missing catalogue block in " + slug);
  const body = cleanArticle(sections.filter(Boolean).join("\n"));
  if (!articleText(body)) throw new Error("Empty article body for " + slug);
  articles.push({ slug, body });
  console.log(slug, counts);
}

const literal = value => "'" + value.replaceAll("'", "''") + "'";
const digest = value => createHash("md5").update(value).digest("hex");
const tuples = articles.map(({ slug, body }) => {
  const original = originals.get(slug);
  const repaired = previous.get(slug);
  if (!original || !repaired) throw new Error("Missing prior imported article " + slug);
  return `  (${literal("news-articles/" + slug)}, ${literal(digest(original))}, ${literal(digest(repaired))}, ${literal(body)})`;
});
await writeFile(migrationFile, "-- Restore the archived editorial blocks and formatting for untouched article bodies.\n"
  + "UPDATE vip_boat_records AS record SET payload = jsonb_set(record.payload, '{body}', to_jsonb(archive.body)), revision = record.revision + 1\n"
  + "FROM (VALUES\n" + tuples.join(",\n") + "\n) AS archive(key, original_digest, previous_digest, body)\n"
  + "WHERE record.key = archive.key AND md5(record.payload->>'body') IN (archive.original_digest, archive.previous_digest)\n"
  + "  AND record.payload->>'body' IS DISTINCT FROM archive.body;\n");
console.log(`Verified text and prepared ${articles.length} articles.`);
