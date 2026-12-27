"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Language } from "@/data/locale";
import { t } from "@/i18n/messages";

export function VirtualTour({ url, name, language, preview, showModel, caption, desktopUrl, desktopArchiveUrl }: {
  url: string; name: string; language: Language; preview?: ReactNode; showModel?: boolean; caption?: string;
  desktopUrl?: string; desktopArchiveUrl?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const historyEntry = useRef(false);
  const [open, setOpen] = useState(false);
  const text = t(language).ui.virtualTour;
  const viewerUrl = url.startsWith("/tour-assets/") ? url + (url.includes("?") ? "&" : "?") + "cors=1" : url;
  const externalTour = /^https:\/\/3dmytour\.ru\//i.test(url);
  useEffect(() => {
    function onBack() {
      if (historyEntry.current) {
        historyEntry.current = false;
        dialog.current?.close();
      }
    }
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  return (
    <>
      <button type="button" className="vessel-gallery__tile vessel-gallery__tour" aria-haspopup="dialog" aria-controls="vessel-tour" onClick={() => {
        dialog.current?.showModal();
        window.history.pushState({ ...window.history.state, vesselTour: true }, "", window.location.href);
        historyEntry.current = true;
        setOpen(true);
      }}>
        {preview}
        <span><strong>3D</strong>{" "}{caption ?? text.caption}{showModel && " · " + name}</span>
      </button>
      <dialog ref={dialog} className="vessel-tour" id="vessel-tour" aria-label={text.open + " · " + name}
        onClose={() => {
          setOpen(false);
          if (historyEntry.current) {
            historyEntry.current = false;
            window.history.back();
          }
        }}>
        <div className="estimate-drawer__top sticky top-0 z-4 flex justify-between items-center gap-2 py-[9px] px-4 border-b border-b-rule bg-paper text-ink">
          <span>{text.open} · {name}</span>
          <button className="dialog-close" type="button" aria-label={t(language).common.close} onClick={() => dialog.current?.close()} />
        </div>
        {open && <iframe src={viewerUrl} title={text.open + " · " + name} allowFullScreen sandbox={"allow-scripts allow-forms allow-pointer-lock allow-orientation-lock" + (externalTour ? " allow-same-origin" : "")} referrerPolicy="no-referrer" />}
        <a href={viewerUrl} className="plain-link" target="_blank" rel="noreferrer">{text.external} ↗</a>
        {desktopUrl && <a href={desktopUrl} className="plain-link" download>{text.desktop} ↓</a>}
        {desktopArchiveUrl && <a href={desktopArchiveUrl} className="plain-link" download>{text.desktopArchive} ↓</a>}
      </dialog>
    </>
  );
}
