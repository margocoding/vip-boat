import { cache } from "react";
import { collection, record } from "./store";
import { newsSlug, type NewsArticle, type NewsCategory } from "@/data/news";
import type { Language } from "@/data/locale";
import { articleText } from "./news-html";

export const newsGroup = "news-articles";
export const newsKey = (slug: string) => newsGroup + "/" + slug;
export const newsRows = cache(async () => (await collection<NewsArticle>(newsGroup))
  .sort((a, b) => b.value.publishedAt.localeCompare(a.value.publishedAt) || a.value.slug.localeCompare(b.value.slug)));
export const isPublishedNews = (entry: NewsArticle) => entry.published && Date.parse(entry.publishedAt) <= Date.now();
export function newsEdition(article: NewsArticle, language: Language): NewsArticle | undefined {
  if (language === "ru") return article;
  const translation = article[language];
  if (translation) return { ...article, ...translation, seoTitle: translation.seoTitle, seoDescription: translation.seoDescription };
}
export const publishedNews = cache(async (language: Language = "ru") => (await newsRows()).flatMap(({ value }) => {
  const article = newsEdition(value, language);
  return article && isPublishedNews(article) ? [article] : [];
}));
export const newsRecord = cache(async (slug: string) => newsSlug.test(slug) && slug.length <= 120 ? record<NewsArticle>(newsKey(slug)) : undefined);

export function relatedNews(article: NewsArticle, articles: NewsArticle[]) {
  return articles.filter(other => other.slug !== article.slug && other.categories.some(category => article.categories.includes(category)))
    .map(other => ({ article: other, shared: other.categories.filter(category => article.categories.includes(category)).length }))
    .sort((a, b) => b.shared - a.shared).map(row => row.article);
}

export function newsSummary(article: NewsArticle) {
  return article.summary || articleText(article.body).slice(0, 180);
}

export function newsRubrics(articles: NewsArticle[]) {
  return [...new Set(articles.flatMap(article => article.categories))] satisfies NewsCategory[];
}
