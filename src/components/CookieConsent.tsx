"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Language } from "@/data/locale";
import { t } from "@/i18n/messages";

const storageKey = "vip-boat-cookie-consent-v1";
type CookieChoice = { necessary: true; optional: boolean; savedAt: string; version: 1 };

export function CookieConsent({ language }: { language: Language }) {
  const [choice, setChoice] = useState<CookieChoice | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const copy = t(language).ui.cookieConsent;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as CookieChoice;
        if (parsed.version === 1 && parsed.necessary === true && typeof parsed.optional === "boolean") {
          setChoice(parsed);
          return;
        }
      }
    } catch { /* Show the notice when local storage is unavailable or invalid. */ }
    setChoice(null);
  }, []);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("vipboat:open-cookie-settings", show);
    return () => window.removeEventListener("vipboat:open-cookie-settings", show);
  }, []);

  function save(optional: boolean) {
    const next: CookieChoice = { necessary: true, optional, savedAt: new Date().toISOString(), version: 1 };
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* The current choice still applies for this visit. */ }
    setChoice(next);
    setOpen(false);
  }

  if (choice && !open) return <button className="cookie-settings" type="button" onClick={() => setOpen(true)}>{copy.settings}</button>;
  if (choice === undefined) return null;

  return (
    <aside className="cookie-consent" role="dialog" aria-modal="false" aria-labelledby="cookie-consent-title">
      <div className="cookie-consent__copy">
        <h2 id="cookie-consent-title">{copy.title}</h2>
        <p>{copy.text}</p>
        <p className="cookie-consent__links">
          <Link href="/cookies">{copy.policy}</Link>
          <Link href="/privacy-policy">{copy.privacy}</Link>
        </p>
      </div>
      <div className="cookie-consent__actions">
        <button className="btn btn--ghost btn--sm" type="button" onClick={() => save(false)}>{copy.necessary}</button>
        <button className="btn btn--solid btn--sm" type="button" onClick={() => save(true)}>{copy.all}</button>
      </div>
    </aside>
  );
}
