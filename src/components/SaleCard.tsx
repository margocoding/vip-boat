import Link from "next/link";
import { localized, type Language } from "@/data/locale";
import type { SaleListing } from "@/data/site";
import { saleText } from "@/lib/content";
import { BoatCardMedia } from "./rental/BoatCardMedia";

export function SaleCard({ item, language = "ru" }: { item: SaleListing & { slug: string }; language?: Language }) {
  const text = saleText(item, language);
  const assets = [...new Set([...(item.photos ?? []), item.image].filter(Boolean))];
  const href = item.href.startsWith("/") ? localized(language, item.href) : item.href;
  return <article className="card fleet-card" data-vessel={item.slug}>
    <div className="card__media relative block overflow-hidden bg-sand pt-[75%]">
      <BoatCardMedia href={href} name={text.name} label={"Фотографии · " + text.name} language={language}
        assets={assets} priority={false} />
    </div>
    <Link href={href} prefetch={false} className="card__body pt-4 pb-0 px-0 wrap-anywhere">
      <h3>{text.name}</h3>
      <p>{text.meta}</p>
      {text.description && <p className="line-clamp-3">{text.description}</p>}
      <p className="card__price">{text.price}</p>
    </Link>
  </article>;
}
