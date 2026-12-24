"use client";

import { Children, useEffect, useState } from "react";
import type { Language } from "@/data/locale";
import { newsText } from "@/i18n/news";
import type { NewsCategory } from "@/data/news";

const historyKey = "rentmarine.news.read";
type Visit = { slug: string; categories: NewsCategory[] };
function readHistory(): Visit[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(historyKey) || "[]");
    return Array.isArray(data) ? data.filter(row => row && typeof row.slug === "string" && Array.isArray(row.categories)).slice(0, 60) : [];
  } catch { return []; }
}

export function NewsTicker({ children, language }: { children: React.ReactNode; language: Language }) {
  const copy = newsText[language];
  const [paused, setPaused] = useState(false);
  return <div className="group/ticker mt-3 flex min-h-11 items-center gap-3 overflow-hidden bg-news-tint text-ink text-[13px] leading-normal [text-size-adjust:100%] [-webkit-text-size-adjust:100%]" data-paused={paused} data-news-ticker>
    <button type="button" className="grid size-11 shrink-0 place-items-center border-0 bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-3"
      onClick={() => setPaused(!paused)} aria-label={paused ? copy.startTicker : copy.stopTicker}>{paused ? "▶" : "Ⅱ"}</button>
    <span className="shrink-0 text-[11px] font-extrabold tracking-[.13em] uppercase max-[420px]:hidden">{copy.fresh}</span>
    <div className="group/ticker-window min-w-0 flex-1 overflow-hidden focus-within:overflow-x-auto group-data-[paused=true]/ticker:overflow-x-auto motion-reduce:overflow-x-auto" data-news-ticker-window>
      {children}
    </div>
  </div>;
}

export function NewsFeature({ children, language }: { children: React.ReactNode; language: Language }) {
  const copy = newsText[language];
  const slides = Children.toArray(children);
  const [selected, setSelected] = useState(0);
  const current = Math.min(selected, Math.max(0, slides.length - 1));
  return <section className="min-w-0 border border-rule px-4 pt-3 pb-4 tablet:px-3" aria-labelledby="news-feature-title">
    <div className="mb-4 flex min-h-10 items-center justify-between gap-3 border-b border-rule">
      <h2 className="font-display text-[27px] leading-none font-normal max-[420px]:text-[23px]" id="news-feature-title">{copy.highlights}</h2>
      {slides.length > 1 && <div className="flex items-center gap-1">
        <button type="button" className="grid size-9 place-items-center border border-rule bg-transparent text-xl hover:bg-news-tint" aria-label={copy.previousSlide}
          onClick={() => setSelected((current + slides.length - 1) % slides.length)}>‹</button>
        <button type="button" className="grid size-9 place-items-center border border-rule bg-transparent text-xl hover:bg-news-tint" aria-label={copy.nextSlide}
          onClick={() => setSelected((current + 1) % slides.length)}>›</button>
        <span className="sr-only" aria-live="polite">{copy.slide(current + 1, slides.length)}</span>
      </div>}
    </div>
    {slides.map((slide, index) => <div key={index} hidden={index !== current}>{slide}</div>)}
  </section>;
}

export function NewsRecommendations({ slug, categories, slugs, children }: Visit & { slugs: string[]; children: React.ReactNode }) {
  const [order, setOrder] = useState<string[]>([]);
  useEffect(() => {
    const history = readHistory().filter(row => row.slug !== slug);
    setOrder(history.map(row => row.slug));
    try { localStorage.setItem(historyKey, JSON.stringify([{ slug, categories }, ...history].slice(0, 60))); }
    catch { /* The recommendations still work without storage. */ }
  }, [slug, categories]);
  const cards = Children.toArray(children).map((child, index) => ({ child, read: order.includes(slugs[index]) }));
  cards.sort((left, right) => Number(left.read) - Number(right.read));
  return <div className="grid grid-cols-3 gap-x-5 gap-y-7.5 max-[820px]:grid-cols-2 max-[600px]:grid-cols-1">{cards.map(card => card.child)}</div>;
}

export function NewsShare({ language }: { language: Language }) {
  const copy = newsText[language];
  const [copied, setCopied] = useState("");
  return <button type="button" className="ml-auto border border-rule bg-transparent px-[13px] py-2.5 max-[600px]:ml-0" onClick={async () => {
    try {
      if (navigator.share) await navigator.share({ title: document.title, url: location.href });
      else { await navigator.clipboard.writeText(location.href); setCopied(copy.copied); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setCopied(copy.shareFallback);
    }
  }}>{copy.share} <span className="empty:hidden" role="status">{copied}</span></button>;
}
