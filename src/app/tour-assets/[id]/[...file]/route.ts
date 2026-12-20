import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { uploadDir } from "@/lib/uploads";

export const dynamic = "force-dynamic";
const corsImageBootstrap = `<script>(function(){var descriptors=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,"src");var origin=new URL(document.baseURI).origin;function prepare(value){try{return new URL(String(value),document.baseURI).origin===origin}catch{return false}}if(descriptors&&descriptors.set){Object.defineProperty(HTMLImageElement.prototype,"src",{configurable:descriptors.configurable,enumerable:descriptors.enumerable,get:descriptors.get,set:function(value){if(prepare(value))this.crossOrigin="anonymous";descriptors.set.call(this,value)}})}var nativeSetAttribute=Element.prototype.setAttribute;Element.prototype.setAttribute=function(name,value){if(this instanceof HTMLImageElement&&/^(src|srcset)$/i.test(name)&&prepare(value))this.crossOrigin="anonymous";return nativeSetAttribute.call(this,name,value)}})();</script>`;
const mime: Record<string, string> = {
  ".htm": "text/html; charset=utf-8", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".webm": "video/webm", ".woff": "font/woff",
  ".woff2": "font/woff2", ".ttf": "font/ttf", ".bin": "application/octet-stream", ".data": "application/octet-stream",
  ".wasm": "application/wasm", ".ico": "image/x-icon", ".avif": "image/avif", ".m4a": "audio/mp4",
  ".exe": "application/vnd.microsoft.portable-executable", ".bz2": "application/x-bzip2",
};

async function send(request: Request, params: Promise<{ id: string; file: string[] }>, head = false) {
  const { id, file } = await params;
  if (!/^[a-f0-9]{64}(?:-[a-f0-9]{32})?$/.test(id) || !file.length || file.some(part => !part || part === "." || part === ".." || part.includes("\\") || part.includes("\0")))
    return new Response(null, { status: 404 });
  const base = resolve(uploadDir(), "tours", id);
  const path = resolve(base, ...file);
  const rel = relative(base, path);
  if (!rel || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) return new Response(null, { status: 404 });
  try {
    const absolute = join(base, rel);
    const info = await stat(absolute);
    if (!info.isFile()) return new Response(null, { status: 404 });
    let html: Buffer | undefined;
    let size = info.size;
    if ([".htm", ".html"].includes(extname(path).toLowerCase())) {
      const source = await readFile(absolute, "utf8");
      const transformed = source
        .replace(/<head\b[^>]*>/i, head => head + corsImageBootstrap)
        .replace(/<link\b[^>]*>/gi, tag => /\bas\s*=\s*["']?image\b/i.test(tag) && !/\bcrossorigin\b/i.test(tag)
          ? tag.replace(/(\s*\/?>)$/, ' crossorigin="anonymous"$1')
          : tag);
      html = Buffer.from(transformed);
      size = html.length;
    }
    const headers = new Headers({
      "Content-Type": mime[extname(path).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": html ? "public, max-age=300" : "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Accept-Ranges": "bytes",
      "Access-Control-Allow-Origin": "*",
      "Content-Security-Policy": `sandbox allow-scripts allow-forms allow-pointer-lock allow-orientation-lock; default-src 'none'; img-src ${new URL(request.url).origin} data: blob:; media-src ${new URL(request.url).origin} data: blob:; script-src ${new URL(request.url).origin} 'unsafe-inline' 'unsafe-eval' blob:; style-src ${new URL(request.url).origin} 'unsafe-inline'; connect-src ${new URL(request.url).origin} data: blob:; font-src ${new URL(request.url).origin} data:`,
      "Content-Length": String(size),
    });
    const downloadName = file[0] === "desktop" ? file.at(-1) : undefined;
    if (downloadName === "windows.exe" || downloadName === "tour.tar.bz2") headers.set("Content-Disposition", `attachment; filename="${downloadName}"`);
    const range = request.headers.get("range");
    let start = 0, end = size - 1;
    let status = 200;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      start = match ? (match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))) : -1;
      if (match?.[1] && match[2]) end = Math.min(Number(match[2]), end);
      if (!match || (!match[1] && !match[2]) || start < 0 || start > end || start >= size) {
        return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
      }
      headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
      headers.set("Content-Length", String(end - start + 1));
      status = 206;
    }
    const body = head || !size ? null : html
      ? Readable.toWeb(Readable.from([html.subarray(start, end + 1)])) as ReadableStream<Uint8Array>
      : Readable.toWeb(createReadStream(absolute, { start, end })) as ReadableStream<Uint8Array>;
    return new Response(body, { status, headers });
  } catch { return new Response(null, { status: 404 }); }
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string; file: string[] }> }) {
  return send(request, params);
}
export async function HEAD(request: Request, { params }: { params: Promise<{ id: string; file: string[] }> }) {
  return send(request, params, true);
}
