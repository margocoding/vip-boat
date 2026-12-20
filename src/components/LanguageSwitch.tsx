"use client";

import { usePathname } from "next/navigation";
import { languageCookie, languageDestination, languages, localized, pagePath, type Language } from "@/data/locale";
import { t } from "@/i18n/messages";

export function rememberLanguage(language: Language) {
  document.cookie = `${languageCookie}=${language}; path=/; max-age=31536000; samesite=lax`;
}

export function LanguageSwitch({ language }: { language: Language }) {
  const path = usePathname() || localized(language);
  return (
    <nav className="locale-switch" aria-label={t(language).common.language}>
      {languages.map(item => {
        const tag = item === "zh" ? "zh-Hans" : item;
        const destination = languageDestination(path, language, item);
        const samePage = destination === localized(item, pagePath(path, language));
        return (
          <a key={item} href={destination} hrefLang={tag} lang={tag}
            aria-label={`${item.toUpperCase()} · ${t(language).languageNames[item]}`} aria-current={item === language ? "true" : undefined}
            onClick={event => {
              rememberLanguage(item);
              if (item === language || !samePage || !(location.search || location.hash)) return;
              event.preventDefault();
              location.assign(destination + location.search + location.hash);
            }}>
            {item.toUpperCase()}
          </a>
        );
      })}
    </nav>
  );
}
