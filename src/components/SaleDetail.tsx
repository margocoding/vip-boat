import Link from "next/link";
import { Photo } from "@/components/Photo";
import { EnquireButton } from "@/components/EnquireButton";
import { VesselFacts } from "@/components/rental/VesselFacts";
import { VesselPlans } from "@/components/rental/VesselPlans";
import { VesselGallery, type VesselGalleryPhoto } from "@/components/rental/VesselGallery";
import { VirtualTour } from "@/components/rental/VirtualTour";
import { ExternalMedia } from "@/components/ExternalMedia";
import { description } from "@/components/rental/CatalogDetails";
import { localized, type Language } from "@/data/locale";
import type { SaleListing } from "@/data/site";
import { fullSizePhoto } from "@/lib/media";
import { saleText } from "@/lib/content";
import { saleMedia } from "@/lib/sale-media";
import { t } from "@/i18n/messages";

export function SaleDetail({ item, language }: { item: SaleListing & { slug: string }; language: Language }) {
  const copy = t(language);
  const labels = copy.saleDetail;
  const text = saleText(item, language);
  const { assets, interior, exterior } = saleMedia(item);
  const cover = assets[0];
  const tileSizes = "(max-width: 680px) 44vw, 18vw";
  const thumbnails = [...new Set([exterior.find(asset => asset !== cover), interior.find(asset => asset !== cover), ...assets.filter(asset => asset !== cover)].filter((asset): asset is string => Boolean(asset)))].slice(0, item.tourUrl ? 2 : 3);
  const photos: VesselGalleryPhoto[] = assets.map(asset => {
    const area = interior.includes(asset) ? "interior" : "exterior";
    return { asset, areas: [area], interiorRank: interior.indexOf(asset), frame: <Photo src={asset} label={copy.ui.boatDetail[area] + " · " + text.name} sizes="(max-width: 680px) 100vw, (max-width: 1152px) calc(100vw - 32px), 1120px" /> };
  });
  const previews = thumbnails.map(asset => ({ asset, area: interior.includes(asset) ? "interior" as const : "exterior" as const, image: <Photo src={asset} sizes={tileSizes} /> }));
  const planTitle = (plan: NonNullable<SaleListing["deckPlans"]>[number]) =>
    (language === "en" ? plan.titleEn : language === "zh" ? plan.titleZh : undefined)?.trim() || plan.title;
  const plans = (item.deckPlans ?? []).map(plan => ({ title: planTitle(plan), photo: <Photo src={plan.photo} label={planTitle(plan)} sizes="(max-width: 1066px) 90vw, 960px" />, href: fullSizePhoto(plan.photo) }));
  return <div className="interior-content vessel-detail sale-detail">
    <nav className="vessel-detail__trail flex flex-wrap gap-2 mb-3 text-muted text-[13px]" aria-label={copy.common.fleet}>
      <Link href={localized(language)}>{copy.common.home}</Link><span aria-hidden="true">/</span>
      <Link href={localized(language, "/prodazha-yacht")}>{copy.pages["prodazha-yacht"].title}</Link>
    </nav>
    <VesselGallery name={text.name} language={language} photos={photos} previews={previews}
      cover={cover && <Photo src={cover} sizes="(max-width: 680px) calc(100vw - max(40px, 10vw)), 57vw" priority />}
      galleryPreview={assets.length > 0 && <Photo src={interior.at(-1) ?? assets.at(-1)!} sizes={tileSizes} />}
      tour={item.tourUrl && <VirtualTour url={item.tourUrl} name={text.name} language={language} desktopUrl={item.tourDesktopUrl} desktopArchiveUrl={item.tourDesktopArchiveUrl} preview={cover && <Photo src={interior[0] ?? cover} sizes={tileSizes} />} />}>
      <div className="vessel-panorama__info absolute z-2 pointer-events-none">
        <h1>{text.name}</h1>
        <div className="vessel-panorama__facts flex flex-wrap mt-2.5"><p>{text.meta}</p><p>{labels.price} <strong>{text.price}</strong></p></div>
      </div>
    </VesselGallery>
    <div className="vessel-actions flex items-center flex-wrap gap-2 pt-3.5 pb-4 px-0 border-b border-b-rule">
      <EnquireButton note={text.name}>{labels.ask}</EnquireButton>
    </div>
    <section className="catalog-details wrap-anywhere" lang={language}>
      <h2 className="vessel-section-title">{labels.about}</h2>
      {text.description && description(text.description, copy.details.illustration)}
      <VesselFacts specifications={text.specifications} amenities={[]} language={language} />
    </section>
    {plans.length > 0 && <VesselPlans plans={plans} language={language} />}
    {item.videoLink && <section className="vessel-video">
      <h2 className="vessel-section-title">{labels.video}</h2>
      <div className="vessel-video__player"><ExternalMedia src={item.videoLink} title={labels.video + " · " + text.name} language={language} poster={cover && <Photo src={cover} sizes="(max-width: 860px) 90vw, 55vw" />} /></div>
    </section>}
    <p><Link className="link-arrow" href={localized(language, "/prodazha-yacht")}>← {copy.pages["prodazha-yacht"].title}</Link></p>
  </div>;
}
