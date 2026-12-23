import { vesselRows } from "@/lib/content";
import { origin } from "@/lib/seo-pages";
import { fleetSections } from "@/data/rental";

export const dynamic = "force-dynamic";

const xml = (value: string) => value.replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
}[character]!));

export async function GET() {
  const vessels = (await vesselRows()).filter(vessel => vessel.published && vessel.price > 0);
  const categories = Object.keys(fleetSections) as (keyof typeof fleetSections)[];
  const categoryIds = new Map(categories.map((section, index) => [section, index + 1]));
  const offers = vessels.map(vessel => `
      <offer id="${xml(vessel.slug)}" available="true">
        <name>${xml(vessel.name)}</name>
        <url>${xml(new URL(vessel.href, origin).href)}</url>
        <price>${vessel.price}</price>
        <currencyId>RUB</currencyId>
        <categoryId>${categoryIds.get(vessel.section)}</categoryId>
        <description>${xml(`Аренда судна с капитаном в Санкт-Петербурге. Вместимость — до ${vessel.capacity} гостей. Цена указана за час; доступность и итоговую стоимость подтвердит менеджер.`)}</description>
      </offer>`).join("");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<yml_catalog date="${new Date().toISOString().replace("T", " ").slice(0, 19)}">
  <shop>
    <name>Rentmarine</name>
    <company>Rentmarine — аренда яхт, катеров и теплоходов в Санкт-Петербурге</company>
    <url>${xml(origin.href)}</url>
    <currencies><currency id="RUB" rate="1"/></currencies>
    <categories>${categories.map((section, index) => `<category id="${index + 1}">${xml(fleetSections[section].title)}</category>`).join("")}</categories>
    <offers>${offers}
    </offers>
  </shop>
</yml_catalog>`;

  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=300" } });
}
