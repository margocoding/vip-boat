import sanitizeHtml from "sanitize-html";
import { newsImage } from "./media-urls.ts";

function articleMedia(tag: string, attrs: Record<string, string>): { tagName: string; attribs: Record<string, string> } {
  const invalid = { tagName: tag, attribs: {} };
  try {
    const url = new URL(attrs.src);
    if (url.protocol !== "https:" || url.username || url.password) return invalid;
    if (tag === "video") {
      if (url.origin !== "https://storage.yandexcloud.net" || !/^\/vip-boat-images\/.+\.mp4$/i.test(url.pathname)) return invalid;
      return { tagName: tag, attribs: { src: url.href, controls: "", preload: "none", playsinline: "" } };
    }
    const isMap = url.origin === "https://yandex.ru" && url.pathname === "/map-widget/v1/";
    const isVideo = url.origin === "https://vk.com" && url.pathname === "/video_ext.php";
    const isYoutube = ["www.youtube.com", "www.youtube-nocookie.com"].includes(url.hostname) && /^\/embed\/[\w-]{11}$/.test(url.pathname);
    const isTour = url.origin === "https://3dmytour.ru" && url.pathname.startsWith("/3d/");
    if (!isMap && !isVideo && !isYoutube && !isTour) return invalid;
    if (isVideo) url.searchParams.delete("autoplay");
    return { tagName: tag, attribs: { src: url.href, title: isMap ? "Карта причалов" : isTour ? "3D-тур" : "Видео к статье", loading: "lazy", allowfullscreen: "" } };
  } catch {
    return invalid;
  }
}

export function cleanArticle(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ["p", "h2", "h3", "h4", "strong", "b", "em", "i", "s", "u", "a", "ul", "ol", "li", "blockquote", "hr", "br",
      "figure", "figcaption", "img", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "pre", "code", "details", "summary", "sub", "sup",
      "section", "iframe", "video"],
    allowedAttributes: { a: ["href", "rel"], img: ["src", "alt", "title", "width", "height", "loading", "decoding"],
      section: [{ name: "data-news-block", values: ["catering", "promotion", "piers"] }],
      h2: [{ name: "data-news-fleet", values: ["yachts", "boats", "ships", "banquet"] }],
      iframe: ["src", "title", "loading", "allowfullscreen"], video: ["src", "controls", "preload", "playsinline"],
      th: ["colspan", "rowspan", "scope"], td: ["colspan", "rowspan"], ol: ["start"] },
    allowedSchemes: ["https", "http", "mailto", "tel"],
    allowedSchemesByTag: { img: ["https"] },
    allowProtocolRelative: false,
    transformTags: {
      h1: "h2",
      a: (tagName, attrs) => ({ tagName, attribs: { ...attrs, rel: "noopener noreferrer" } }),
      img: (tagName, attrs) => ({ tagName, attribs: { ...attrs, src: newsImage(attrs.src ?? ""), loading: "lazy", decoding: "async" } }),
      iframe: articleMedia,
      video: articleMedia,
    },
    exclusiveFilter: frame => ["img", "iframe", "video"].includes(frame.tag) && !frame.attribs.src,
  });
}

export function articleText(html: string) {
  return sanitizeHtml(html.replace(/<\/(?:p|h[1-6]|li|td|th|blockquote|summary)>/gi, "$& "), {
    allowedTags: [], allowedAttributes: {},
  }).replace(/&(?:nbsp|#160);/gi, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

export function articleOutline(html: string) {
  const headings: { id: string; label: string; level: number }[] = [];
  const body = cleanArticle(html).replace(/<(h[23])( data-news-fleet="[^"]+")?>([\s\S]*?)<\/\1>/g, (original, tag: string, attrs: string | undefined, value: string) => {
    const label = articleText(value);
    if (!label) return original;
    const id = "topic-" + (headings.length + 1);
    headings.push({ id, label, level: Number(tag[1]) });
    return `<${tag} id="${id}"${attrs ?? ""}>${value}</${tag}>`;
  });
  return { body, headings };
}

const fleetHeadings = /^(?:подбор судов|(?:подобрать|выбрать) (?:яхту|катер|теплоход)(?: на мероприятие)?|выбор яхт для чартера и прогулок в петербурге|лучшие яхты и теплоходы на банкет|ваш теплоход на выпускной|ях[т]?ы для морских путешествий|теплоходы для мероприятий|наши катера для вашего события)$/i;

export function isNewsFleetHeading(label: string) {
  return fleetHeadings.test(label.trim());
}

export function splitNewsFleet(body: string) {
  for (const match of body.matchAll(/<(h[23]) id="(topic-\d+)"(?: data-news-fleet="(yachts|boats|ships|banquet)")?>([\s\S]*?)<\/\1>/g)) {
    const label = articleText(match[4]);
    if (!match[3] && !isNewsFleetHeading(label)) continue;
    const index = match.index ?? 0;
    return { before: body.slice(0, index), after: body.slice(index + match[0].length), headingId: match[2], group: match[3], label };
  }
  return { before: body, after: "", headingId: "news-fleet-title" };
}

export function articleStandfirst(summary: string, before: string) {
  const normalize = (text: string) => text.toLocaleLowerCase("ru").replace(/[^\p{L}\p{N}]+/gu, "");
  const lead = normalize(summary);
  return lead && !normalize(articleText(before).slice(0, summary.length + 350)).includes(lead) ? summary : "";
}
