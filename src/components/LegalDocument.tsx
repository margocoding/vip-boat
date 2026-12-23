import Link from "next/link";
import { documents } from "@/data/editorial";
import { legalDocuments, legalRevisionDate } from "@/data/legal";
import { CookieConsent } from "./CookieConsent";

export function LegalDocument({ slug }: { slug: string }) {
  const sections = legalDocuments[slug];
  return (
    <article className="legal-document">
      <p className="legal-document__revision">Редакция от {legalRevisionDate}</p>
      <nav aria-label="Разделы документа" className="legal-document__contents">
        {sections.map((section, index) => <a key={section.heading} href={`#legal-${index + 1}`}>{section.heading}</a>)}
      </nav>
      {sections.map((section, index) => <section key={section.heading} id={`legal-${index + 1}`}>
        <h2>{section.heading}</h2>
        {section.text.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
        {slug === "cookies" && index === 3 && <CookieConsent language="ru" inline />}
      </section>)}
      <nav aria-label="Другие документы" className="legal-document__contents">
        {Object.entries(documents).filter(([key]) => key !== slug).map(([key, title]) => <Link key={key} href={`/${key}`}>{title}</Link>)}
      </nav>
    </article>
  );
}
