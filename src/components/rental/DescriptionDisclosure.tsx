"use client";

import { useRef, type ReactNode } from "react";
import type { Language } from "@/data/locale";
import { t } from "@/i18n/messages";

export function DescriptionDisclosure({ children, language = "ru" }: { children: ReactNode; language?: Language }) {
  const [more, less] = t(language).ui.descriptionDisclosure;
  const summary = useRef<HTMLElement>(null);
  const closing = useRef(false);
  return <details className="description-disclosure" onToggle={event => {
    if (event.currentTarget.open || !closing.current) return;
    closing.current = false;
    requestAnimationFrame(() => {
      const control = summary.current;
      if (!control) return;
      const bounds = control.getBoundingClientRect();
      const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      if (bounds.top < Math.max(0, header) || bounds.bottom > window.innerHeight)
        control.scrollIntoView({ block: "center", behavior: "instant" });
    });
  }}>
    <summary ref={summary} onClick={event => { closing.current = Boolean(event.currentTarget.closest("details")?.open); }}>
      <span className="description-disclosure__more">{more}</span>
      <span className="description-disclosure__less">{less}</span>
      <span aria-hidden="true" className="description-disclosure__chevron" />
    </summary>
    <div>{children}</div>
  </details>;
}
