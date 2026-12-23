import { localized, locales, type Language } from "./locale";

export const newsCopy = {
  title: "Журнал Rentmarine",
  description: "Новости яхтинга, обзоры судов и идеи для прогулок по Петербургу и за его пределами.",
  search: "Поиск по журналу",
  rubrics: "Рубрики",
  latest: "Последние публикации",
  related: "Ещё по теме",
  archive: "Архив",
  all: "Все статьи",
  previous: "Предыдущая",
  next: "Следующая",
  empty: "Публикации не найдены.",
  readMore: "Читать статью",
  rss: "RSS",
};

export const newsCategories = {
  yachts: "Яхты",
  boats: "Катера",
  ships: "Теплоходы",
  regattas: "Парусный спорт",
  marinas: "Яхт-клубы",
  industry: "Индустрия",
  events: "Мероприятия",
  guides: "На воде",
  catering: "Кейтеринг",
} as const;

export type NewsCategory = keyof typeof newsCategories;
export type NewsTranslation = {
  title: string;
  summary: string;
  body: string;
  author: string;
  imageAlt: string;
  published: boolean;
  seoTitle?: string;
  seoDescription?: string;
};
export type NewsArticle = NewsTranslation & {
  slug: string;
  categories: NewsCategory[];
  image: string;
  featured: boolean;
  publishedAt: string;
  updatedAt: string;
  source?: string;
  en?: NewsTranslation;
  zh?: NewsTranslation;
};

export const newsSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const articlePath = (slug: string, language: Language = "ru") => localized(language, "/news/" + slug);
export const newsDate = (date: string, language: Language = "ru") => new Intl.DateTimeFormat(locales[language], {
  day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Moscow",
}).format(new Date(date));
export const archiveMonth = (month: string, language: Language = "ru") => new Intl.DateTimeFormat(locales[language], {
  month: "long", year: "numeric", timeZone: "UTC",
}).format(new Date(month + "-01T00:00:00Z"));

