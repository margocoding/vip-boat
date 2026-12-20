"use client";

import { useState } from "react";
import type { Language } from "@/data/locale";
import { t } from "@/i18n/messages";
import { ExternalMedia } from "../ExternalMedia";
import { Photo } from "../Photo";

export function RouteMedia({ video, image, cover, href, isMap, name, language, priority }: {
  video?: string; image: string; cover: string; href: string; isMap: boolean; name: string; language: Language; priority: boolean;
}) {
  const [showImage, setShowImage] = useState(false);
  const labels = t(language).ui.routeMedia;
  const imageLabel = isMap ? labels.map : labels.photo;
  const sizes = "(max-width: 860px) 90vw, 55vw";
  return <div className="route-media min-w-0">
    <div className="route-media__frame aspect-video bg-[#e6eceb]">
      {video && !showImage ? <ExternalMedia src={video} title={labels.video + " · " + name} language={language}
        poster={<Photo src={cover} label={name} sizes={sizes} priority={priority} />} />
        : <a href={href} target="_blank" rel="noreferrer" aria-label={labels.open + " · " + name}>
          <Photo src={image} label={imageLabel + " · " + name} sizes={sizes} priority={priority} />
        </a>}
    </div>
    {video && <div className="route-media__choices flex flex-wrap border-b border-b-rule bg-paper" role="group" aria-label={name}>
      <button type="button" aria-pressed={!showImage} onClick={() => setShowImage(false)}>{labels.video}</button>
      <button type="button" aria-pressed={showImage} onClick={() => setShowImage(true)}>{imageLabel}</button>
    </div>}
  </div>;
}
