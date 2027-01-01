"use client";

import { useState } from "react";
import type { Language } from "@/data/locale";
import { t } from "@/i18n/messages";
import { ExternalMedia } from "../ExternalMedia";
import { Photo } from "../Photo";

export function RouteMedia({ video, image, cover, href, coverHref, isMap, name, language, priority }: {
  video?: string; image: string; cover: string; href: string; coverHref: string; isMap: boolean; name: string; language: Language; priority: boolean;
}) {
  const [choice, setChoice] = useState<"video" | "photo" | "map">(video ? "video" : "photo");
  const labels = t(language).ui.routeMedia;
  const showingVideo = Boolean(video && choice === "video");
  const showingMap = isMap && choice === "map";
  const imageLabel = showingMap ? labels.map : labels.photo;
  const sizes = "(max-width: 860px) 90vw, 55vw";
  return <div className="route-media min-w-0">
    <div className="route-media__frame aspect-video bg-[#e6eceb]" data-map={showingMap || undefined}>
      {video && showingVideo ? <ExternalMedia src={video} title={labels.video + " · " + name} language={language}
        poster={<Photo src={cover} label={name} sizes={sizes} priority={priority} />} />
        : <a href={showingMap ? href : coverHref} target="_blank" rel="noreferrer" aria-label={labels.open + " · " + name}>
          <Photo src={showingMap ? image : cover} label={imageLabel + " · " + name} sizes={sizes} priority={priority} />
        </a>}
    </div>
    {(video || isMap) && <div className="route-media__choices flex flex-wrap border-b border-b-rule bg-paper" role="group" aria-label={name}>
      {video && <button type="button" aria-pressed={showingVideo} onClick={() => setChoice("video")}>{labels.video}</button>}
      {(!video || !isMap) && <button type="button" aria-pressed={choice === "photo"} onClick={() => setChoice("photo")}>{labels.photo}</button>}
      {isMap && <button type="button" aria-pressed={showingMap} onClick={() => setChoice("map")}>{labels.map}</button>}
    </div>}
  </div>;
}
