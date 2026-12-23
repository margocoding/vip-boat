import { localized, type Language } from "@/data/locale";
import { articlePath } from "@/data/news";
import { newsText } from "@/i18n/news";
import { publishedNews, newsSummary } from "./news";
import { origin } from "./seo-pages";
import { escape } from "./admin-layout";

export async function newsRss(language: Language) {
  const copy = newsText[language];
  const items = (await publishedNews(language)).slice(0, 30).map(article => {
    const url = escape(new URL(articlePath(article.slug, language), origin).href);
    return `<item><title>${escape(article.title)}</title><link>${url}</link><guid>${url}</guid><description>${escape(newsSummary(article))}</description><pubDate>${new Date(article.publishedAt).toUTCString()}</pubDate></item>`;
  }).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${escape(copy.title)}</title><link>${escape(new URL(localized(language, "/news"), origin).href)}</link><description>${escape(copy.description)}</description><language>${language === "zh" ? "zh-CN" : language}</language>${items}</channel></rss>`,
    { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
