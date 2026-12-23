import Link from "next/link";
import type { Language } from "@/data/locale";
import { newsText } from "@/i18n/news";
import { newsDate } from "@/data/news";
import { commentRows } from "@/lib/news-comments";

export async function NewsComments({ slug, status, language }: { slug: string; language: Language; status?: string }) {
  const copy = newsText[language];
  const visible = (await commentRows(slug)).map(row => row.value).filter(row => row.approved);
  return <section className="max-w-[760px]" id="comments" aria-labelledby="news-comments-heading">
    <h2 className="mb-4.5 font-[Georgia,serif] text-[33px] leading-[1.1] font-normal" id="news-comments-heading">{copy.discussion}</h2>
    {visible.length > 0 && <ul>{visible.map(comment => <li className="border-b border-rule py-3" key={comment.id}>
      <strong>{comment.name}</strong> · <time dateTime={comment.createdAt}>{newsDate(comment.createdAt, language)}</time><p className="wrap-anywhere whitespace-pre-wrap">{comment.text}</p>
    </li>)}</ul>}
    {status === "pending" && <p role="status">{copy.pending}</p>}
    {status === "invalid" && <p role="alert">{copy.invalid}</p>}
    {status === "limited" && <p role="alert">{copy.limited}</p>}
    <form className="grid gap-2 [&_input]:border [&_input]:border-rule [&_input]:bg-news-tint [&_input]:p-2.5 [&_textarea]:border [&_textarea]:border-rule [&_textarea]:bg-news-tint [&_textarea]:p-2.5"
      method="post" action={`/api/news/${slug}/comments`}>
      <input type="hidden" name="language" value={language} />
      <label className="grid gap-2">{copy.nickname}<input name="name" autoComplete="nickname" required maxLength={70} /></label>
      <label className="grid gap-2">{copy.comment}<textarea name="text" rows={4} minLength={3} maxLength={1800} required /></label>
      <label hidden>{copy.website}<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <p>{copy.moderation} <Link href="/privacy-policy">{copy.privacy}</Link></p>
      <button className="justify-self-start border border-rule bg-news-tint p-2.5" type="submit">{copy.send}</button>
    </form>
  </section>;
}
