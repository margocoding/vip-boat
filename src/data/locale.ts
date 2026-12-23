export const languages = ["ru", "en", "zh"] as const;
export type Language = typeof languages[number];
export const locales = { ru: "ru-RU", en: "en-GB", zh: "zh-CN" } as const;

export function isLanguage(value: string): value is Language {
  return (languages as readonly string[]).includes(value);
}
export function localized(language: Language, path = "/") {
  return language === "ru" ? path : `/${language}${path === "/" ? "" : path}`;
}

const translatedSections = new Set([
  "arenda-yachty", "arenda-catera", "arenda-teplohoda", "arenda-parusnyh-yacht", "routes", "catering", "events", "cruises", "contacts", "izbrannoe", "spasibo",
  "prodazha-yacht", "sudovladeltsam", "news",
]);

export const languageCookie = "vip-language";

export function languageOfPath(pathname: string): Language {
  const first = pathname.split("/")[1];
  return first === "en" || first === "zh" ? first : "ru";
}

export function pagePath(pathname: string, current: Language) {
  return current === "ru" ? pathname : pathname.slice(current.length + 1) || "/";
}

export function languageDestination(pathname: string, current: Language, target: Language) {
  if (current === target) return pathname;
  const path = pagePath(pathname, current);
  const section = path.split("/")[1];
  return localized(target, path === "/" || translatedSections.has(section) ? path : "/");
}
