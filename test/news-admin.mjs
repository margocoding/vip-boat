import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";

export async function verifyNewsAdmin({ browser, base, password }) {
  const slug = "news-browser-" + randomUUID();
  const title = "Тестовая статья " + slug;
  const description = "Краткое описание тестовой статьи";
  const comment = "Проверка модерации " + slug;
  const image = {
    name: "test-cover.png",
    mimeType: "image/png",
    buffer: await readFile(new URL("../src/app/icon.png", import.meta.url)),
  };
  const articlePath = "/news/" + slug;
  const adminPath = "/admin?section=news&id=" + slug;
  const context = await browser.newContext({ baseURL: base, httpCredentials: { username: "admin", password, origin: base } });
  const visitor = await browser.newContext({ baseURL: base });
  try {
    const admin = await context.newPage();
    const editorErrors = [];
    admin.on("pageerror", error => editorErrors.push(error.message));
    admin.on("requestfailed", request => {
      if (request.url().includes("admin-news-editor.js")) editorErrors.push(request.failure()?.errorText || "Request failed");
    });
    admin.on("response", response => {
      if (response.url().includes("admin-news-editor.js") && !response.ok()) editorErrors.push("Editor HTTP " + response.status());
    });
    const article = await visitor.newPage();
    await admin.bringToFront();
    await admin.goto("/admin?section=news");
    await admin.getByRole("link", { name: "Новая статья", exact: true }).click();
    const form = admin.locator("form[data-news-editor]");
    await form.getByLabel("Заголовок", { exact: true }).fill(title);
    await form.getByLabel("Адрес статьи", { exact: true }).fill(slug);
    await form.getByLabel("Яхты", { exact: true }).check();
    await form.getByLabel("Краткое описание", { exact: true }).fill(description);
    const editor = form.locator(".tiptap");
    try { await editor.fill("Описание маршрута"); }
    catch (error) { throw new Error("Редактор статьи не загрузился. " + editorErrors.join("; "), { cause: error }); }
    const selectionToolbar = admin.getByRole("toolbar", { name: "Форматирование выделения" });
    const firstParagraph = editor.locator("p").first();
    await firstParagraph.scrollIntoViewIfNeeded();
    const textBounds = await firstParagraph.evaluate(paragraph => {
      const range = document.createRange();
      range.selectNodeContents(paragraph);
      return range.getBoundingClientRect().toJSON();
    });
    const middle = textBounds.top + textBounds.height / 2;
    await admin.mouse.move(textBounds.left, middle);
    await admin.mouse.down();
    await admin.mouse.move(textBounds.right + 3, middle, { steps: 8 });
    await admin.mouse.up();
    await expect.poll(() => admin.evaluate(() => getSelection()?.toString())).toBe("Описание маршрута");
    await expect(selectionToolbar).toBeHidden();
    await expect(selectionToolbar).toBeVisible();
    const popup = await selectionToolbar.boundingBox();
    const paragraph = await editor.locator("p").first().boundingBox();
    assert.ok(popup.y + popup.height <= paragraph.y, "Панель выделения должна появиться над строкой");
    await selectionToolbar.getByRole("button", { name: "Жирный" }).click();
    await expect(editor.locator("strong")).toHaveText("Описание маршрута");
    await selectionToolbar.getByRole("button", { name: "Жирный" }).click();
    await expect(editor.locator("strong")).toHaveCount(0);
    await admin.keyboard.press("Escape");
    await expect(selectionToolbar).toBeHidden();

    await editor.locator("p").first().click({ button: "right", position: { x: 16, y: 8 } });
    const actions = admin.getByRole("menu", { name: "Действия в тексте статьи" });
    await expect(actions).toBeVisible();
    await actions.getByRole("menuitem", { name: "Заголовок H3" }).click();
    await expect(editor.locator("h3")).toHaveText("Описание маршрута");
    await expect(editor).toBeFocused();
    await admin.keyboard.press("Shift+F10");
    await expect(actions).toBeVisible();
    await expect(actions.getByRole("menuitemcheckbox", { name: "Жирный" })).toBeFocused();
    await admin.keyboard.press("ArrowDown");
    await expect(actions.getByRole("menuitemcheckbox", { name: "Курсив" })).toBeFocused();
    await admin.keyboard.press("Escape");
    await expect(actions).toBeHidden();
    await expect(editor).toBeFocused();

    await form.getByRole("combobox", { name: "Стиль текста" }).selectOption("2");
    await expect(editor.locator("h2")).toHaveText("Описание маршрута");
    await editor.press("End");
    await editor.press("Enter");
    await form.getByRole("button", { name: "Таблица", exact: true }).click();
    await editor.locator("th").first().click();
    await admin.keyboard.insertText("Маршрут");
    await expect(editor.locator("th").first()).toHaveText("Маршрут");
    await expect(form.getByRole("button", { name: "+ Строка", exact: true })).toBeVisible();

    await form.getByRole("button", { name: "Выбрать в медиатеке" }).click();
    const media = admin.locator("[data-image-picker]");
    await media.getByText("Загрузить новое фото", { exact: true }).click();
    const upload = media.locator("form[data-upload]");
    await upload.locator('input[type="file"]').setInputFiles(image);
    await expect(upload.getByRole("img", { name: "Предпросмотр выбранного изображения" })).toBeVisible();
    let releaseLibrary;
    let holdLibrary = true;
    let libraryPending = false;
    const libraryGate = new Promise(resolve => { releaseLibrary = resolve; });
    await admin.route(/\/admin\?/, async route => {
      if (holdLibrary && route.request().headers()["x-asset-page"]) {
        libraryPending = true;
        await libraryGate;
      }
      await route.continue();
    });
    const [uploadResponse] = await Promise.all([
      admin.waitForResponse(response => response.url().endsWith("/api/admin/uploads") && response.request().method() === "POST"),
      upload.getByRole("button", { name: "Загрузить файл" }).click(),
    ]);
    assert.equal(uploadResponse.status(), 201);
    await expect(upload.locator("[data-upload-status]")).toHaveText("Файл загружен.");
    await expect.poll(() => libraryPending).toBe(true);
    await upload.getByRole("button", { name: "Выбрать фото" }).click();
    await expect(form.locator("input[name=image]")).toHaveValue(/^\/uploads\/[\da-f]{64}\.png$/);
    await expect(form.getByRole("img", { name: "Предпросмотр обложки" })).toBeVisible();
    await editor.locator("h2").first().click();
    await admin.keyboard.press("End");
    await admin.keyboard.press("Enter");
    await form.getByRole("button", { name: "Вставить фото" }).click();
    await media.getByLabel("Описание изображения").fill("Фото маршрута");
    const search = media.locator("[data-asset-search]");
    await search.getByRole("searchbox").fill(image.name);
    const oldSearch = await search.getByRole("searchbox").elementHandle();
    holdLibrary = false;
    releaseLibrary();
    await expect.poll(() => oldSearch.evaluate(element => element.isConnected)).toBe(false);
    await expect(search.getByRole("searchbox")).toHaveValue(image.name);
    await search.getByRole("button", { name: "Найти" }).click();
    await expect(media.locator("[data-asset-list]")).toHaveAttribute("data-query", image.name);
    await media.locator(".asset-list").getByRole("button", { name: "Выбрать фото" }).click();
    await expect(editor.getByRole("img", { name: "Фото маршрута" })).toBeVisible();
    await expect(admin).toHaveURL(base + "/admin?section=news&new=1");
    await editor.press("Control+End");
    await editor.press("Enter");
    admin.once("dialog", dialog => dialog.accept('<iframe title="Панорама" src="https://player.example.org/view?id=42"></iframe>'));
    await form.getByRole("button", { name: /Вставить iframe/ }).click();
    const chooser = admin.waitForEvent("filechooser");
    await form.getByRole("button", { name: /Загрузить 3D-тур/ }).click();
    await (await chooser).setFiles({
      name: "article-tour.zip", mimeType: "application/zip",
      buffer: await readFile(new URL("./fixtures/article-tour.zip", import.meta.url)),
    });
    await expect(form.getByText("Тур добавлен", { exact: true })).toBeVisible();
    // Saving pasted HTML uses the same sanitizing path as imported articles.
    await form.getByRole("button", { name: "HTML", exact: true }).click();
    const body = form.locator("textarea[name=body]");
    await expect(body).toHaveValue(/<table/);
    await body.fill(await body.inputValue() + '<section data-news-block="piers"><h3>Причалы</h3><iframe src="https://yandex.ru/map-widget/v1/?ll=30.39%2C59.93"></iframe></section>'
      + '<details><summary>Когда отправление?</summary><p>В полдень.</p></details>');
    await form.getByRole("button", { name: "HTML", exact: true }).click();
    await expect(editor.getByRole("img", { name: "Фото маршрута" })).toBeVisible();
    await form.getByText("SEO статьи", { exact: true }).click();
    await form.getByLabel("Заголовок для поиска", { exact: true }).fill("SEO " + title);
    await form.getByLabel("Описание для поиска", { exact: true }).fill(description);
    await save(form, admin);
    await expect(admin).toHaveURL(base + adminPath + "&saved=1");
    assert.equal((await article.goto(articlePath)).status(), 404, "Черновик доступен посетителю");

    await form.getByLabel("Опубликовать в указанное время").check();
    await form.getByLabel("Выделить на главной журнала").check();
    await save(form, admin);
    const response = await article.goto(articlePath);
    assert.equal(response.status(), 200);
    assert.match(await response.text(), /<th[^>]*>\s*<p>Маршрут<\/p>/);
    await expect(article).toHaveTitle("SEO " + title);
    await expect(article.locator("h1")).toHaveText(title);
    await expect(article.locator(".news-prose table").getByRole("columnheader", { name: "Маршрут" })).toBeVisible();
    await expect(article.locator("main article img").first()).toHaveAttribute("src", /^\/uploads\//);
    const coverUrl = await article.locator("main article img").first().getAttribute("src");
    const guarded = await context.request.delete("/api/admin/uploads", { data: { url: coverUrl, confirm: coverUrl }, headers: { Origin: base } });
    assert.equal(guarded.status(), 409, "Медиатека разрешила удалить обложку сохранённой статьи");
    await expect(article.locator(".news-prose").getByRole("img", { name: "Фото маршрута" })).toBeVisible();
    await expect(article.locator('.news-prose iframe[src^="https://player.example.org/"]')).toHaveCount(1);
    const tour = article.locator('.news-prose iframe[src^="/tour-assets/"]');
    await expect(tour).toHaveAttribute("src", /index.htm.*cors=1/);
    await tour.scrollIntoViewIfNeeded();
    await expect(tour.contentFrame().locator("body")).toContainText("Tour preview");
    await expect(article.locator('.news-prose [data-news-block="piers"] iframe')).toHaveAttribute("title", "Карта причалов");
    await article.locator(".news-prose summary").click();
    await expect(article.getByText("В полдень.")).toBeVisible();
    assert.ok((await (await visitor.request.get("/sitemap.xml")).text()).includes(articlePath));

    const discussion = article.locator("#comments");
    await discussion.getByLabel("Имя или псевдоним").fill("Читатель");
    await discussion.getByLabel("Комментарий").fill(comment);
    await discussion.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(discussion.getByRole("status")).toHaveText("Комментарий отправлен на модерацию.");
    await expect(discussion.getByText(comment)).toHaveCount(0);
    await admin.goto(adminPath);
    await admin.getByRole("button", { name: "Опубликовать", exact: true }).click();
    await expect(admin).toHaveURL(base + adminPath + "&saved=1#comments");
    await article.goto(articlePath);
    await expect(discussion.getByText(comment)).toBeVisible();

    await form.getByLabel("Заголовок", { exact: true }).fill(title + " обновлена");
    await form.locator(".tiptap h2").first().click();
    await admin.keyboard.press("End");
    await admin.keyboard.insertText(" по Неве");
    await save(form, admin);
    await article.goto(articlePath);
    await expect(article.locator("h1")).toHaveText(title + " обновлена");
    await expect(article.locator(".news-prose h2").first()).toHaveText("Описание маршрута по Неве");
    await expect(article.locator('.news-prose [data-news-block="piers"] iframe')).toHaveCount(1);
    await expect(article.locator(".news-prose summary")).toHaveText("Когда отправление?");

    for (const [language, tab, headline, text] of [
      ["en", "English", "A trip on the Neva", "A short editorial test about a river trip."],
      ["zh", "简体中文", "涅瓦河游览", "这是一段关于乘船游览的测试文章。"],
    ]) {
      await admin.getByRole("navigation", { name: "Язык статьи" }).getByRole("link", { name: tab }).click();
      await expect(admin).toHaveURL(base + adminPath + "&lang=" + language);
      await expect(form.locator("input[name=image]")).toHaveValue(coverUrl);
      await expect(form.getByLabel("Заголовок", { exact: true })).toHaveValue("");
      await form.getByLabel("Заголовок", { exact: true }).fill(headline);
      await editor.fill(text);
      await save(form, admin);
      const localizedPath = "/" + language + articlePath;
      assert.equal((await article.goto(localizedPath)).status(), 404, "Черновик перевода попал в журнал");
      await form.getByLabel("Опубликовать в указанное время").check();
      await save(form, admin);
      const response = await article.goto(localizedPath);
      assert.equal(response.status(), 200);
      assert.ok((await response.text()).includes(text));
      await expect(article.locator("h1")).toHaveText(headline);
      await expect(article.locator("main article img").first()).toHaveAttribute("src", coverUrl);
      await expect(article.locator('head link[rel="alternate"][hreflang="ru"]')).toHaveCount(1);
      const feed = await visitor.request.get("/" + language + "/news/rss.xml", { maxRetries: 3 });
      assert.equal(feed.status(), 200);
      assert.ok((await feed.text()).includes(localizedPath));
    }

    await admin.getByRole("navigation", { name: "Язык статьи" }).getByRole("link", { name: "Русский" }).click();
    await expect(form.getByLabel("Заголовок", { exact: true })).toHaveValue(title + " обновлена");
    const sitemap = await (await visitor.request.get("/sitemap.xml", { maxRetries: 3 })).text();
    assert.ok(sitemap.includes("/en" + articlePath) && sitemap.includes("/zh" + articlePath));

    await form.locator("input[name=publishedAt]").fill("2099-01-01T12:00");
    await save(form, admin);
    assert.equal((await article.goto(articlePath)).status(), 404, "Запланированная статья появилась раньше срока");

    await admin.getByText("Удаление статьи", { exact: true }).click();
    await admin.getByLabel("Подтверждаю удаление статьи").check();
    await admin.getByRole("button", { name: "Удалить статью", exact: true }).click();
    await expect(admin).toHaveURL(base + "/admin?section=news&saved=1");
    await expect(admin.getByRole("link", { name: title + " обновлена", exact: true })).toHaveCount(0);
  } finally {
    await visitor.close();
    await context.close();
  }
}

async function save(form, page) {
  const [response] = await Promise.all([
    page.waitForResponse(item => item.request().method() === "POST" && item.url().includes("/admin?section=news")),
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    form.getByRole("button", { name: "Сохранить", exact: true }).click(),
  ]);
  assert.equal(response.status(), 303);
  await expect(page.getByText("Изменения сохранены.", { exact: true })).toBeVisible();
}
