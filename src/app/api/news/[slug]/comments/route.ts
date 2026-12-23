import { articlePath } from "@/data/news";
import { isLanguage } from "@/data/locale";
import { sameOrigin } from "@/lib/admin-auth";
import { isPublishedNews, newsEdition, newsRecord } from "@/lib/news";
import { submitComment } from "@/lib/news-comments";
import { readUrlEncoded } from "@/lib/urlencoded";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const { slug } = await params;
  const [row, form] = await Promise.all([newsRecord(slug), readUrlEncoded(request, 24 * 1024)]);
  const requested = form?.get("language") ?? "";
  const language = isLanguage(requested) ? requested : "ru";
  const article = row && newsEdition(row.value, language);
  if (!article || !isPublishedNews(article)) return new Response(null, { status: 404 });
  const name = form?.get("name")?.trim() || "";
  const text = form?.get("text")?.trim() || "";
  let state = "invalid";
  if (form?.get("website")) state = "pending";
  else if (name.length >= 1 && name.length <= 70 && text.length >= 3 && text.length <= 1800) {
    state = await submitComment(slug, name, text) ? "pending" : "limited";
  }
  return new Response(null, { status: 303, headers: { Location: articlePath(slug, language) + "?comment=" + state + "#comments" } });
}
