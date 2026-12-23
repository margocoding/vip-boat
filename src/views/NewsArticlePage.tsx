import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { languageDestination, localized, locales, type Language } from "@/data/locale";
import { newsText } from "@/i18n/news";
import { articlePath, newsDate } from "@/data/news";
import { site } from "@/data/site";
import { articleOutline, articleStandfirst, articleText, splitNewsFleet } from "@/lib/news-html";
import { origin, pageMetadata, structuredPage } from "@/lib/metadata";
import { isPublishedNews, newsEdition, newsRecord, newsSummary, publishedNews, relatedNews } from "@/lib/news";
import { pageOverride } from "@/lib/seo-settings";
import { NewsCard, NewsMagazine, NewsPhoto, NewsSidebar } from "@/components/news/NewsMagazine";
import { NewsRecommendations, NewsShare } from "@/components/news/NewsControls";
import { NewsComments } from "@/components/news/NewsComments";
import { NewsFleet } from "@/components/news/NewsFleet";

export type NewsArticleProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ comment?: string }> };
async function getArticle(slug: string, language: Language) {
  const row = await newsRecord(slug.toLowerCase().replace(/\s+/g, "-"));
  const article = row && newsEdition(row.value, language);
  if (!article || !isPublishedNews(article)) notFound();
  if (slug !== article.slug) permanentRedirect(articlePath(article.slug, language));
  return article;
}

export async function newsArticleMetadata({ params }: NewsArticleProps, language: Language): Promise<Metadata> {
  const article = await getArticle((await params).slug, language);
  const metadata = await pageMetadata(language, articlePath(article.slug));
  return { ...metadata, openGraph: { ...metadata.openGraph, type: "article",
    publishedTime: article.publishedAt, modifiedTime: article.updatedAt, authors: [article.author],
    section: newsText[language].categories[article.categories[0]],
  } };
}

export async function NewsArticlePage({ params, searchParams, language }: NewsArticleProps & { language: Language }) {
  const article = await getArticle((await params).slug, language);
  const copy = newsText[language];
  const path = articlePath(article.slug);
  const address = localized(language, path);
  const [all, schema, seo, { comment }] = await Promise.all([publishedNews(language), structuredPage(language, path), pageOverride(address), searchParams]);
  const { body, headings } = articleOutline(article.body);
  const { before, after, headingId, group, label } = splitNewsFleet(body);
  function localizeBody(html: string) {
    if (language === "ru") return html;
    return html.replace(/(<a\b[^>]*?\shref=")(\/(?!\/)[^"?#]*)([^"]*)"/g, (original, prefix: string, path: string, tail: string) => {
      const target = languageDestination(path, "ru", language);
      return target === localized(language) && path !== "/" ? original : `${prefix}${target}${tail}"`;
    }).replaceAll('title="Карта причалов"', `title="${copy.pierMap}"`).replaceAll('title="Видео к статье"', `title="${copy.articleVideo}"`);
  }
  const standfirst = articleStandfirst(article.summary, before);
  const topics = headings.filter(item => item.id !== headingId);
  const words = [...new Intl.Segmenter(locales[language], { granularity: "word" }).segment(articleText(body))].filter(word => word.isWordLike).length;
  const position = all.findIndex(item => item.slug === article.slug);
  const neighbours = [all[position + 1], position > 0 ? all[position - 1] : undefined];
  const related = relatedNews(article, all).slice(0, 6);
  const canonical = new URL(seo?.value.canonical || address, origin).href;
  const articleSchema = {
    "@context": "https://schema.org", "@type": "Article", "@id": canonical + "#article",
    mainEntityOfPage: { "@id": canonical + "#webpage" }, headline: article.title, description: newsSummary(article),
    image: new URL(article.image || "/media/hero-1200.webp", origin).href, datePublished: article.publishedAt,
    dateModified: article.updatedAt, author: { "@type": article.author === site.name ? "Organization" : "Person", name: article.author },
    publisher: { "@type": "Organization", name: site.name, url: origin.href, logo: { "@type": "ImageObject", url: new URL("/icon.png", origin).href } },
    articleSection: article.categories.map(key => copy.categories[key]), wordCount: words, inLanguage: language === "zh" ? "zh-Hans" : language,
  };
  return <NewsMagazine articles={all} language={language}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([schema, articleSchema].flat()).replace(/</g, "\\u003c") }} />
    <article>
      <header className="mx-auto mt-[clamp(24px,4vw,52px)] mb-7 max-w-[1100px]">
        <nav className="mb-[13px] flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] font-bold text-muted" aria-label={copy.breadcrumbs}><Link href={localized(language, "/news")}>{copy.journal}</Link>
          {article.categories.map(key => <Link key={key} href={localized(language, `/news/category/${key}`)}>{copy.categories[key]}</Link>)}
        </nav>
        <h1 className="news-heading">{article.title}</h1>
        {standfirst && <p className="my-4.5 max-w-[65ch] text-[clamp(16px,2vw,21px)] text-muted">{standfirst}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted">
          <Link href={localized(language, "/news") + "?author=" + encodeURIComponent(article.author)}>{article.author}</Link><time dateTime={article.publishedAt}>{newsDate(article.publishedAt, language)}</time>
          <span>{copy.readTime(Math.max(1, Math.ceil(words / 190)))}</span><NewsShare language={language} />
        </div>
      </header>
      {article.image && <div className="mx-auto max-w-[1100px] bg-news-tint">
        <NewsPhoto article={article} priority className="mx-auto h-auto max-h-[min(660px,76svh)] w-auto" />
      </div>}
      <div className={`mx-auto my-[clamp(26px,5vw,54px)] max-w-[1100px] ${topics.length > 1
        ? "grid grid-cols-[200px_minmax(0,720px)] items-start gap-[clamp(20px,6vw,78px)] max-[820px]:grid-cols-1" : ""}`}>
        {topics.length > 1 && <aside className="border-t-2 border-ink px-4 pt-3 pb-[15px] text-[13px] max-[820px]:max-w-[760px]">
          <h2 className="mb-1.5 text-[15px] font-extrabold">{copy.contents}</h2><ol>
          {topics.map(item => <li className={`border-b border-rule py-[7px] ${item.level === 3 ? "ps-3" : ""}`} key={item.id}><a href={"#" + item.id}>{item.label}</a></li>)}
        </ol></aside>}
        <div className="news-prose" dangerouslySetInnerHTML={{ __html: localizeBody(before) }} />
      </div>
      <NewsFleet article={article} language={language} headingId={headingId} group={group} label={label} />
      {after && <div className="news-prose" dangerouslySetInnerHTML={{ __html: localizeBody(after) }} />}
    </article>
    <nav className="mt-6.5 flex flex-wrap justify-between gap-3.5 border-t border-rule pt-[19px]" aria-label={copy.neighbors}>
      {neighbours.map((item, index) => item && <Link key={item.slug} className="flex-[1_1_220px] border border-rule px-[13px] py-2.5" href={articlePath(item.slug, language)} rel={index ? "next" : "prev"}>
        <small className="mb-[3px] block text-muted">{index ? copy.next : copy.previous}</small>{item.title}
      </Link>)}
    </nav>
    <section className={related.length ? "my-11" : "hidden"} aria-label={copy.related}>
      {related.length > 0 && <h2 className="mb-4.5 font-[Georgia,serif] text-[33px] leading-[1.1] font-normal">{copy.related}</h2>}
      <NewsRecommendations slug={article.slug} categories={article.categories} slugs={related.map(item => item.slug)}>
        {related.map(item => <NewsCard key={item.slug} article={item} language={language} />)}
      </NewsRecommendations>
    </section>
    <div className="news-columns">
      <NewsComments language={language} slug={article.slug} status={comment} />
      <NewsSidebar articles={all} language={language} />
    </div>
  </NewsMagazine>;
}
