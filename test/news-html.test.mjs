import { strict as assert } from "node:assert";
import test from "node:test";
import { articleOutline, cleanArticle } from "../src/lib/news-html.ts";

test("news HTML retains tables and article structure while stripping active content", () => {
  const input = '<h2>Маршрут</h2><table><tr><th>Время</th><td>12:00</td></tr></table>'
    + '<script>alert(1)</script><img src="/media/news/cover.webp" onerror="alert(1)" alt="Яхта">'
    + '<img src="data:image/svg+xml,bad"><a href="javascript:alert(1)">Ссылка</a>';
  const { body, headings } = articleOutline(input);
  assert.deepEqual(headings, [{ id: "topic-1", label: "Маршрут", level: 2 }]);
  assert.match(body, /<h2 id="topic-1">Маршрут<\/h2>/);
  assert.match(body, /<table>.*<th>Время<\/th>/);
  assert.match(body, /src="\/media\/news\/cover.webp"/);
  assert.doesNotMatch(body, /script|onerror|data:image/);
  assert.equal(cleanArticle('<img src="//untrusted.example/pixel">'), "");
});

test("archive embeds retain approved providers and accept custom HTTPS frames", () => {
  const body = cleanArticle('<section data-news-block="piers"><iframe src="https://yandex.ru/map-widget/v1/?pt=30.39%2C59.93"></iframe></section>'
    + '<iframe src="https://vk.com/video_ext.php?oid=-1&id=2&autoplay=1"></iframe>'
    + '<iframe src="https://example.org/"></iframe>'
    + '<video src="https://storage.yandexcloud.net/vip-boat-images/example.mp4" autoplay></video>');
  assert.match(body, /<section data-news-block="piers"><iframe .*title="Карта причалов"/);
  assert.match(body, /<video .*controls/);
  assert.match(body, /example\.org/);
  assert.doesNotMatch(body, /autoplay/);
});

test("articles retain YouTube videos and approved 3D tours", () => {
  const body = cleanArticle('<iframe src="https://www.youtube-nocookie.com/embed/abcdefghijk"></iframe><iframe src="https://3dmytour.ru/3d/azimut62s/"></iframe>');
  assert.match(body, /youtube-nocookie\.com\/embed\/abcdefghijk/);
  assert.match(body, /3dmytour\.ru\/3d\/azimut62s/);
});

test("uploaded tour entry points survive saving twice and executable embeds are removed", () => {
  const path = "/tour-assets/" + "a".repeat(64) + "-" + "b".repeat(32) + "/web/index.htm";
  const html = cleanArticle('<iframe src="' + path + '" onload="bad()" srcdoc="bad"></iframe>'
    + '<iframe src="javascript:alert(1)"></iframe><iframe src="/admin"></iframe>'
    + '<iframe src="https://player.example.com/view?id=4&amp;lang=ru" title="Палуба"></iframe>');
  assert.ok(html.includes(path + "?cors=1"));
  assert.match(html, /player\.example\.com\/view\?id=4&amp;lang=ru/);
  assert.doesNotMatch(html, /srcdoc|onload|javascript:|\/admin/);
  assert.equal(cleanArticle(html), html);
});
