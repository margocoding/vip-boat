import { Editor, Extension, Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { newsImage } from "../../lib/media-urls";
import { attachEditorPopups } from "./news-editor-popups";

const archiveSection = Node.create({
  name: "archiveSection",
  group: "block",
  content: "block+",
  addAttributes: () => ({ "data-news-block": { default: null } }),
  parseHTML: () => [{ tag: "section[data-news-block]" }],
  renderHTML: ({ HTMLAttributes }) => ["section", HTMLAttributes, 0],
});

const articleDetails = Node.create({
  name: "articleDetails",
  group: "block",
  content: "articleQuestion block+",
  parseHTML: () => [{ tag: "details" }],
  renderHTML: () => ["details", 0],
});

const articleQuestion = Node.create({
  name: "articleQuestion",
  content: "inline*",
  parseHTML: () => [{ tag: "summary" }],
  renderHTML: () => ["summary", 0],
});

const fleetHeading = Extension.create({
  name: "fleetHeading",
  addGlobalAttributes: () => [{ types: ["heading"], attributes: { "data-news-fleet": { default: null } } }],
});

function articlePlayer(tag: "iframe" | "video") {
  return Node.create({
    name: tag === "iframe" ? "articleFrame" : "articleVideo",
    group: "block",
    atom: true,
    addAttributes: () => ({ src: { default: null }, title: { default: null } }),
    parseHTML: () => [{ tag: tag + "[src]" }],
    renderHTML: ({ HTMLAttributes }) => [tag, HTMLAttributes],
    addNodeView: () => ({ node }) => {
      const dom = document.createElement("div");
      dom.className = "my-2 border border-rule bg-[#e8f0ee] p-3";
      dom.textContent = node.attrs.title || "Видео к статье";
      return { dom };
    },
  });
}

const form = document.querySelector<HTMLFormElement>("form[data-news-editor]");
const input = form?.querySelector<HTMLTextAreaElement>("textarea[name=body]");
const host = form?.querySelector<HTMLDivElement>("[data-news-visual]");
const picker = document.querySelector<HTMLDialogElement>("[data-image-picker]");

if (form && input && host && picker) {
  const toolbar = document.createElement("div");
  toolbar.className = "news-toolbar";
  const surface = document.createElement("div");
  surface.className = "news-editor-surface";
  host.append(toolbar, surface);
  const editor = new Editor({
    element: surface,
    injectCSS: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false, defaultProtocol: "https" } }),
      Image, TableKit, archiveSection, articleDetails, articleQuestion, fleetHeading, articlePlayer("iframe"), articlePlayer("video"),
    ],
    content: input.value,
    editorProps: { attributes: { "aria-label": "Текст статьи", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => {
      input.value = editor.getHTML();
      input.dispatchEvent(new Event("input", { bubbles: true }));
    },
  });

  function group(label: string, parent: HTMLElement = toolbar) {
    const target = document.createElement("div");
    target.className = "news-toolbar__group";
    target.setAttribute("role", "group");
    target.setAttribute("aria-label", label);
    parent.append(target);
    return target;
  }
  function button(target: HTMLElement, label: string, run: () => void, text = label) {
    const control = document.createElement("button");
    control.type = "button";
    control.className = "secondary";
    control.textContent = text;
    control.title = label;
    control.setAttribute("aria-label", label);
    control.addEventListener("click", run);
    target.append(control);
    return control;
  }
  const chain = () => editor.chain().focus();
  const formatGroup = group("Стиль текста");
  const style = document.createElement("select");
  style.setAttribute("aria-label", "Стиль текста");
  style.add(new Option("Абзац", "paragraph"));
  for (const level of [2, 3, 4]) style.add(new Option("Заголовок H" + level, String(level)));
  style.addEventListener("change", () => {
    if (style.value === "paragraph") chain().setParagraph().run();
    else chain().setHeading({ level: Number(style.value) as 2 | 3 | 4 }).run();
  });
  formatGroup.append(style);
  const marks = group("Выделение и списки");
  const formatting = [
    ["bold", "Жирный", () => chain().toggleBold().run(), "Ж"],
    ["italic", "Курсив", () => chain().toggleItalic().run(), "К"],
    ["underline", "Подчёркнутый", () => chain().toggleUnderline().run(), "Ч"],
    ["bulletList", "Маркированный список", () => chain().toggleBulletList().run(), "• Список"],
    ["orderedList", "Нумерованный список", () => chain().toggleOrderedList().run(), "1. Список"],
    ["blockquote", "Цитата", () => chain().toggleBlockquote().run(), "❝"],
  ] as const;
  const toggles = formatting.map(([name, label, run, text]) => [name, button(marks, label, run, text)] as const);
  const insert = group("Вставка");
  const linkTools = document.createElement("div");
  linkTools.className = "news-editor-options";
  linkTools.hidden = true;
  const url = document.createElement("input");
  url.type = "text";
  url.inputMode = "url";
  url.placeholder = "Адрес ссылки";
  url.setAttribute("aria-label", url.placeholder);
  function toggleLinkTools() {
    linkTools.hidden = !linkTools.hidden;
    linkToggle.setAttribute("aria-expanded", String(!linkTools.hidden));
    if (!linkTools.hidden) {
      url.value = editor.getAttributes("link").href || "";
      url.focus();
    }
  }
  const linkToggle = button(insert, "Ссылка", toggleLinkTools);
  linkToggle.setAttribute("aria-expanded", "false");
  const photo = button(insert, "Вставить фото", () => openPicker("body"), "Фото");
  photo.setAttribute("aria-haspopup", "dialog");
  button(insert, "Вставить видео YouTube", () => {
    const value = window.prompt("Ссылка на видео YouTube");
    if (!value) return;
    try {
      const address = new URL(value);
      const id = address.hostname === "youtu.be" ? address.pathname.slice(1) :
        ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(address.hostname)
          ? address.searchParams.get("v") ?? address.pathname.match(/^\/embed\/([\w-]+)$/)?.[1] : null;
      if (!id || !/^[\w-]{11}$/.test(id)) throw new Error("invalid video");
      chain().insertContent({ type: "articleFrame", attrs: { src: `https://www.youtube-nocookie.com/embed/${id}`, title: "Видео к статье" } }).run();
    } catch { window.alert("Укажите корректную ссылку на видео YouTube."); }
  }, "YouTube");
  button(insert, "Вставить 3D-тур", () => {
    const value = window.prompt("Ссылка на 3D-тур 3dmytour.ru");
    if (!value) return;
    try {
      const address = new URL(value);
      if (address.origin !== "https://3dmytour.ru" || !address.pathname.startsWith("/3d/")) throw new Error("invalid tour");
      chain().insertContent({ type: "articleFrame", attrs: { src: address.href, title: "3D-тур" } }).run();
    } catch { window.alert("Укажите ссылку на тур 3dmytour.ru/3d/."); }
  }, "3D-тур");
  const insertTable = () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  const insertDivider = () => chain().setHorizontalRule().run();
  const table = button(insert, "Таблица", insertTable);
  button(insert, "Разделитель", insertDivider, "―");
  const history = group("История изменений");
  const undo = button(history, "Отменить", () => chain().undo().run(), "↶");
  const redo = button(history, "Повторить", () => chain().redo().run(), "↷");
  const tableTools = group("Редактирование таблицы", host);
  tableTools.classList.add("news-editor-options");
  const tableActions = [
    ["+ Строка", () => chain().addRowAfter().run()],
    ["+ Столбец", () => chain().addColumnAfter().run()],
    ["− Строка", () => chain().deleteRow().run()],
    ["− Столбец", () => chain().deleteColumn().run()],
    ["Объединить / разделить", () => chain().mergeOrSplit().run()],
    ["Строка заголовков", () => chain().toggleHeaderRow().run()],
    ["Удалить таблицу", () => chain().deleteTable().run()],
  ] as const;
  for (const [label, run] of tableActions) button(tableTools, label, run);
  linkTools.append(url);
  function closeLinkTools() {
    linkTools.hidden = true;
    linkToggle.setAttribute("aria-expanded", "false");
  }
  button(linkTools, "Вставить ссылку", () => {
    const href = url.value.trim();
    if (!href) { url.focus(); return; }
    const command = chain().extendMarkRange("link");
    const success = editor.state.selection.empty && !editor.isActive("link")
      ? command.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run()
      : command.setLink({ href }).run();
    if (success) closeLinkTools();
  });
  button(linkTools, "Убрать ссылку", () => {
    chain().extendMarkRange("link").unsetLink().run();
    closeLinkTools();
  });
  toolbar.after(tableTools, linkTools);

  const selectionToolbar = group("Форматирование выделения", document.body);
  selectionToolbar.classList.add("news-editor-popup", "news-editor-popup--selection");
  selectionToolbar.setAttribute("role", "toolbar");
  selectionToolbar.hidden = true;
  const contextMenu = group("Действия в тексте статьи", document.body);
  contextMenu.classList.add("news-editor-popup", "news-editor-popup--context");
  contextMenu.setAttribute("role", "menu");
  contextMenu.hidden = true;
  const contextFormatting = group("Форматирование", contextMenu);
  const contextInsert = group("Вставка", contextMenu);
  const contextTable = group("Таблица", contextMenu);
  const dismissPopups = attachEditorPopups(editor, surface, selectionToolbar, contextMenu);

  function menuItem(target: HTMLElement, label: string, run: () => void, checkable = false) {
    const item = button(target, label, () => {
      dismissPopups();
      editor.view.focus();
      run();
    });
    item.setAttribute("role", checkable ? "menuitemcheckbox" : "menuitem");
    item.tabIndex = -1;
    return item;
  }

  const selectionToggles = formatting.slice(0, 3).map(([name, label, run, text]) =>
    [name, button(selectionToolbar, label, run, text)] as const);
  const contextToggles = formatting.map(([name, label, run]) => [name, menuItem(contextFormatting, label, run, true)] as const);
  button(selectionToolbar, "Ссылка", () => { dismissPopups(); toggleLinkTools(); });
  menuItem(contextFormatting, "Абзац", () => chain().setParagraph().run());
  for (const level of [2, 3, 4] as const) {
    menuItem(contextFormatting, "Заголовок H" + level, () => chain().setHeading({ level }).run());
  }
  menuItem(contextInsert, "Ссылка", toggleLinkTools);
  menuItem(contextInsert, "Вставить фото", () => openPicker("body"));
  const contextInsertTable = menuItem(contextInsert, "Вставить таблицу", insertTable);
  menuItem(contextInsert, "Разделитель", insertDivider);
  for (const [label, run] of tableActions) menuItem(contextTable, label, run);

  const rawField = input.closest("label");
  if (rawField) {
    rawField.before(host);
    rawField.hidden = true;
  }
  let htmlMode = false;
  const html = button(group("Режим редактора"), "HTML", () => {
    dismissPopups();
    htmlMode = !htmlMode;
    if (!htmlMode) editor.commands.setContent(input.value, { emitUpdate: false });
    if (rawField) rawField.hidden = !htmlMode;
    surface.hidden = htmlMode;
    for (const controls of [formatGroup, marks, insert, history]) controls.hidden = htmlMode;
    closeLinkTools();
    syncToolbar();
    if (htmlMode) input.focus();
    else editor.commands.focus();
  });
  function syncToolbar() {
    style.value = String(editor.getAttributes("heading").level || "paragraph");
    for (const [name, control] of [...toggles, ...selectionToggles]) control.setAttribute("aria-pressed", String(editor.isActive(name)));
    for (const [name, control] of contextToggles) control.setAttribute("aria-checked", String(editor.isActive(name)));
    const inTable = editor.isActive("table");
    tableTools.hidden = htmlMode || !inTable;
    contextTable.hidden = !inTable;
    table.disabled = contextInsertTable.hidden = inTable;
    undo.disabled = !editor.can().undo();
    redo.disabled = !editor.can().redo();
    html.setAttribute("aria-pressed", String(htmlMode));
  }
  editor.on("transaction", syncToolbar);
  syncToolbar();
  host.hidden = false;
  for (const element of form.querySelectorAll<HTMLElement>("[data-news-enhanced]")) element.hidden = false;

  const cover = form.querySelector<HTMLInputElement>("input[name=image]");
  const coverPreview = form.querySelector<HTMLImageElement>("[data-news-cover-preview]");
  const coverEmpty = form.querySelector<HTMLElement>("[data-news-cover-empty]");
  const removeCover = form.querySelector<HTMLButtonElement>("[data-news-remove-cover]");
  const coverPicker = form.querySelector<HTMLButtonElement>("[data-news-cover-picker]");
  function updateCover() {
    const src = newsImage(cover?.value || "");
    if (coverPreview) {
      coverPreview.hidden = !src;
      if (src) coverPreview.src = src;
      else coverPreview.removeAttribute("src");
    }
    if (coverEmpty) coverEmpty.hidden = Boolean(src);
    if (removeCover) removeCover.hidden = !cover?.value.trim();
  }
  function setCover(src: string) {
    if (!cover) return;
    cover.value = src;
    cover.dispatchEvent(new Event("input", { bubbles: true }));
  }
  cover?.addEventListener("input", updateCover);
  removeCover?.addEventListener("click", () => {
    setCover("");
    coverPicker?.focus();
  });

  const altField = picker.querySelector<HTMLLabelElement>("[data-picker-alt]");
  const alt = altField?.querySelector("input");
  const pickerTitle = picker.querySelector("h2");
  const external = picker.querySelector<HTMLDetailsElement>("[data-picker-external]");
  const address = external?.querySelector("input");
  const addressStatus = external?.querySelector('[role="status"]');
  let target: "cover" | "body" = "cover";
  function openPicker(kind: typeof target) {
    target = kind;
    if (altField) altField.hidden = kind === "cover";
    if (alt) alt.value = "";
    if (external) {
      external.hidden = kind === "cover";
      external.open = false;
    }
    if (address) address.value = "";
    if (addressStatus) addressStatus.textContent = "";
    if (pickerTitle) pickerTitle.textContent = kind === "cover" ? "Обложка из медиатеки" : "Фото для текста статьи";
    picker!.showModal();
  }
  coverPicker?.addEventListener("click", () => openPicker("cover"));
  picker.querySelector("[data-close-image-picker]")?.addEventListener("click", () => picker.close());
  function applyImage(src: string) {
    picker!.close();
    if (target === "cover") setCover(src);
    else chain().setImage({ src, alt: alt?.value.trim() || "" }).run();
  }
  external?.querySelector("[data-picker-insert]")?.addEventListener("click", () => {
    const src = newsImage(address?.value || "");
    if (src) applyImage(src);
    else if (addressStatus) addressStatus.textContent = "Укажите адрес HTTPS или ссылку из медиатеки.";
  });
  picker.addEventListener("click", event => {
    const selected = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-use-asset]") : null;
    const src = newsImage(selected?.dataset.useAsset || "");
    if (src) applyImage(src);
  });
  updateCover();
}
