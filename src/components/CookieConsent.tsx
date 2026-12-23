"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Language } from "@/data/locale";
import { t } from "@/i18n/messages";
import { cookieChoiceKey, cookieChoiceVersion, parseCookieChoice, type CookieChoice } from "@/lib/cookie-choice";

export function CookieConsent({ language, inline = false }: { language: Language; inline?: boolean }) {
  const pathname = usePathname();
  const [choice, setChoice] = useState<CookieChoice | null | undefined>(undefined);
  const [analytics, setAnalytics] = useState(false);
  const [saved, setSaved] = useState(false);
  const copy = t(language).ui.cookieConsent;

  useEffect(() => {
    try {
      const parsed = parseCookieChoice(localStorage.getItem(cookieChoiceKey));
      setChoice(parsed);
      setAnalytics(parsed?.analytics ?? false);
      return;
    } catch { /* Show the notice when local storage is unavailable or invalid. */ }
    setChoice(null);
  }, []);

  function save(allowed: boolean) {
    const next: CookieChoice = { necessary: true, analytics: allowed, savedAt: new Date().toISOString(), version: cookieChoiceVersion };
    try { localStorage.setItem(cookieChoiceKey, JSON.stringify(next)); } catch { /* The current choice still applies for this visit. */ }
    setAnalytics(allowed);
    setChoice(next);
    setSaved(true);
  }

  if (choice === undefined || (!inline && (choice || pathname === "/cookies"))) return null;

  return (
    <aside className={`cookie-consent ${inline ? "cookie-consent--inline" : "cookie-consent--notice"}`}
      role={inline ? undefined : "dialog"} aria-labelledby="cookie-consent-title">
      <div className="cookie-consent__copy">
        <h2 id="cookie-consent-title">{copy.title}</h2>
        <p>{copy.text}</p>
        {!inline && <p className="cookie-consent__links">
          <Link href="/cookies">{copy.policy}</Link>
          <Link href="/privacy-policy">{copy.privacy}</Link>
        </p>}
      </div>
      <label className="cookie-consent__option">
        <input type="checkbox" checked={analytics} onChange={event => {
          setAnalytics(event.target.checked);
          setSaved(false);
        }} />
        <span>{copy.analytics} <Link href="/analytics-consent" target="_blank" rel="noopener noreferrer">{copy.analyticsDocument}</Link></span>
      </label>
      <div className="cookie-consent__actions">
        <button className="btn btn--ghost btn--sm" type="button" onClick={() => save(false)}>{copy.necessary}</button>
        <button className="btn btn--solid btn--sm" type="button" onClick={() => save(analytics)}>{copy.save}</button>
      </div>
      {inline && <div role="status">{saved ? copy.saved : ""}</div>}
    </aside>
  );
}
