import { cruiseGroups, isCruiseGroup } from "@/data/editorial";
import { cache } from "react";
import { documents, documentPreviews, editorial, isEditorialSection, type EditorialSection } from "@/data/editorial";
import { languages, localized, type Language } from "@/data/locale";
import { defaultFleetPageSize, fleetPagePath, fleetSectionCopy, fleetSections, isFleetSection } from "@/data/rental";
import { supplementary, boatSummary, vesselName } from "@/data/pages";
import { t } from "@/i18n/messages";
import { fleetContent, vesselRows, editorialRows, readSite, partnerRows, readMediaSettings, partnerText, homeHero, vesselShownIn, programShownIn, saleRows, salePage, saleShownIn, saleText } from "./content";
import { sourceSeo } from "./catalog-source";
import { heroPoster } from "./hero-media";
import { archiveMonth, articlePath, type NewsCategory } from "@/data/news";
import { newsText } from "@/i18n/news";
import { isPublishedNews, newsEdition, newsRecord, newsRows, newsRubrics, newsSummary, publishedNews } from "./news";

export const origin = new URL(process.env.VIP_BOAT_SITE_URL || "https://rentmarine.ru");

export type PageInfo = {
  name: string; description: string; type?: string; image?: string; price?: number;
  capacity?: number; length?: string; sectionName?: string; hourly?: boolean;
  legacy?: { title?: string; description?: string }; noindex?: boolean; singleLanguage?: boolean; draft?: boolean;
};

export function splitPage(address: string) {
  const match = /^\/(en|zh)(\/.*)?$/.exec(address);
  return match ? { language: match[1] as Language, path: match[2] || "/" } : { language: "ru" as const, path: address };
}

export const pageInfo = cache(async (language: Language, path: string): Promise<PageInfo | undefined> => {
  const copy = t(language).common;
  if (path === "/") {
    const site = await readSite();
    const text = language === "ru" ? { title: site.heroTitle.join(" "), description: site.heroText } : await homeHero(language);
    return { name: text.title, description: text.description, image: heroPoster(site.heroPhotos) };
  }
  const paged = /^\/([a-z0-9-]+)\?page=([1-9]\d*)$/.exec(path);
  const [section, slug, sub] = paged ? [paged[1]] : path.slice(1).split("/");
  if (!section || (!paged && !/^\/[a-z0-9-]+(?:\/[a-z0-9-]+){0,2}$/.test(path))) return;
  if (paged && !isFleetSection(section)) return;
  if (section === "news") {
    const text = newsText[language];
    if (!slug) return { name: text.title, description: text.description, type: "CollectionPage" };
    if (slug === "category" && sub && Object.hasOwn(text.categories, sub)) {
      return { name: text.categories[sub as NewsCategory], description: text.description, type: "CollectionPage" };
    }
    if (slug === "archive" && sub && /^\d{4}-(0[1-9]|1[0-2])$/.test(sub)) {
      const month = (await publishedNews(language)).some(article => article.publishedAt.startsWith(sub));
      if (month) return { name: archiveMonth(sub, language) + " · " + text.archive, description: text.description, type: "CollectionPage", noindex: true };
    }
    if (sub) return;
    const row = await newsRecord(slug);
    const article = row && newsEdition(row.value, language);
    if (article) return { name: article.title, description: newsSummary(article), image: article.image,
      legacy: { title: article.seoTitle, description: article.seoDescription }, draft: !isPublishedNews(article) };
    return;
  }
  if (isFleetSection(section) && !sub) {
    if (!slug) {
      const page = paged ? Number(paged[2]) : 1;
      if (paged && (page < 2 || page > Math.ceil((await fleetContent(section, language)).length / defaultFleetPageSize))) return;
      const c = fleetSectionCopy(section, language, page);
      return { name: c.title, description: c.description, type: "CollectionPage" };
    }
    const boat = (await vesselRows()).find(v => v.section === section && v.slug === slug);
    if (boat && vesselShownIn(boat, language)) return { name: vesselName(boat, language), description: boatSummary(boat, language), image: boat.images[0],
      price: boat.price, capacity: boat.capacity, length: boat.length, hourly: true, sectionName: fleetSectionCopy(section, language).title,
      draft: !boat.published, legacy: language === "ru" ? { ...await sourceSeo(path), ...boat.seo } : undefined };
    return;
  }
  if (section === "catering" && slug === "partners" && sub) {
    const partner = (await partnerRows()).find(p => p.slug === sub);
    if (partner) {
      const text = partnerText(partner, language);
      return { name: text.name, description: text.description, image: partner.photos[0], draft: !partner.published };
    }
    return;
  }
  if (isEditorialSection(section) && !sub) {
    const collection = editorial[section];
    if (!slug) return { name: collection.title[language], description: collection.description[language], type: "CollectionPage" };
    if (section === "cruises" && isCruiseGroup(slug)) {
      return { name: cruiseGroups[slug][language], description: collection.description[language], type: "CollectionPage" };
    }
    const item = (await editorialRows(section)).find(i => i.slug === slug);
    if (item && programShownIn(item, language)) return { name: item.name[language], description: item.description[language], image: item.image,
      price: item.priceFrom, draft: !item.published, legacy: language === "ru" ? await sourceSeo(path) : undefined };
    return;
  }
  if (section === "prodazha-yacht" && slug && !sub) {
    const item = (await saleRows()).find(row => row.slug === slug && salePage(row));
    if (!item || !saleShownIn(item, language)) return;
    const text = saleText(item, language);
    const summary = text.description?.split(/\n{2,}/)[0]?.replace(/\*\*/g, "").slice(0, 300);
    return { name: text.name, description: summary || text.meta, image: item.image, draft: !item.published };
  }
  if (slug || sub) return;
  if (section === "contacts") return { name: copy.contact, description: `${copy.contact} · Rentmarine · ${(await readSite()).phone}`, type: "ContactPage" };
  if (section === "spasibo") return { name: t(language).enquiries.title, description: t(language).enquiries.received, noindex: true };
  if (section === "izbrannoe") return { name: copy.favorites, description: copy.favorites, noindex: true };
  if (section === "prodazha-yacht" || section === "sudovladeltsam") {
    const p = t(language).pages[section];
    return { name: p.title, description: p.description };
  }
  if (language !== "ru") return;
  if (Object.hasOwn(supplementary, section)) {
    const p = supplementary[section as keyof typeof supplementary];
    return { name: p.title, description: p.description, singleLanguage: true };
  }
  if (Object.hasOwn(documents, section)) return { name: documents[section], description: documentPreviews[section], noindex: true, singleLanguage: true };
});

export type PageLink = { address: string; name: string; noindex?: boolean; redirected?: boolean; draft?: boolean };
export const pageDirectory = cache(async (): Promise<PageLink[]> => {
  const [boats, partners, media, sections, home] = await Promise.all([
    vesselRows(), partnerRows(), readMediaSettings(),
    Promise.all((Object.keys(editorial) as EditorialSection[]).map(async key => [key, await editorialRows(key)] as const)),
    readSite(),
  ]);
  const pages: PageLink[] = [];
  for (const language of languages) {
    const copy = t(language).common;
    const add = (path: string, name: string, noindex = false, draft = false) => pages.push({ address: localized(language, path), name, noindex, draft });
    add("/", language === "ru" ? home.heroTitle.join(" ") : (await homeHero(language)).title);
    add("/contacts", copy.contact); add("/izbrannoe", copy.favorites, true); add("/spasibo", t(language).enquiries.title, true);
    for (const section of Object.keys(fleetSections)) if (isFleetSection(section)) {
      const count = boats.filter(boat => boat.section === section && boat.published && vesselShownIn(boat, language)).length;
      const pages = Math.max(1, Math.ceil(count / defaultFleetPageSize));
      for (let page = 1; page <= pages; page++) add(fleetPagePath(section, page), fleetSectionCopy(section, language, page).title);
    }
    for (const boat of boats) if (vesselShownIn(boat, language)) add(boat.href, vesselName(boat, language), false, !boat.published);
    for (const [section, entries] of sections) {
      add("/" + section, editorial[section].title[language]);
      if (section === "cruises") for (const [key, title] of Object.entries(cruiseGroups)) add("/cruises/" + key, title[language]);
      for (const entry of entries) if (programShownIn(entry, language)) add("/" + section + "/" + entry.slug, entry.name[language], false, !entry.published);
    }
    for (const partner of partners) add("/catering/partners/" + partner.slug, partner.name, false, !partner.published);
  }
  for (const [slug, p] of Object.entries(supplementary)) {
    if (slug === "news") continue;
    if (slug !== "prodazha-yacht" && slug !== "sudovladeltsam") {
      pages.push({ address: "/" + slug, name: p.title });
      continue;
    }
    for (const language of languages) pages.push({ address: localized(language, "/" + slug), name: t(language).pages[slug].title });
  }
  for (const item of (await saleRows()).filter(row => salePage(row)))
    for (const language of languages) if (saleShownIn(item, language))
      pages.push({ address: localized(language, item.href), name: saleText(item, language).name, draft: !item.published });
  for (const [slug, name] of Object.entries(documents)) pages.push({ address: "/" + slug, name, noindex: true, redirected: Boolean(media.documents?.[slug]) });
  const articles = await newsRows();
  for (const language of languages) {
    const copy = newsText[language];
    pages.push({ address: localized(language, "/news"), name: copy.title });
    for (const { value } of articles) {
      const article = newsEdition(value, language);
      if (article?.title) pages.push({ address: articlePath(value.slug, language), name: article.title, draft: !isPublishedNews(article) });
    }
    for (const key of newsRubrics(await publishedNews(language))) pages.push({ address: localized(language, "/news/category/" + key), name: copy.categories[key] });
  }
  return pages;
});
