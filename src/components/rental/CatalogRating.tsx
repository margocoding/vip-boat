import type { Language } from "@/data/locale";
import { t } from "@/i18n/messages";

export function CatalogRating({ value, language }: { value?: number | null; language: Language }) {
  if (!value) return null;
  const label = t(language).ui.catalogRating + " · " + value + "/5";
  return <span className="fleet-rating whitespace-nowrap" role="img" aria-label={label} title={label}>★ {value}/5</span>;
}
