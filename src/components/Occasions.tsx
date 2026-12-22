import Link from "next/link";
import { editorialContent, readLanding } from "@/lib/content";
import { extraNav } from "@/data/site";
import { Reveal } from "./Reveal";
import { EnquireButton } from "./EnquireButton";
import { localized, type Language } from "@/data/locale";
import { t } from "@/i18n/messages";
import { occasionPages } from "@/data/occasions";

export async function Occasions({ language = "ru" }: { language?: Language }) {
  const { occasions } = await readLanding(language);
  const russian = (await readLanding("ru")).occasions;
  const events = await editorialContent("events", language);
  const chips = russian.map((name, index) => {
    const page = occasionPages.find(item => item.name.ru === name);
    const event = events.items.find(item => page ? item.slug === page.slug : item.name.ru === name);
    return { name: language === "ru" ? name : event?.name[language] ?? occasions[index] ?? name, slug: event?.slug, hidden: Boolean(page && !event) };
  });
  const copy = t(language).home;
  return (
    <section id="events" className="build grid gap-columns bg-paper px-page">
      <Reveal>
        <h2 className="build__title font-display font-normal leading-[0.9] uppercase">
          {copy.occasionsTitle[0]}
          <br />
          {copy.occasionsTitle[1]}
        </h2>
      </Reveal>
      <Reveal delay={120} className="build__body">
        <p>{copy.occasionsText}</p>
        <ul className="chips flex flex-wrap gap-2.5 mb-5">
          {chips.filter(chip => !chip.hidden).map((chip, index) => (
            <li key={`${chip.name}-${index}`}>
              {chip.slug ? <Link href={localized(language, `/events/${chip.slug}`)}>{chip.name}</Link> : <span>{chip.name}</span>}
            </li>
          ))}
        </ul>
        <ul className="chips chips--links flex flex-wrap gap-2.5 mb-5">
          <li>
            <Link href={localized(language, "/events")}>{copy.events}</Link>
          </li>
          <li>
            <Link href={localized(language, "/cruises")}>{copy.cruises}</Link>
          </li>
          <li>
            <Link href={localized(language, "/catering")}>{copy.catering}</Link>
          </li>
          {(language === "ru" ? extraNav.slice(0, 1) : []).map((l) => (
            <li key={l.href}>
              <Link href={l.href}>{l.label}</Link>
            </li>
          ))}
        </ul>
        <div className="build__cta">
          <Link className="btn btn--ghost" href={localized(language, "/arenda-yachty")} prefetch={false}>{copy.viewCatalogue}</Link>
          <EnquireButton>{copy.pickVessel}</EnquireButton>
        </div>
      </Reveal>
    </section>
  );
}
