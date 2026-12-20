"use client";

import { useState } from "react";
import type { Language } from "@/data/locale";
import { t } from "@/i18n/messages";
import { pierFilm, pierFilmSource } from "@/data/showcase";
import { ExternalMedia } from "../ExternalMedia";
import { Photo } from "../Photo";

export function PierMap({ pier, video, language, title }: { pier?: { name: string; lat?: number; lon?: number }; video?: string; language: Language; title?: string }) {
  const [open, setOpen] = useState(false);
  const labels = t(language).ui.pierMap;
  const coordinate = pier?.lon !== undefined && pier.lat !== undefined ? pier.lon + "," + pier.lat : "";
  const query = new URLSearchParams({ ll: coordinate, z: "16", pt: coordinate + ",pm2rdm" });
  return (
    <section className="vessel-pier bg-sand">
      <h2>{title ?? labels.title}</h2>
      <p>{pier?.name || labels.unknown}</p>
      {coordinate && pier && (open ? <iframe title={(title ?? labels.title) + " · " + pier.name} src={"https://yandex.ru/map-widget/v1/?" + query} loading="lazy" /> :
        <button className="btn btn--ghost btn--sm" type="button" onClick={() => setOpen(true)}>{labels.show}</button>)}
      {video && <div className="pier-film mt-5 border-t border-t-rule pt-4">
        <h3>{labels.film}</h3>
        <div className="pier-film__player aspect-video"><ExternalMedia src={video} title={labels.film} language={language}
          poster={video === pierFilm && <Photo src="/media/showcase/petrovskaya-marina.webp" sizes="(max-width: 860px) 90vw, 32vw" />} /></div>
        {video === pierFilm && <p className="media-credit">{labels.club}. <a href={pierFilmSource} target="_blank" rel="noreferrer">{labels.source} ↗</a></p>}
      </div>}
    </section>
  );
}
