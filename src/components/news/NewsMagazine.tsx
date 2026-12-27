import Link from "next/link";
import { localized, type Language } from "@/data/locale";
import { newsText } from "@/i18n/news";
import { archiveMonth, articlePath, newsDate, type NewsArticle } from "@/data/news";
import { newsRubrics, newsSummary } from "@/lib/news";
import { recentNewsComments } from "@/lib/news-comments";
import { NewsFeature, NewsTicker } from "./NewsControls";

function NewsSearch({ id, language, query = "" }: { id: string; language: Language; query?: string }) {
  const copy = newsText[language];
  return <form action={localized(language, "/news")} role="search" aria-label={copy.search}
    className="flex min-w-0 items-center gap-2 text-[13px] [&_input]:min-h-10 [&_button]:min-h-10">
    <label className="sr-only" htmlFor={id}>{copy.search}</label>
    <input id={id} name="q" type="search" defaultValue={query} placeholder={copy.search} maxLength={100}
      className={`min-w-0 border border-rule bg-transparent px-2.5 py-1.5 ${id === "news-sidebar-search" ? "flex-1" : "w-[clamp(132px,15vw,210px)] max-[820px]:flex-1"}`} />
    <button type="submit" className="border border-rule bg-transparent px-2.5 py-1.5">{copy.find}</button>
  </form>;
}

export function NewsMagazine({ articles, children, language, query = "" }: { articles: NewsArticle[]; language: Language; children: React.ReactNode; query?: string }) {
  const copy = newsText[language];
  const recent = articles.slice(0, 7);
  return <div className="bg-paper pt-[calc(var(--header-h)+clamp(8px,2vw,24px))] pb-[clamp(56px,8vw,115px)] text-ink [&_a:hover]:text-brand-hover">
    <div className="mx-auto w-[min(1320px,calc(100%_-_2*var(--pad)))]">
      <div className="flex items-center justify-between gap-x-6 gap-y-2 border-b-2 border-[#b9945e] bg-[#123e49] px-4 py-2 text-white [&_a:hover]:!text-[#ffe1aa] [&_input]:border-[#93b5bc] [&_input]:text-white [&_input]:placeholder:text-[#d4e4e6] [&_button]:border-[#ebcea2] [&_button]:text-[#ffe1aa] max-[820px]:flex-col max-[820px]:items-stretch">
        <nav className="flex flex-wrap items-center gap-x-[clamp(12px,1.65vw,24px)] text-[13px] font-bold max-[600px]:flex-nowrap max-[600px]:overflow-x-auto max-[600px]:whitespace-nowrap [&_a]:py-[7px]" aria-label={copy.rubrics}>
          <Link href={localized(language, "/news")}>{copy.all}</Link>
          {newsRubrics(articles).map(category => <Link key={category} href={localized(language, `/news/category/${category}`)}>{copy.categories[category]}</Link>)}
        </nav>
        <NewsSearch language={language} id="news-search" query={query} />
      </div>
      {recent.length > 0 && <NewsTicker language={language}><div className="flex w-max animate-news-scroll group-hover/ticker:[animation-play-state:paused] group-data-[paused=true]/ticker:animate-none group-focus-within/ticker-window:animate-none motion-reduce:animate-none">
        {[0, 1].map(repeat => <div key={repeat}
          className="flex shrink-0 gap-4.5 pr-4.5 pl-2 aria-hidden:group-data-[paused=true]/ticker:hidden aria-hidden:group-focus-within/ticker-window:hidden aria-hidden:motion-reduce:hidden"
          aria-hidden={repeat === 1 ? true : undefined}>
          {recent.map(item => <Link key={item.slug} className="shrink-0 whitespace-nowrap text-[13px] leading-5 before:mr-2.5 before:text-brand-hover before:content-['•']"
            tabIndex={repeat ? -1 : undefined} href={articlePath(item.slug, language)}>{item.title}</Link>)}
        </div>)}
      </div></NewsTicker>}
      {children}
    </div>
  </div>;
}

export function NewsPhoto({ article, priority = false, className = "" }: { article: NewsArticle; priority?: boolean; className?: string }) {
  return article.image
    ? <img className={`block max-w-full object-contain ${className}`} src={article.image} alt={article.imageAlt} loading={priority ? "eager" : "lazy"} decoding="async" fetchPriority={priority ? "high" : "auto"} />
    : <div className="h-full bg-[linear-gradient(155deg,#c0d8cf,#3e706d_57%,#153e48)]" aria-hidden="true" />;
}

const cardLayouts = {
  default: "min-w-0 border-b border-rule pb-4.5",
  spotlight: "min-w-0",
  compact: "min-w-0",
  feed: "grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-5 border border-rule bg-white p-3 shadow-[0_8px_24px_rgba(27,56,59,0.07)] max-[600px]:grid-cols-1 max-[600px]:gap-1",
};
const cardTitles = {
  default: "text-[clamp(22px,2.35vw,36px)]",
  spotlight: "text-[clamp(27px,3.35vw,48px)]",
  compact: "text-[clamp(19px,2vw,25px)]",
  feed: "text-[clamp(23px,2.45vw,35px)]",
};

export function NewsCard({ article, language, layout = "default", priority = false }: {
  article: NewsArticle; language: Language; layout?: keyof typeof cardLayouts; priority?: boolean;
}) {
  const copy = newsText[language];
  return <article className={cardLayouts[layout]} data-news-slug={article.slug}>
    <Link href={articlePath(article.slug, language)} className={layout === "spotlight" ? "block aspect-video bg-news-tint" : "block aspect-8/5 bg-news-tint"} tabIndex={-1} aria-hidden="true">
      <NewsPhoto article={article} priority={priority} className="size-full" />
    </Link>
    <div className="min-w-0">
      <div className={`mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] ${layout === "feed" ? "mt-0.5 max-[600px]:mt-2" : "mt-3.5"}`}>
        {article.categories.slice(0, 2).map(key => <Link key={key} className="rounded-sm bg-[#215963] px-2 py-1 font-[750] tracking-[.06em] text-white uppercase hover:!text-[#ffe1aa] even:bg-[#88472e]" href={localized(language, `/news/category/${key}`)}>{copy.categories[key]}</Link>)}
        <time className="opacity-80" dateTime={article.publishedAt}>{newsDate(article.publishedAt, language)}</time>
      </div>
      <h3 className={`mt-1.5 mb-2.5 font-display font-normal leading-[1.12] tracking-[-.025em] wrap-anywhere ${cardTitles[layout]}`}>
        <Link href={articlePath(article.slug, language)}>{article.title}</Link>
      </h3>
      {(layout === "feed" || layout === "default") && <p className="line-clamp-3 text-sm leading-[1.55] text-muted">{newsSummary(article)}</p>}
    </div>
  </article>;
}

export function NewsFrontPage({ articles, language }: { articles: NewsArticle[]; language: Language }) {
  const copy = newsText[language];
  const spotlight = [...articles.filter(article => article.featured), ...articles.filter(article => !article.featured)].slice(0, 3);
  const recommendations = articles.filter(article => !spotlight.includes(article)).slice(0, 4);
  return <>
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2.05fr)] items-start gap-5 max-[820px]:grid-cols-1">
      <NewsFeature language={language}>
        {spotlight.map((article, index) => <NewsCard key={article.slug} article={article} language={language} layout="spotlight" priority={index === 0} />)}
      </NewsFeature>
      <section className="min-w-0 border border-[#c2dcd8] bg-gradient-to-br from-[#d6ebe6] to-[#f2f8f6] px-4 pt-3 pb-4 shadow-[0_8px_24px_rgba(27,56,59,0.08)] min-[821px]:order-first tablet:px-3" aria-labelledby="news-fresh-title">
        <h2 className="mb-4 flex min-h-10 items-center border-b border-rule font-display text-[27px] leading-none font-normal" id="news-fresh-title">{copy.fresh}</h2>
        <ul className="grid gap-3 min-[601px]:max-[820px]:grid-cols-2">
          {articles.slice(0, 4).map(article => <li key={article.slug}>
            <Link href={articlePath(article.slug, language)} className="block border-b border-rule pb-3">
              <span className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold text-brand-hover">{copy.categories[article.categories[0]]}</span>
                <span className="block text-[16px] leading-snug font-semibold wrap-anywhere">{article.title}</span>
                <time dateTime={article.publishedAt} className="mt-1 block text-xs text-muted">{newsDate(article.publishedAt, language)}</time>
              </span>
            </Link>
          </li>)}
        </ul>
      </section>
    </div>
    {recommendations.length > 0 && <section className="my-7 border-t-[3px] border-[#b9945e] bg-[#f7efe0] px-4 py-5" aria-labelledby="news-recommended-title">
      <h2 className="mb-4 font-display text-[27px] leading-tight font-normal" id="news-recommended-title">{copy.recommendations}</h2>
      <div className="grid grid-cols-4 gap-x-5 gap-y-6 max-[820px]:grid-cols-2 max-[380px]:gap-x-3">
        {recommendations.map(article => <NewsCard key={article.slug} article={article} language={language} layout="compact" />)}
      </div>
    </section>}
  </>;
}

export async function NewsSidebar({ articles, language, directory = false }: { articles: NewsArticle[]; language: Language; directory?: boolean }) {
  const copy = newsText[language];
  const months = [...new Set(articles.map(article => article.publishedAt.slice(0, 7)))];
  const titles = new Map(articles.map(article => [article.slug, article.title]));
  const comments = await recentNewsComments([...titles.keys()]);
  return <aside className="[&_section]:mb-6 [&_section]:border-t-2 [&_section]:border-brand-hover [&_section]:bg-[#e2f0ef] [&_section:nth-child(even)]:bg-[#f7efe0] [&_section:nth-child(even)]:border-[#a95d39] [&_section]:px-4 [&_section]:pb-3 [&_section]:shadow-[0_6px_20px_rgba(27,56,59,0.06)] [&_h2]:my-3 [&_h2]:font-[Arial,sans-serif] [&_h2]:text-[13px] [&_h2]:leading-tight [&_h2]:font-semibold [&_h2]:tracking-[.115em] [&_h2]:uppercase [&_li]:border-b [&_li]:border-rule [&_li]:py-[9px] [&_li]:text-sm">
    {directory && <section><h2>{copy.search}</h2><NewsSearch language={language} id="news-sidebar-search" /></section>}
    {directory && articles.length > 0 && <section><h2>{copy.rubrics}</h2><ul>
      {newsRubrics(articles).map(category => <li key={category}><Link href={localized(language, `/news/category/${category}`)}>{copy.categories[category]}</Link></li>)}
    </ul></section>}
    {articles.length > 0 && <section><h2>{copy.latest}</h2><ul>
      {articles.slice(0, 5).map(article => <li key={article.slug}><Link href={articlePath(article.slug, language)}>{article.title}</Link></li>)}
    </ul></section>}
    {comments.length > 0 && <section><h2>{copy.latestComments}</h2><ul>
      {comments.map((comment, index) => <li key={index}><Link href={articlePath(comment.slug, language) + "#comments"}>
        {comment.name} · {titles.get(comment.slug)}
      </Link></li>)}
    </ul></section>}
    {months.length > 0 && <section><h2>{copy.archive}</h2><ul>
      {months.map(month => <li key={month}><Link href={localized(language, `/news/archive/${month}`)}>{archiveMonth(month, language)}</Link></li>)}
    </ul></section>}
    <Link className="flex justify-between bg-[#123e49] text-white hover:!text-[#ffe1aa] p-3.5 font-[750]" href={localized(language, "/arenda-yachty")}>{copy.fleet.yachts[0]} <span aria-hidden="true">↗</span></Link>
  </aside>;
}
