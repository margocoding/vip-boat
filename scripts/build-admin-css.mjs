import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import tailwind from "@tailwindcss/postcss";
import postcss from "postcss";
import { build } from "esbuild";

const from = resolve("src/app/admin/workspace.css");
const to = resolve("public/admin-workspace.css");
const result = await postcss([tailwind({ optimize: true })]).process(await readFile(from, "utf8"), { from, to });
await mkdir("public", { recursive: true });
await writeFile(to, result.css);
await build({
  entryPoints: ["src/app/admin/news-editor.ts"],
  outfile: "public/admin-news-editor.js",
  bundle: true,
  minify: true,
  target: "es2022",
});
