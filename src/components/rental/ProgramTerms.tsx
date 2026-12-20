import type { EditorialCard } from "@/data/editorial";
import type { Language } from "@/data/locale";
import { rub } from "@/lib/img";
import { t } from "@/i18n/messages";

export function ProgramTerms({ item, language }: { item: EditorialCard; language: Language }) {
  const { capacity, priceFrom, priceOld } = item;
  const labels = t(language).ui.programTerms;
  return <>
    {capacity ? <p>{labels.capacity} · {capacity}</p> : null}
    {priceFrom ? <p>{priceOld && priceOld > priceFrom ? <><del>{rub(priceOld)}</del>{" "}</> : null}{labels.from} {rub(priceFrom)}</p> : null}
  </>;
}
