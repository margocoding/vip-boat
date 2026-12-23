import Link from "next/link";
import { notFound } from "next/navigation";
import { locales, localized, type Language } from "@/data/locale";
import { newsText } from "@/i18n/news";
import { archiveMonth, type NewsCategory } from "@/data/news";
import { articleText } from "@/lib/news-html";
import { publishedNews } from "@/lib/news";
import { pageMetadata } from "@/lib/metadata";
import { NewsCard, NewsFrontPage, NewsMagazine, NewsSidebar } from "@/components/news/NewsMagazine";

export type NewsSearchParams = { q?: string; page?: string; author?: string };
export type NewsIndexProps = { searchParams: Promise<NewsSearchParams> };
export type NewsCategoryProps = NewsIndexProps & { params: Promise<{ category: string }> };
export type NewsArchiveProps = NewsIndexProps & { params: Promise<{ month: string }> };

async function indexMetadata(language: Language, path: string, searchParams: Promise<NewsSearchParams>) {
  const [metadata, search] = await Promise.all([pageMetadata(language, path), searchParams]);
  return {
    ...metadata,
    ...(search.q || search.page || search.author ? { robots: { index: false, follow: true } } : {}),
    alternates: { ...metadata.alternates, types: { "application/rss+xml": localized(language, "/news/rss.xml") } },
  };
}

export const newsIndexMetadata = (props: NewsIndexProps, language: Language) =>
  indexMetadata(language, "/news", props.searchParams);

export const newsCategoryMetadata = async (props: NewsCategoryProps, language: Language) =>
  indexMetadata(language, "/news/category/" + (await props.params).category, props.searchParams);

export const newsArchiveMetadata = async (props: NewsArchiveProps, language: Language) =>
  indexMetadata(language, "/news/archive/" + (await props.params).month, props.searchParams);

export async function NewsIndexPage({ searchParams, language }: NewsIndexProps & { language: Language }) {
  return <NewsIndex search={await searchParams} language={language} />;
}

export async function NewsCategoryPage({ params, searchParams, language }: NewsCategoryProps & { language: Language }) {
  return <NewsIndex search={await searchParams} category={(await params).category} language={language} />;
}

export async function NewsArchivePage({ params, searchParams, language }: NewsArchiveProps & { language: Language }) {
  return <NewsIndex search={await searchParams} month={(await params).month} language={language} />;
}

const perPage = 9;
export async function NewsIndex({ search, category, month, language }: { search: NewsSearchParams; language: Language; category?: string; month?: string }) {
  const all = await publishedNews(language);
  const copy = newsText[language];
  if (category && !Object.hasOwn(copy.categories, category)) notFound();
  if (month && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !all.some(article => article.publishedAt.startsWith(month)))) notFound();
  const query = typeof search.q === "string" ? search.q.trim().slice(0, 100) : "";
  const author = typeof search.author === "string" ? search.author.trim().slice(0, 120) : "";
  const words = query.toLocaleLowerCase(locales[language]).split(/\s+/).filter(Boolean);
  const matches = all.filter(article => {
    if (category && !article.categories.includes(category as NewsCategory)) return false;
    if (month && !article.publishedAt.startsWith(month)) return false;
    if (author && article.author !== author) return false;
    if (!words.length) return true;
    const text = [article.title, article.summary, article.author, articleText(article.body), ...article.categories.map(key => copy.categories[key])].join(" ").toLocaleLowerCase(locales[language]);
    return words.every(word => text.includes(word));
  });
  const pages = Math.max(1, Math.ceil(matches.length / perPage));
  const current = typeof search.page === "string" && /^\d+$/.test(search.page) ? Number(search.page) : 1;
  if (!Number.isSafeInteger(current) || current < 1 || current > pages) notFound();
  const unfiltered = !category && !month && !query && !author;
  const mainPage = unfiltered && current === 1;
  const pageItems = matches.slice((current - 1) * perPage, current * perPage);
  const root = category ? `/news/category/${category}` : month ? `/news/archive/${month}` : "/news";
  const pageHref = (page: number) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (author) params.set("author", author);
    if (page > 1) params.set("page", String(page));
    return localized(language, root) + (params.size ? "?" + params : "");
  };
  const title = category ? copy.categories[category as NewsCategory] : month ? archiveMonth(month, language) : query ? copy.searchResults : author || copy.heading;
  return <NewsMagazine articles={all} language={language} query={query}>
    <header className="mt-[clamp(18px,2.5vw,32px)] mb-5 flex flex-wrap items-baseline gap-x-7 gap-y-[9px]">
      <h1 className="news-heading">{title}</h1>
      {mainPage ? <p className="max-w-[42ch] text-[15px] text-muted">{copy.description}</p>
        : query ? <p className="max-w-[42ch] text-[15px] text-muted">{copy.searchFor(query)}</p> : null}
    </header>
    {mainPage && all.length > 0 && <NewsFrontPage articles={all} language={language} />}
    <div className="news-columns min-[821px]:grid-cols-[minmax(0,2.25fr)_minmax(230px,1fr)]">
      <section aria-labelledby="news-feed-title">
        <h2 id="news-feed-title" className="mb-5 border-b border-rule pb-2 font-display text-[27px] leading-tight">{unfiltered ? copy.feed : copy.all}</h2>
        {pageItems.length ? <div className="grid gap-5">{pageItems.map(article => <NewsCard key={article.slug} article={article} language={language} layout="feed" />)}</div>
          : <p>{copy.empty}</p>}
        {pages > 1 && <nav className="mt-6.5 flex flex-wrap items-center justify-between gap-3.5 [&_a]:border [&_a]:border-rule [&_a]:px-[13px] [&_a]:py-2.5" aria-label={copy.pagination}>
          {current > 1 && <Link href={pageHref(current - 1)} rel="prev">← {copy.previous}</Link>}
          <span>{current} / {pages}</span>
          {current < pages && <Link href={pageHref(current + 1)} rel="next">{copy.next} →</Link>}
        </nav>}
      </section>
      <NewsSidebar articles={all} language={language} directory />
    </div>
  </NewsMagazine>;
}
