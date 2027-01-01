import { cruiseGroup, cruiseGroups, isCruiseGroup } from "@/data/editorial";
import Link from "next/link";
import { type EditorialCard, type EditorialSection } from "@/data/editorial";
import { localized, type Language } from "@/data/locale";
import { readMediaSettings, editorialContent } from "@/lib/content";
import { descriptionTeaser, isLongDescription } from "@/lib/editorial-copy";
import { EnquireButton } from "../EnquireButton";
import { ExternalMedia } from "../ExternalMedia";
import { MediaCarousel } from "../MediaCarousel";
import { Photo } from "../Photo";
import { CateringPartners } from "./CateringPartners";
import { InteriorHeading } from "./InteriorHeading";
import { CruiseDetail, cruiseMaterials } from "./CruiseDetail";
import { RouteMedia } from "./RouteMedia";
import { fullSizePhoto, photoKey } from "@/lib/media";
import { CatalogDetails } from "./CatalogDetails";
import { ProgramTerms } from "./ProgramTerms";
import { t } from "@/i18n/messages";

export async function EditorialPage({ section, language, slug }: { section: EditorialSection; language: Language; slug?: string }) {
  const collection = await editorialContent(section, language);
  const labels = t(language).ui.editorialPage;
  const nav = t(language).common;
  const group = section === "cruises" && isCruiseGroup(slug) ? slug : undefined;
  const visible = group ? collection.items.filter(item => cruiseGroup(item) === group) : collection.items;
  const selected = collection.items.find(item => item.slug === slug);
  const cruise = section === "cruises" ? await readMediaSettings() : undefined;
  if (selected && section === "cruises") return <CruiseDetail item={selected} language={language}
    sectionName={collection.title[language]} media={cruiseMaterials(selected, cruise)} />;
  function cruiseCarousel(item: EditorialCard) {
    if (!cruise) return null;
    const media = cruiseMaterials(item, cruise);
    if (media.images.length === 1 && !media.video) return null;
    const frames = media.images.map(asset => <Photo key={asset} src={asset} label={item.name[language]} sizes="(max-width: 860px) 94vw, 56vw" />);
    if (media.video) frames.push(<ExternalMedia key="video" src={media.video} title={item.name[language]} language={language}
      poster={<Photo src={item.image} sizes="(max-width: 860px) 94vw, 56vw" />} />);
    return <MediaCarousel frames={frames} label={item.name[language]} language={language} autoplay className="editorial-carousel" />;
  }
  const path = localized(language, `/${section}`);
  function routeMedia(item: EditorialCard, priority = false) {
    const image = item.routeMap || item.image;
    return <RouteMedia video={item.video} name={item.name[language]} language={language} priority={priority}
      image={image} cover={item.image} coverHref={fullSizePhoto(item.image)} isMap={Boolean(item.routeMap)} href={fullSizePhoto(image)} />;
  }
  const fleet = localized(language, section === "catering" || section === "events" ? "/arenda-teplohoda" : "/arenda-yachty");
  const hasRouteMedia = section === "routes" && Boolean(selected?.video || selected?.routeMap);
  const seen = new Set<string>();
  if (section === "routes" && selected?.routeMap && photoKey(selected.routeMap) !== photoKey(selected.image)) {
    seen.add(photoKey(selected.routeMap));
  }
  const assets = selected ? [selected.image, ...(selected.photos ?? [])].filter(asset => {
    const key = photoKey(asset);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }) : [];
  const gallery = selected && assets.length > 1 && <MediaCarousel frames={assets.map((asset, i) =>
    <Photo key={asset} src={asset} label={selected.name[language]} sizes="(max-width: 860px) 94vw, 60vw" priority={!hasRouteMedia && i === 0} />)}
    label={selected.name[language]} language={language} autoplay={section === "catering"} className="editorial-carousel" />;
  return (
    <>
      <InteriorHeading
        title={group ? cruiseGroups[group][language] : selected?.name[language] ?? collection.title[language]}
        subtitle={selected ? undefined : collection.description[language]}
        parent={selected || group ? { href: path, label: collection.title[language] } : undefined}
        home={{ href: localized(language), label: nav.home }}
      />
      <div className="interior-content editorial">
        {!selected && section === "cruises" && <nav className="mb-8 flex flex-wrap gap-3">
          {Object.entries({ all: collection.title, ...cruiseGroups }).map(([key, title]) =>
            <Link key={key} href={key === "all" ? path : path + "/" + key} aria-current={(group ?? "all") === key ? "page" : undefined}
              className="border border-rule px-4 py-3 aria-[current=page]:bg-[#174450] aria-[current=page]:text-white">{title[language]}</Link>)}
        </nav>}
        {!selected && section === "routes" && <figure className="mb-10 overflow-hidden bg-[#e6eceb] shadow-[0_12px_35px_rgba(27,56,59,0.12)]">
          <img src="/media/rentmarine-routes-illustration.webp" alt={language === "ru" ? "Иллюстрация прогулки на яхте по Петербургу" : language === "zh" ? "圣彼得堡游艇之旅插图" : "Illustration of a yacht trip in St Petersburg"} className="block aspect-[21/9] w-full object-cover" />
        </figure>}
        {selected ? (
          <article className="editorial-feature" data-long-copy={isLongDescription(selected.description[language], language) || undefined}>
            {hasRouteMedia ? routeMedia(selected, true)
              : gallery || <Photo src={selected.image} label={selected.name[language]} sizes="(max-width: 860px) 94vw, 60vw" priority />}
            <div className="editorial-feature__body">
              {selected.duration && <p className="kicker">{selected.duration[language]}</p>}
              <p className="editorial-description">{selected.description[language]}</p>
              <ProgramTerms item={selected} language={language} />
              <div className="editorial-actions">
                {selected.menu && <a className="plain-link" href={selected.menu} download>{labels.menu} ↓</a>}
                <EnquireButton note={selected.name[language]}>{labels.format}</EnquireButton>
                <Link href={fleet} className="link-arrow">{labels.choose} →</Link>
              </div>
            </div>
          </article>
        ) : (
          <ul className="editorial-list">
            {visible.map((item, index) => (
              <li key={item.slug}>
                <article className={section === "routes" ? "editorial-feature editorial-feature--route-card" : "editorial-feature"}>
                  {(section === "routes" && (item.video || item.routeMap) && routeMedia(item, index === 0)) || cruiseCarousel(item) || <Link href={`${path}/${item.slug}`} aria-label={item.name[language]}>
                    <Photo src={item.image} sizes="(max-width: 860px) 94vw, 58vw" />
                  </Link>}
                  <div className="editorial-feature__body">
                    {item.duration && <p className="kicker">{item.duration[language]}</p>}
                    <h2>{item.name[language]}</h2>
                    <p>{descriptionTeaser(item.description[language], language)}</p>
                    <div className="editorial-actions">
                      <Link href={`${path}/${item.slug}`} className="link-arrow">{labels.details} →</Link>
                      {item.menu && <a className="plain-link" href={item.menu} download>{labels.menu} ↓</a>}
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
        {hasRouteMedia && gallery}
        {selected && <CatalogDetails item={selected} language={language} />}
        {selected?.video && section !== "routes" && <div className="vessel-video__player"><ExternalMedia src={selected.video} title={selected.name[language]} language={language}
          poster={<Photo src={selected.image} label={selected.name[language]} sizes="(max-width: 860px) 94vw, 960px" />} /></div>}
        {section === "catering" && !selected && <CateringPartners language={language} />}
      </div>
    </>
  );
}
