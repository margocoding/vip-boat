import { getImageProps } from "next/image";
import { tourPackageInfo, uploadPage, type Asset } from "./uploads";
import { escape } from "./admin-layout";

export const uploadScript = `
document.querySelectorAll("[data-upload], [data-copy-link]").forEach(el => { el.hidden = false; });
const routeMapField = document.querySelector('#routes input[name="routeMap"]');
function addMapButton(container, url) {
  if (!routeMapField) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "secondary";
  button.textContent = "Выбрать как схему маршрута";
  button.dataset.routeMap = url;
  button.addEventListener("click", () => {
    routeMapField.value = url;
    routeMapField.dispatchEvent(new Event("input", { bubbles: true }));
    routeMapField.dispatchEvent(new Event("change", { bubbles: true }));
    routeMapField.focus();
  });
  container.append(button);
}
function prepareMapChoices(root) {
  if (!routeMapField) return;
  for (const preview of root.querySelectorAll(".asset-list [data-preview]")) {
    addMapButton(preview.closest("li").querySelector(".asset-details"), preview.getAttribute("href"));
  }
}
prepareMapChoices(document);
let libraryRequest;
async function loadAssetPage(href, navigation) {
  const library = document.querySelector("[data-asset-list]");
  if (!library) return;
  const picker = library.closest("[data-image-picker]");
  libraryRequest?.abort();
  const request = new AbortController();
  libraryRequest = request;
  try {
    const response = await fetch(href, { headers: { "X-Asset-Page": "1" }, signal: request.signal });
    if (!response.ok) throw Error();
    const next = new DOMParser().parseFromString(await response.text(), "text/html").querySelector("[data-asset-list]");
    if (!next) throw Error();
    if (request.signal.aborted || !library.isConnected) return;
    next.querySelectorAll("[data-copy-link], [data-delete-asset]").forEach(button => { button.hidden = false; });
    const search = library.querySelector('input[name="assetQuery"]');
    const nextSearch = next.querySelector('input[name="assetQuery"]');
    const restoreSearchFocus = search && document.activeElement === search;
    if (search && nextSearch && (!navigation || navigation === "upload")) {
      nextSearch.value = search.value;
    }
    prepareMapChoices(next);
    library.replaceWith(next);
    if (restoreSearchFocus && (!navigation || navigation === "upload")) nextSearch?.focus({ preventScroll: true });
    if (!picker && navigation === "push") history.pushState(history.state, "", href);
    if (!picker && navigation === "upload" && new URL(location.href).searchParams.has("assetPage")) history.replaceState(history.state, "", href);
    if (!picker && navigation === "delete") history.replaceState(history.state, "", next.dataset.currentPage);
    if (navigation === "push" || navigation === "back" || navigation === "delete") next.querySelector("h2").focus();
  } catch (error) {
    if (error.name === "AbortError") return;
    if (navigation === "back") history.replaceState(history.state, "", library.dataset.currentPage);
    library.querySelector("[data-library-status]").textContent = "Не удалось обновить список файлов. Попробуйте ещё раз.";
  } finally { if (libraryRequest === request) libraryRequest = null; }
}
window.addEventListener("popstate", () => {
  const library = document.querySelector("[data-asset-list]");
  if (!library || library.closest("[data-image-picker]")) return;
  libraryRequest?.abort();
  const params = new URL(location.href).searchParams;
  if ((params.get("assetPage") || "1") !== library.dataset.page || (params.get("assetQuery") || "").trim() !== library.dataset.query)
    loadAssetPage(location.href, "back");
});
let localPreview;
let selectionVersion = 0;
document.addEventListener("change", event => {
  if (!event.target.matches("[data-upload] input[type=file]")) return;
  selectionVersion++;
  const form = event.target.form;
  form.querySelector("[data-route-map]")?.remove();
  form.querySelectorAll("[data-address]").forEach(address => { address.hidden = true; address.querySelector("input").value = ""; address.querySelector("[role=status]").textContent = ""; });
  form.querySelector("[data-upload-status]").textContent = "";
  form.querySelector("button[type=submit]").disabled = false;
  const figure = form.querySelector("[data-local-preview]");
  const file = event.target.files[0];
  if (localPreview) URL.revokeObjectURL(localPreview);
  const extension = file?.name.split(".").pop().toLowerCase();
  const mime = file?.type?.startsWith("image/") ? file.type : { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }[extension];
  localPreview = mime && ["image/jpeg", "image/png", "image/webp"].includes(mime) ? URL.createObjectURL(file.slice(0, file.size, mime)) : "";
  figure.hidden = !localPreview;
  const img = figure.querySelector("img");
  if (localPreview) img.src = localPreview;
  else img.removeAttribute("src");
});
document.addEventListener("click", event => {
  const control = event.target.closest("[data-asset-page], [data-preview], [data-close-preview]");
  if (!control || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (control.hasAttribute("data-asset-page")) {
    event.preventDefault();
    loadAssetPage(control.href, "push");
    return;
  }
  const dialog = document.querySelector("[data-preview-dialog]");
  if (control.hasAttribute("data-close-preview")) { dialog.close(); return; }
  if (!dialog?.showModal) return;
  event.preventDefault();
  dialog.querySelector("img").src = control.href;
  dialog.querySelector("h2").textContent = control.dataset.preview;
  dialog.showModal();
});
document.addEventListener("click", async event => {
  const control = event.target.closest("[data-copy-link]");
  if (!control) return;
  const row = control.closest(".file-link");
  const input = row.querySelector("input");
  const status = row.querySelector("[role=status]");
  try {
    await navigator.clipboard.writeText(input.value);
    status.textContent = "Ссылка скопирована.";
  } catch {
    input.focus();
    input.select();
    status.textContent = "Ссылка выделена. Выберите «Копировать» в меню браузера.";
  }
});
const photoRemoval = document.querySelector("[data-photo-removal]");
if (photoRemoval) {
  let photoToRemove;
  let removalKind;
  const removalKinds = {
    photo: { title: "Удалить фотографию?", keep: "Оставить фото", pending: "Удаляем фотографию…", error: "Не удалось удалить фотографию.", done: "Фотография удалена." },
    video: { title: "Удалить видео?", keep: "Оставить видео", pending: "Удаляем видео…", error: "Не удалось удалить видео.", done: "Видео удалено." },
    tour: { title: "Удалить 3D-тур?", keep: "Оставить 3D-тур", pending: "Удаляем 3D-тур…", error: "Не удалось удалить 3D-тур.", done: "3D-тур удалён." },
  };
  document.querySelectorAll("[data-delete-asset]").forEach(button => { button.hidden = false; });
  document.addEventListener("click", event => {
    const control = event.target.closest("[data-delete-asset]");
    if (!control) return;
    photoToRemove = control.dataset.deleteAsset;
    photoRemoval.querySelector("[data-photo-name]").textContent = control.dataset.photoName;
    removalKind = removalKinds[control.dataset.assetKind];
    if (!removalKind) return;
    photoRemoval.querySelector("h2").textContent = removalKind.title;
    photoRemoval.querySelector("[data-keep-photo]").textContent = removalKind.keep;
    const image = photoRemoval.querySelector("img");
    image.hidden = control.dataset.assetKind !== "photo";
    if (image.hidden) image.removeAttribute("src");
    else image.src = photoToRemove;
    photoRemoval.querySelector("[role=status]").textContent = "";
    photoRemoval.showModal();
  });
  const confirmPhoto = photoRemoval.querySelector("[data-confirm-photo]");
  const keepPhoto = photoRemoval.querySelector("[data-keep-photo]");
  keepPhoto.addEventListener("click", () => photoRemoval.close());
  photoRemoval.addEventListener("cancel", event => { if (confirmPhoto.disabled) event.preventDefault(); });
  confirmPhoto.addEventListener("click", async () => {
    if (confirmPhoto.disabled || !photoToRemove) return;
    const address = photoToRemove;
    const status = photoRemoval.querySelector("[role=status]");
    confirmPhoto.disabled = keepPhoto.disabled = true;
    status.textContent = removalKind.pending;
    try {
      const response = await fetch("/api/admin/uploads", {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: address, confirm: address }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        status.textContent = result?.error || removalKind.error;
        return;
      }
      const current = document.querySelector("[data-asset-list]");
      if (current) await loadAssetPage(current.dataset.currentPage, "delete");
      photoRemoval.close();
      const next = document.querySelector("[data-asset-list]");
      if (next) {
        const status = next.querySelector("[data-library-status]");
        if (!status.textContent) status.textContent = removalKind.done;
        next.querySelector("h2").focus();
      }
    } catch { status.textContent = "Связь прервалась. Попробуйте ещё раз."; }
    finally { confirmPhoto.disabled = keepPhoto.disabled = false; }
  });
}
document.addEventListener("submit", async event => {
  const form = event.target;
  if (form.matches("[data-asset-search]")) {
    event.preventDefault();
    const url = new URL(form.action);
    url.search = new URLSearchParams(new FormData(form)).toString();
    loadAssetPage(url.href, "push");
    return;
  }
  if (!form.matches("[data-upload]")) return;
  event.preventDefault();
  const file = form.querySelector("input[type=file]").files[0];
  const button = form.querySelector("button");
  const status = form.querySelector("[data-upload-status]");
  const address = form.querySelector('[data-address="web"]');
  if (!file || button.disabled) return;
  const version = selectionVersion;
  const libraryAtStart = document.querySelector("[data-asset-list]");
  button.disabled = true;
  address.hidden = true;
  address.querySelector("[data-route-map]")?.remove();
  address.querySelector("[role=status]").textContent = "";
  status.textContent = "Загружается…";
  try {
    const response = await fetch("/api/admin/uploads", { method:"POST", headers:{"X-File-Name":encodeURIComponent(file.name)}, body:file });
    const data = await response.json().catch(() => null);
    const library = document.querySelector("[data-asset-list]");
    if (version !== selectionVersion) {
      if (response.ok && data?.url && library && !libraryRequest) await loadAssetPage(library.dataset.currentPage);
      return;
    }
    if (!response.ok || !data?.url) {
      status.textContent = data?.error || "Не удалось загрузить файл. Повторите загрузку.";
      return;
    }
    status.textContent = data.type === "application/zip"
      ? (data.duplicate ? "Такой пакет уже есть в медиатеке. Ссылки готовы к использованию." : "Пакет загружен. Ссылки на веб-тур и desktop-файлы созданы.")
      : (data.duplicate ? "Такой файл уже есть в медиатеке." : "Файл загружен.");
    address.hidden = false;
    address.querySelector("label span").textContent = data.type === "application/zip" ? "Веб-версия тура" : "Ссылка на файл";
    const input = address.querySelector("input");
    input.value = data.url;
    if (data.type?.startsWith("image/")) addMapButton(address, data.url);
    const pick = address.querySelector("[data-use-asset]");
    if (pick) {
      pick.hidden = !data.type?.startsWith("image/");
      pick.dataset.useAsset = data.url;
    }
    for (const [variant, value] of [["desktop", data.tourDesktopUrl], ["archive", data.tourDesktopArchiveUrl]]) {
      const row = form.querySelector('[data-address="' + variant + '"]');
      if (!row || !value) continue;
      row.hidden = false;
      row.querySelector("input").value = value;
    }
    if (form.contains(document.activeElement)) {
      if (pick && !pick.hidden) pick.focus();
      else { input.focus(); input.select(); }
    }
    if (library && !libraryRequest) {
      if (library === libraryAtStart) await loadAssetPage(library.dataset.firstPage, "upload");
      else await loadAssetPage(library.dataset.currentPage);
    }
  } catch {
    if (version === selectionVersion) status.textContent = "Загрузка прервалась. Проверьте соединение и попробуйте ещё раз.";
  } finally { if (version === selectionVersion) button.disabled = false; }
});`;
function fileLink(name: string, value: string, fresh = false, variant = "", pick = false) {
  const label = escape(name).replaceAll("_", "_<wbr>");
  const button = pick ? 'data-use-asset hidden>Выбрать фото' : 'data-copy-link hidden>Копировать ссылку';
  return `<div class="file-link grid"${fresh ? ` data-address="${escape(variant)}" hidden` : ""}><label><span>${label}</span><input readonly value="${escape(value)}"></label><button type="button" class="secondary" ${button}</button><span role="status"></span></div>`;
}
function assetRow(asset: Asset, pick = false) {
  const url = escape(asset.url);
  const thumbnail = asset.type.startsWith("image/") && getImageProps({ src: asset.url, width: 88, height: 66, alt: "" }).props;
  const preview = thumbnail
    ? `<a class="asset-thumb grid place-items-center w-full min-h-12 text-brand" href="${url}" data-preview="${escape(asset.name)}" aria-label="Увеличить изображение · ${escape(asset.name)}"><img src="${escape(thumbnail.src)}" srcset="${escape(thumbnail.srcSet ?? thumbnail.src)}" alt="" loading="lazy" width="88" height="66"></a>`
    : `<a class="asset-thumb grid place-items-center w-full min-h-12 text-brand" href="${url}" target="_blank" rel="noopener">${asset.type.startsWith("video/") ? "Видео" : asset.type === "application/zip" ? "3D-тур" : "PDF"} ↗</a>`;
  if (pick) return `<li>${preview}<div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
    <span class="wrap-anywhere">${escape(asset.name)}</span><button type="button" class="secondary" data-use-asset="${url}">Выбрать фото</button></div></li>`;
  const kind = thumbnail && asset.url.startsWith("/uploads/") ? "photo"
    : asset.type.startsWith("video/") && asset.url.startsWith("/uploads/") ? "video"
    : asset.type === "application/zip" && asset.url.startsWith("/tour-assets/") ? "tour" : undefined;
  const label = kind === "photo" ? "Удалить фото" : kind === "video" ? "Удалить видео" : "Удалить 3D-тур";
  const remove = kind
    ? `<button type="button" class="secondary asset-remove" hidden data-delete-asset="${url}" data-asset-kind="${kind}" data-photo-name="${escape(asset.name)}" aria-label="${label} · ${escape(asset.name)}">${label}</button>` : "";
  return `<li>${preview}<div class="asset-details min-w-0">${fileLink(asset.name, asset.url)}${asset.tourDesktopUrl ? fileLink("Приложение Windows", asset.tourDesktopUrl) : ""}${asset.tourDesktopArchiveUrl ? fileLink("Архив для компьютера", asset.tourDesktopArchiveUrl) : ""}${remove}</div></li>`;
}

export async function assetLibrary(params: URLSearchParams, pick = false) {
  const search = (params.get("assetQuery") || "").trim();
  const { page, pages, total, items } = await uploadPage(params.get("assetPage"), search, pick);
  const assets = await Promise.all(items.map(async item => {
    const id = item.type === "application/zip" ? /^\/tour-assets\/([a-f0-9]{64}(?:-[a-f0-9]{32})?)\//.exec(item.url)?.[1] : undefined;
    return id ? (await tourPackageInfo(id) ?? item) : item;
  }));
  const fields = Array.from(params).filter(([key]) => !["assetPage", "assetQuery", "saved"].includes(key))
    .map(([key, value]) => `<input type="hidden" name="${escape(key)}" value="${escape(value)}">`).join("");
  function href(next: number) {
    const query = new URLSearchParams(params);
    query.delete("saved");
    query.set("assetPage", String(next));
    return escape("/admin?" + query + "#media-library");
  }
  const link = (n: number, label: string) => `<a data-asset-page href="${href(n)}">${label}</a>`;
  return `<section id="media-library" data-asset-list data-page="${page}" data-query="${escape(search)}" data-current-page="${href(page)}" data-first-page="${href(1)}"><h2 tabindex="-1">Медиатека</h2>
    <form action="/admin#media-library" method="get" data-asset-search>${fields}<label>Название файла или судна<input type="search" name="assetQuery" value="${escape(search)}"></label><button type="submit" class="secondary">Найти</button></form>
    ${total ? `<p>Файлов: ${total}</p><ul class="asset-list">${assets.map(asset => assetRow(asset, pick)).join("")}</ul>` : "<p>Файлы не найдены.</p>"}
    ${pages > 1 ? `<nav class="pager" aria-label="Страницы медиатеки">${page > 1 ? link(page - 1, "← Назад") : ""}
      <span>Страница ${page} из ${pages}</span>${page < pages ? link(page + 1, "Смотреть дальше →") : ""}</nav>` : ""}
    <span role="status" data-library-status></span></section>`;
}

function uploadForm(imagesOnly = false) {
  const images = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
  const accept = imagesOnly ? images : images + ",video/mp4,video/webm,application/pdf,application/zip,.mp4,.webm,.pdf,.zip";
  const label = imagesOnly ? "Фото в JPG, PNG или WebP" : "Фото, видео, PDF или ZIP-пакет 3D-тура до 512 МБ";
  return `<noscript><p>Для загрузки файла включите JavaScript.</p></noscript><form data-upload hidden>
    <label>${label}<input type="file" accept="${accept}" required></label>
    <figure data-local-preview hidden><img alt="Предпросмотр выбранного изображения"><figcaption>Выбранное изображение</figcaption></figure>
    <button type="submit">Загрузить файл</button><span data-upload-status role="status"></span>
    ${fileLink("Ссылка на файл", "", true, "web", imagesOnly)}
    ${imagesOnly ? "" : fileLink("Приложение Windows", "", true, "desktop") + fileLink("Архив для компьютера", "", true, "archive")}
    </form>`;
}

const previewDialog = '<dialog data-preview-dialog aria-labelledby="asset-preview-title"><header><h2 id="asset-preview-title">Предпросмотр</h2><button type="button" class="secondary" data-close-preview>Закрыть</button></header><img alt=""></dialog>';

export async function imagePicker() {
  const library = await assetLibrary(new URLSearchParams({ section: "news", assetPicker: "image" }), true);
  return `<div class="assets">
    <dialog data-image-picker aria-labelledby="image-picker-title"><header><h2 id="image-picker-title">Выбрать изображение</h2>
    <button type="button" class="secondary" data-close-image-picker>Закрыть</button></header>
    <label data-picker-alt hidden>Описание изображения<input maxlength="400"></label>
    <details class="sheet" data-picker-external hidden><summary>Вставить по ссылке</summary>
    <div class="file-link grid mt-2.5"><label>Ссылка на изображение<input type="url" placeholder="https://…"></label>
    <button type="button" class="secondary" data-picker-insert>Вставить фото</button><span role="status"></span></div></details>
    <details class="sheet"><summary>Загрузить новое фото</summary>${uploadForm(true)}</details>${library}</dialog>
    ${previewDialog}</div>`;
}

export async function uploadPanel(params: URLSearchParams) {
  return (
    '<details class="sheet assets"' + (params.has("assetPage") || params.has("assetQuery") ? " open" : "") + '><summary>Загрузка и ссылки на файлы</summary>' + uploadForm() +
    await assetLibrary(params) +
    previewDialog +
    '<dialog data-photo-removal aria-labelledby="asset-removal-title"><h2 id="asset-removal-title">Удалить фотографию?</h2>' +
    '<img alt=""><p data-photo-name></p><p>Файл будет удалён из медиатеки.</p><div class="actions"><button type="button" class="secondary" autofocus data-keep-photo>Оставить фото</button>' +
    '<button type="button" class="danger" data-confirm-photo>Удалить файл</button></div><p role="status"></p></dialog>' +
    "</details>"
  );
}
