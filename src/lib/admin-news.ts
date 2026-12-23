import { z } from "zod";
import { articlePath, newsCategories, newsDate, newsSlug, type NewsArticle, type NewsTranslation } from "@/data/news";
import { isLanguage, languages, localized, type Language } from "@/data/locale";
import { site } from "@/data/site";
import { imagePicker } from "./admin-assets";
import { editorGroup, editorIndex, escape } from "./admin-layout";
import { isPublishedNews, newsEdition, newsKey, newsRecord, newsRows } from "./news";
import { newsImage } from "./media-urls";
import { articleText, cleanArticle } from "./news-html";
import { commentKey, commentRows, moderateComment } from "./news-comments";
import { Conflict, openStore, saveRecord } from "./store";
import { Problem, version } from "./management";

const root = "/admin?section=news";
const editionNames = { ru: "Русский", en: "English", zh: "简体中文" };
const emptyTranslation: NewsTranslation = { title: "", body: "", summary: "", author: "", imageAlt: "", published: false };
const selectedLanguage = (params: URLSearchParams) => {
  const value = params.get("lang") || "";
  return isLanguage(value) ? value : "ru";
};
function newsAdminPath(language: Language, options: Record<string, string> = {}) {
  const params = new URLSearchParams(options);
  if (language !== "ru") params.set("lang", language);
  return root + (params.size ? "&" + params : "");
}
function editionTabs(language: Language, options: Record<string, string>) {
  return `<nav class="calc-scopes flex flex-wrap gap-2 mb-4" aria-label="${options.id || options.new ? "Язык статьи" : "Язык журнала"}">${languages.map(item =>
    `<a href="${escape(newsAdminPath(item, options))}" lang="${item === "zh" ? "zh-Hans" : item}"${item === language ? ' aria-current="page"' : ""}>${editionNames[item]}</a>`).join("")}</nav>`;
}
const field = (label: string, name: string, value: string, extra = "") =>
  `<label class="field"><span>${label}</span><input name="${name}" value="${escape(value)}" ${extra}></label>`;
const hidden = (name: string, value: string | number) => `<input type="hidden" name="${name}" value="${escape(value)}">`;
const link = (href: string, label: string, css = "") => `<a class="${css}" href="${escape(href)}">${escape(label)}</a>`;
const checkbox = (name: string, label: string, checked: boolean, value = "1") =>
  `<label class="choice"><input type="checkbox" name="${name}" value="${escape(value)}"${checked ? " checked" : ""}> ${escape(label)}</label>`;

const statuses = { draft: "Черновик", published: "Опубликована", scheduled: "Запланирована" };
const statusOf = (article: NewsArticle) => isPublishedNews(article) ? "published" : article.published ? "scheduled" : "draft";
function articleStatus(article: NewsArticle) {
  const status = statusOf(article);
  return `<span class="badge${status === "draft" ? " muted" : ""}"${status === "scheduled" ? ' data-status="in_progress"' : ""}>${statuses[status]}</span>`;
}

const schema = z.object({
  slug: z.string().max(120).regex(newsSlug, "Адрес статьи должен состоять из латинских букв, цифр и дефисов."),
  title: z.string().trim().min(1, "Укажите заголовок.").max(240),
  summary: z.string().trim().max(1200), body: z.string().max(300_000),
  author: z.string().trim().min(1, "Укажите автора.").max(120),
  categories: z.array(z.enum(Object.keys(newsCategories) as [keyof typeof newsCategories, ...(keyof typeof newsCategories)[]])).min(1, "Выберите рубрику."),
  image: z.string().trim().max(2000).refine(value => !value || Boolean(newsImage(value)), "Укажите ссылку HTTPS или загрузите обложку."),
  imageAlt: z.string().trim().max(400),
  publishedAt: z.iso.datetime(), seoTitle: z.string().trim().max(300), seoDescription: z.string().trim().max(1200),
  published: z.boolean(), featured: z.boolean(),
});

export async function newsAdmin(params: URLSearchParams, form?: URLSearchParams, failure?: Problem) {
  const slug = params.get("id") || "";
  const language = selectedLanguage(params);
  const listPath = newsAdminPath(language);
  const editing = slug || params.has("new");
  const notice = failure ? `<p class="error" role="alert">${escape(failure.message)}</p>` :
    params.has("saved") ? '<p class="saved" role="status">Изменения сохранены.</p>' : "";
  if (!editing) {
    const query = (params.get("q") || "").trim();
    const status = params.get("status") || "";
    const rows = (await newsRows()).flatMap(({ value }) => {
      const edition = newsEdition(value, language);
      const name = edition?.title || value.title || value.en?.title || value.zh?.title || value.slug;
      if (query && !`${name} ${value.slug}`.toLowerCase().includes(query.toLowerCase())) return [];
      if (Object.hasOwn(statuses, status) && (!edition?.title || statusOf(edition) !== status)) return [];
      return [{ value, edition, name }];
    });
    const body = rows.map(({ value, edition, name }) => `<tr><td>${link(newsAdminPath(language, { id: value.slug }), name)}<small>${escape(value.slug)}</small></td>
      <td>${value.categories.map(key => escape(newsCategories[key])).join(", ")}</td>
      <td>${edition?.title ? articleStatus(edition) : '<span class="badge muted">Нет перевода</span>'}<small>${newsDate(value.publishedAt)}</small>${value.featured ? "<small>На главной журнала</small>" : ""}</td></tr>`).join("");
    const options = Object.entries(statuses).map(([key, title]) => `<option value="${key}"${status === key ? " selected" : ""}>${title}</option>`).join("");
    return { title: "Статьи журнала", body: notice + editionTabs(language, { ...(query ? { q: query } : {}), ...(status ? { status } : {}) }) + `<div class="toolbar mb-4">
      <form method="get" class="filters" action="/admin">${hidden("section", "news")}${language !== "ru" ? hidden("lang", language) : ""}
      ${field("Поиск по статьям", "q", query, 'type="search"')}
      <label>Статус<select name="status"><option value="">Все статусы</option>${options}</select></label><button class="secondary">Найти</button></form>
      ${link(newsAdminPath(language, { new: "1" }), "Новая статья", "primary")}${link(localized(language, "/news"), "Открыть журнал ↗")}</div>
      ${body ? `<div class="sheet"><table class="records"><thead><tr><th>Название</th><th>Рубрики</th><th>Публикация</th></tr></thead><tbody>${body}</tbody></table></div>`
        : '<div class="sheet empty-list"><p>Статьи не найдены.</p></div>'}` };
  }
  const row = slug ? await newsRecord(slug) : undefined;
  if (slug && !row) throw new Problem(404, "Статья не найдена.");
  const article = row?.value;
  const edition = article && newsEdition(article, language);
  const text = edition ?? emptyTranslation;
  const get = (key: keyof NewsTranslation, fallback = "") => form?.get(key) ?? String(text[key] || fallback);
  const getShared = (key: "slug" | "image") => form?.get(key) ?? article?.[key] ?? "";
  const categories = form?.getAll("categories") ?? article?.categories ?? [];
  const target: Record<string, string> = slug ? { id: slug } : { new: "1" };
  const action = newsAdminPath(language, target);
  const russianDate = (article?.publishedAt ? new Date(Date.parse(article.publishedAt) + 10_800_000) : new Date(Date.now() + 10_800_000)).toISOString().slice(0, 16);
  const controls = slug ? `<details class="sheet news-delete"><summary>Удаление статьи</summary><form action="${escape(action)}" method="post">
    ${hidden("revision", row?.revision ?? 0)}<p>Удаление уберёт все языковые версии статьи и комментарии. Чтобы скрыть одну версию, снимите флажок публикации на её вкладке.</p>
    ${checkbox("confirm", "Подтверждаю удаление статьи", false)}<button name="operation" value="delete">Удалить статью</button></form></details>` : "";
  const comments = slug ? (await commentRows(slug)).map(({ value, revision }) => `<li><strong>${escape(value.name)}</strong> · ${value.approved ? "Опубликован" : "Скрыт"}<p>${escape(value.text)}</p>
    <form method="post" action="${escape(action)}">${hidden("commentId", value.id)}${hidden("revision", revision)}
    <button name="operation" value="${value.approved ? "hide-comment" : "approve-comment"}">${value.approved ? "Скрыть" : "Опубликовать"}</button>
    <button class="secondary" name="operation" value="delete-comment">Удалить спам</button></form></li>`).join("") : "";
  const cover = newsImage(getShared("image"));
  const sections = [
    editorGroup("article", "Основное", `
      ${field("Заголовок", "title", get("title"), "required maxlength=240")}
      <div class="fields">
        ${field("Адрес статьи", "slug", getShared("slug"), slug ? "readonly" : 'required maxlength=120 pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="nazvanie-stati"')}
        ${field("Автор", "author", get("author", site.name), "required maxlength=120")}
      </div>
      <label><span>Краткое описание</span><textarea name="summary" rows="3" maxlength="1200">${escape(get("summary"))}</textarea></label>
      <div role="group" aria-label="Рубрики" class="news-categories"><span>Рубрики</span>
        <div class="tags flex flex-wrap gap-2">${Object.entries(newsCategories).map(([key, title]) => checkbox("categories", title, categories.includes(key), key)).join("")}</div>
      </div>`),
    editorGroup("body", "Текст статьи", `
      <label><span>Текст статьи (HTML)</span><textarea name="body" rows="16" maxlength="300000">${escape(cleanArticle(get("body")))}</textarea></label>
      <div data-news-visual hidden></div>`),
    editorGroup("cover", "Обложка", `<div class="news-cover">
      <div class="news-cover__preview">
        <img alt="Предпросмотр обложки" data-news-cover-preview${cover ? ` src="${escape(cover)}"` : " hidden"}>
        <span data-news-cover-empty${cover ? " hidden" : ""}>Обложка не выбрана</span>
      </div><div class="grid gap-3 min-w-0">
      <div class="flex flex-wrap gap-2" data-news-enhanced hidden>
        <button type="button" class="secondary" data-news-cover-picker>Выбрать в медиатеке</button>
        <button type="button" class="secondary" data-news-remove-cover${cover ? "" : " hidden"}>Убрать обложку</button>
      </div>
      <small>Фотография общая для всех языков.</small>
      ${field("Ссылка на обложку", "image", getShared("image"), "maxlength=2000")}
      ${field("Описание изображения", "imageAlt", get("imageAlt"), "maxlength=400")}
      </div></div>`),
    editorGroup("publication", "Публикация", `
      <div class="fields items-start">
        ${field("Дата публикации по Москве", "publishedAt", form?.get("publishedAt") ?? russianDate, 'required type="datetime-local"')}
        <div class="grid gap-2 self-center">
          ${checkbox("published", "Опубликовать в указанное время", form ? form.has("published") : text.published)}
          ${checkbox("featured", "Выделить на главной журнала", form ? form.has("featured") : Boolean(article?.featured))}
        </div>
      </div>
      <small>Дата публикации и отметка для главной общие. Флажок публикации действует только для этой языковой версии.</small>
      <details class="news-seo"><summary>SEO статьи</summary><div class="grid gap-3 pt-2.5">
        ${field("Заголовок для поиска", "seoTitle", get("seoTitle"), "maxlength=300")}
        ${field("Описание для поиска", "seoDescription", get("seoDescription"), "maxlength=1200")}
      </div></details>`),
  ];
  const beforeTitle = `<div class="record-links">${link(listPath, "← Статьи журнала", "back")}
    ${edition && isPublishedNews(edition) ? link(articlePath(slug, language), "Открыть статью ↗") : ""}</div>`;
  return { title: edition?.title || article?.title || "Новая статья", editor: true, beforeTitle, body: notice + editionTabs(language, target) +
    `<form class="edit news-edit" action="${escape(action)}" method="post" data-news-editor${form && !form.has("operation") ? " data-unsaved" : ""}>
      ${hidden("revision", form?.get("revision") ?? row?.revision ?? 0)}
      ${edition?.title ? `<div>${articleStatus(edition)}</div>` : ""}
      ${editorIndex(sections)}${sections.map(section => section.html).join("")}
      <div class="actions"><button type="submit">Сохранить</button>${link(listPath, "К списку")}</div>
    </form>${await imagePicker()}${comments ? `<details class="sheet" id="comments" open><summary>Модерация комментариев</summary><ul class="news-comments">${comments}</ul></details>` : ""}${controls}` };
}

export async function saveNewsAdmin(params: URLSearchParams, form: URLSearchParams) {
  const id = params.get("id") || "";
  const row = id ? await newsRecord(id) : undefined;
  if (id && !row) throw new Problem(404, "Статья не найдена.");
  const revision = version(form.get("revision"));
  const operation = form.get("operation");
  const language = selectedLanguage(params);
  const location = newsAdminPath(language, id ? { id } : {});
  const db = await openStore();
  if (operation === "delete") {
    if (!row || form.get("confirm") !== "1") throw new Problem(422, "Подтвердите удаление статьи.");
    await db.$transaction(async tx => {
      if (!(await tx.boatRecord.deleteMany({ where: { key: newsKey(id), revision } })).count) throw new Conflict();
      await tx.boatRecord.deleteMany({ where: { key: { startsWith: "news-comments/" + id + "/" } } });
    });
    return newsAdminPath(language) + "&saved=1";
  }
  if (operation && row) {
    const selected = (await commentRows(id)).find(item => item.value.id === form.get("commentId"));
    if (!selected) throw new Problem(404, "Комментарий не найден.");
    if (operation === "delete-comment") {
      if (!(await db.boatRecord.deleteMany({ where: { key: commentKey(id, selected.value.id), revision } })).count) throw new Conflict();
    } else if (operation === "hide-comment" || operation === "approve-comment") {
      await moderateComment(selected.value, operation === "approve-comment", revision);
    } else throw new Problem(400, "Неизвестная операция.");
    return location + "&saved=1#comments";
  }
  const input = Object.fromEntries(form);
  const date = input.publishedAt && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.publishedAt)
    ? new Date(input.publishedAt + ":00+03:00") : undefined;
  const parsed = schema.safeParse({ ...input, slug: id || input.slug?.trim().toLowerCase(), categories: form.getAll("categories"),
    published: form.has("published"), featured: form.has("featured"),
    publishedAt: date && Number.isFinite(date.getTime()) ? date.toISOString() : "" });
  if (!parsed.success) throw new Problem(422, parsed.error.issues[0]?.message || "Проверьте поля статьи.");
  const { slug, categories, image, publishedAt, featured, ...copy } = parsed.data;
  const translation = { ...copy, body: cleanArticle(copy.body) };
  if (translation.published && !articleText(translation.body)) throw new Problem(422, "Заполните текст статьи перед публикацией.");
  const previous = row?.value ?? emptyTranslation;
  const article: NewsArticle = {
    ...previous, slug, categories, image: newsImage(image), publishedAt, featured, updatedAt: new Date().toISOString(),
    ...(language === "ru" ? translation : { [language]: translation }),
  };
  await saveRecord(newsKey(slug), article, revision);
  return newsAdminPath(language, { id: slug }) + "&saved=1";
}
