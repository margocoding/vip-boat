import Link from "next/link";
import { localized, type Language } from "@/data/locale";
import { newsText } from "@/i18n/news";
import type { NewsArticle } from "@/data/news";
import type { FleetSection } from "@/data/rental";
import { fleetContent } from "@/lib/content";
import { BoatCard } from "@/components/rental/BoatCard";

const fleetKey = {
  "arenda-yachty": "yachts", "arenda-catera": "boats", "arenda-teplohoda": "ships", "arenda-parusnyh-yacht": "regattas",
} as const;

export async function NewsFleet({ article, headingId, group, label, language }: {
  article: NewsArticle; headingId: string; group?: string; label?: string; language: Language;
}) {
  const copy = newsText[language];
  const categories = article.categories;
  const primary: FleetSection = group === "ships" || group === "banquet" ? "arenda-teplohoda"
    : group === "boats" ? "arenda-catera" : group === "yachts" ? "arenda-yachty"
      : categories.includes("ships") ? "arenda-teplohoda" : categories.includes("boats") ? "arenda-catera"
        : categories.includes("regattas") ? "arenda-parusnyh-yacht" : "arenda-yachty";
  const mixed = group === "banquet" || (!group && primary === "arenda-teplohoda" && (categories.includes("catering") || categories.includes("yachts")));
  const sections: FleetSection[] = mixed ? [primary, "arenda-yachty"] : [primary];
  const lists = await Promise.all(sections.map(section => fleetContent(section, language)));
  const selection = lists.map(list => {
    const matches = list.filter(vessel => {
      if (group === "yachts") return vessel.tags?.includes("входят в каналы");
      if (group === "boats") return vessel.tags?.includes("боурайдер");
      if (group === "banquet") return vessel.configuration?.banquet;
      return true;
    });
    return matches.length ? matches : list;
  });
  const vessels = mixed ? [...selection[0].slice(0, 2), ...selection[1].slice(0, 1)] : selection[0].slice(0, 3);
  return <section className="mx-auto my-10 max-w-[1100px] border-y border-rule py-6" aria-labelledby={headingId}>
    <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
      <h2 className="scroll-mt-[calc(var(--header-h)+20px)] font-display text-[clamp(27px,4vw,42px)] leading-tight" id={headingId}>
        {label || (mixed ? copy.mixedFleet : copy.fleet[fleetKey[primary]][0])}
      </h2>
      <div className="flex flex-wrap gap-4 text-sm">
        {sections.map(section => <Link className="border-b border-current pb-0.5 text-brand-hover" href={localized(language, `/${section}`)} key={section}>{copy.fleet[fleetKey[section]][1]} →</Link>)}
      </div>
    </div>
    {vessels.length > 0 && <ul className="grid gap-5 min-[600px]:grid-cols-3">
      {vessels.map(vessel => <li className="min-w-0" key={vessel.slug}><BoatCard vessel={vessel} language={language} /></li>)}
    </ul>}
  </section>;
}
