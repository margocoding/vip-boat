import type { Language } from "../data/locale.ts";

export function cruiseTeaser(description: string, language: Language) {
  const text = description.trim().replace(/\s+/gu, " ");
  const limit = language === "zh" ? 80 : 160;
  if (text.length <= limit) return text;

  // По возможности заканчиваем анонс целым предложением.
  let end = 0;
  for (const sentence of new Intl.Segmenter(language, { granularity: "sentence" }).segment(text)) {
    const next = sentence.index + sentence.segment.trimEnd().length;
    if (next > limit) break;
    end = next;
  }
  if (end >= limit / 2) return text.slice(0, end);

  // Для текста без пробелов сохраняем целые символы, включая составные эмодзи.
  const words = new Intl.Segmenter(language, { granularity: "word" }).segment(text);
  const boundary = words.containing(limit - 1)!.index;
  const cut = boundary >= limit / 2 ? boundary : new Intl.Segmenter(language).segment(text).containing(limit - 1)!.index;
  return text.slice(0, cut).replace(/[\s,;:，；：–—-]+$/u, "") + "…";
}
