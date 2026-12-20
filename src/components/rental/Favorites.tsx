"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { localized, type Language } from "@/data/locale";
import { t } from "@/i18n/messages";

const key = "vipboat:favorites";
const change = "vipboat:favorites-change";
const initial = () => "[]";

function snapshot() {
  try { return localStorage.getItem(key) ?? initial(); } catch { return initial(); }
}
function subscribe(listener: () => void) {
  window.addEventListener(change, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(change, listener);
    window.removeEventListener("storage", listener);
  };
}
function useFavorites() {
  const values = useSyncExternalStore(subscribe, snapshot, initial);
  try {
    const saved: unknown = JSON.parse(values);
    return Array.isArray(saved) ? saved.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

export function FavoriteButton({ href, language }: { href: string; language: Language }) {
  const saved = useFavorites();
  const copy = t(language).ui.favorites;
  const active = saved.includes(href);
  return (
    <button className="btn btn--ghost btn--sm" type="button" aria-pressed={active} onClick={() => {
      try {
        localStorage.setItem(key, JSON.stringify(active ? saved.filter(value => value !== href) : [...saved, href]));
        window.dispatchEvent(new Event(change));
      } catch {
      }
    }}>{active ? copy.saved : copy.save}</button>
  );
}

export function FavoritesList({ vessels, language }: { vessels: { href: string; name: string }[]; language: Language }) {
  const saved = useFavorites();
  const copy = t(language).ui.favorites;
  const visible = vessels.filter(vessel => saved.includes(vessel.href));
  return visible.length ? (
    <ul className="saved-vessels max-w-[750px] grid gap-2">
      {visible.map(vessel => <li key={vessel.href}>
        <Link href={localized(language, vessel.href)}>{vessel.name} →</Link>
        <FavoriteButton href={vessel.href} language={language} />
      </li>)}
    </ul>
  ) : (
    <div><p>{copy.empty}</p><Link className="link-arrow" href={localized(language, "/arenda-yachty")}>{copy.fleet} →</Link></div>
  );
}
