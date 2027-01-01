import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { link, mkdir, open, rename, rm, unlink } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { createInflateRaw } from "node:zlib";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Prisma } from "@prisma/client";
import { boatRecordsTable, literalSearch, openStore, record, withUploadGuards } from "./store.ts";
import { Problem } from "./problem.ts";
import { hasMp4Video } from "./mp4.ts";

const types: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  webm: "video/webm",
  pdf: "application/pdf",
  zip: "application/zip",
};
const limit = 512 * 1024 * 1024;
export type Asset = { name: string; url: string; type: string; bytes: number; createdAt: string | null; tourDesktopUrl?: string; tourDesktopArchiveUrl?: string };
export const uploadDir = () => join(resolve(process.env.VIP_BOAT_DATA_DIR || "data"), "uploads");
const fields = { name: true, url: true, type: true, bytes: true, createdAt: true } as const;
const orderBy: Prisma.MediaLibraryOrderByWithRelationInput[] = [
  { createdAt: { sort: "desc", nulls: "last" } }, { name: "asc" }, { url: "asc" },
];

async function library(query: string, requested?: number, imagesOnly = false) {
  const db = await openStore();
  const search = literalSearch(query.trim());
  const limit = 12;
  const mediaType = imagesOnly ? { type: { startsWith: "image/" } } : {};
  const byName: Prisma.MediaLibraryWhereInput = { ...mediaType, ...(search ? { searchName: { contains: search } } : {}) };
  const byTitle: Prisma.MediaLibraryWhereInput = { ...mediaType, searchText: { contains: search }, NOT: byName };
  return db.$transaction(async client => {
    const media = client.mediaLibrary;
    const named = await media.count({ where: byName });
    const total = named + (search ? await media.count({ where: byTitle }) : 0);
    const pages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(requested ?? 1, pages);
    const offset = (page - 1) * limit;
    const size = requested === undefined ? total : limit;
    const items = offset < named ? await media.findMany({
      where: byName, select: fields, orderBy, skip: offset, take: size,
    }) : [];
    if (total > named && items.length < size) {
      items.push(...await media.findMany({
        where: byTitle, select: fields, orderBy, skip: Math.max(0, offset - named), take: size - items.length,
      }));
    }
    return { total, page, pages, items, limit };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export async function listUploads(query = "") {
  return (await library(query)).items;
}

export async function uploadPage(value: string | null, query = "", imagesOnly = false) {
  const requested = Number(value);
  return library(query, Number.isSafeInteger(requested) && requested > 0 ? requested : 1, imagesOnly);
}

export async function assetInfo(name: string) {
  return /^[a-f0-9]{64}\.(jpg|png|webp|mp4|webm|pdf)$/.test(name)
    ? (await record<Asset>("assets/" + name))?.value
    : undefined;
}
export async function tourPackageInfo(id: string) {
  return /^[a-f0-9]{64}(?:-[a-f0-9]{32})?$/.test(id) ? (await record<Asset>("assets/" + id.slice(0, 64) + ".zip"))?.value : undefined;
}
const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value >>> 0;
});
async function extractTourPackage(archivePath: string, id: string, base: string) {
  const webFiles: { parts: string[]; localOffset: number; size: number; compressedSize: number; method: number; checksum: number }[] = [];
  const desktopFiles: { outputName: string; start: number; size: number; compressedSize: number; method: number; checksum: number }[] = [];
  const archiveFile = await open(archivePath, "r");
  const archiveSize = (await archiveFile.stat()).size;
  if (archiveSize < 22) { await archiveFile.close(); throw new Problem(415, "Архив тура повреждён."); }
  const tailSize = Math.min(65557, archiveSize);
  const tail = Buffer.alloc(tailSize);
  const tailStart = archiveSize - tailSize;
  const tailRead = await archiveFile.read(tail, 0, tailSize, tailStart);
  if (tailRead.bytesRead !== tailSize) { await archiveFile.close(); throw new Problem(415, "Архив тура повреждён."); }
  let end = -1;
  for (let offset = tailSize - 22; offset >= 0; offset--) {
    if (tail.readUInt32LE(offset) === 0x06054b50) { end = offset; break; }
  }
  if (end < 0 || tail.readUInt16LE(end + 4) !== 0 || tail.readUInt16LE(end + 6) !== 0) {
    await archiveFile.close();
    throw new Problem(415, "Загрузите ZIP-архив без разбивки на части.");
  }
  const count = tail.readUInt16LE(end + 10);
  const centralSize = tail.readUInt32LE(end + 12);
  const centralStart = tail.readUInt32LE(end + 16);
  const endPosition = tailStart + end;
  if (count > 20000 || centralStart + centralSize > endPosition) {
    await archiveFile.close();
    throw new Problem(415, "Архив тура повреждён или слишком сложный.");
  }
  const directory = Buffer.alloc(centralSize);
  const directoryRead = await archiveFile.read(directory, 0, centralSize, centralStart);
  if (directoryRead.bytesRead !== centralSize) {
    await archiveFile.close();
    throw new Problem(415, "Архив тура повреждён.");
  }
  let cursor = 0;
  let total = 0;
  let entryPath: string | undefined;
  let desktopExeUrl: string | undefined;
  let desktopArchiveUrl: string | undefined;
  try {
    await mkdir(base, { recursive: true, mode: 0o700 });
    for (let item = 0; item < count; item++) {
      if (cursor + 46 > directory.length || directory.readUInt32LE(cursor) !== 0x02014b50) throw new Problem(415, "Архив тура повреждён.");
      const method = directory.readUInt16LE(cursor + 10);
      const checksum = directory.readUInt32LE(cursor + 16);
      const compressedSize = directory.readUInt32LE(cursor + 20);
      const size = directory.readUInt32LE(cursor + 24);
      const nameLength = directory.readUInt16LE(cursor + 28);
      const extraLength = directory.readUInt16LE(cursor + 30);
      const commentLength = directory.readUInt16LE(cursor + 32);
      const external = directory.readUInt32LE(cursor + 38);
      const localOffset = directory.readUInt32LE(cursor + 42);
      const name = directory.toString("utf8", cursor + 46, cursor + 46 + nameLength).replace(/\\/g, "/");
      cursor += 46 + nameLength + extraLength + commentLength;
      const parts = name.split("/");
      if (!name || name.startsWith("/") || /^[a-z]:/i.test(name) || parts.some(part => part === ".." || part === ".") || name.includes("\0"))
        throw new Problem(415, "В архиве есть небезопасный путь.");
      if (parts.some(part => part === "__MACOSX" || part === ".DS_Store" || part.startsWith("._"))) continue;
      if (((external >>> 16) & 0xf000) === 0xa000) throw new Problem(415, "Ссылки внутри архива не поддерживаются.");
      if (name.endsWith("/")) continue;
      const desktop = /^(?:на комп|desktop|computer)$/i.test(parts[0]);
      const desktopFile = parts.at(-1)!.toLowerCase();
      if (desktop && !desktopFile.endsWith(".exe") && !desktopFile.endsWith(".tar.bz2")) continue;
      total += size;
      if (size > 220 * 1024 * 1024 || total > 500 * 1024 * 1024) throw new Problem(413, "Распакованный 3D-тур слишком большой.");
      const desktopOutput = "desktop/" + (desktopFile.endsWith(".exe") ? "windows.exe" : "tour.tar.bz2");
      if (desktop) {
        desktopFiles.push({ outputName: desktopOutput, start: localOffset, size, compressedSize, method, checksum });
        if (desktopFile.endsWith(".exe")) desktopExeUrl = "/tour-assets/" + id + "/desktop/windows.exe";
        if (desktopFile.endsWith(".tar.bz2")) desktopArchiveUrl = "/tour-assets/" + id + "/desktop/tour.tar.bz2";
        continue;
      }
      if (method !== 0 && method !== 8) throw new Problem(415, "В архиве тура используется неподдерживаемое сжатие.");
      if (/^index\.html?$/i.test(parts.at(-1) ?? "") && (!entryPath || name.length < entryPath.length)) entryPath = name;
      webFiles.push({ parts, localOffset, size, compressedSize, method, checksum });
    }
    if (!entryPath) throw new Problem(415, "В ZIP-архиве должен находиться index.htm или index.html.");
    const destinations = new Set<string>();
    for (const file of webFiles) {
      const target = resolve(base, ...file.parts);
      const rel = relative(base, target);
      if (!rel || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) throw new Problem(415, "В архиве есть небезопасный путь.");
      if (destinations.has(rel.toLowerCase())) throw new Problem(415, "В архиве есть повторяющиеся пути.");
      destinations.add(rel.toLowerCase());
    }
    for (const file of desktopFiles) {
      if (destinations.has(file.outputName.toLowerCase())) throw new Problem(415, "В архиве есть повторяющиеся пути.");
      destinations.add(file.outputName.toLowerCase());
    }
    const files = [
      ...webFiles.map(file => ({ file, target: resolve(base, ...file.parts), error: "Не удалось распаковать файлы тура." })),
      ...desktopFiles.map(file => ({ file, target: resolve(base, ...file.outputName.split("/")), error: "Не удалось проверить desktop-файл тура." })),
    ];
    const writeEntry = async (item: typeof files[number]) => {
      const { file, target } = item;
      const localOffset = "localOffset" in file ? file.localOffset : file.start;
      const localHeader = Buffer.alloc(30);
      const localRead = await archiveFile.read(localHeader, 0, 30, localOffset);
      if (localRead.bytesRead !== 30 || localHeader.readUInt32LE(0) !== 0x04034b50) throw new Problem(415, "Архив тура повреждён.");
      const start = localOffset + 30 + localHeader.readUInt16LE(26) + localHeader.readUInt16LE(28);
      if (start + file.compressedSize > archiveSize) throw new Problem(415, "Архив тура повреждён.");
      await mkdir(resolve(target, ".."), { recursive: true, mode: 0o700 });
      let crc = 0xffffffff;
      let bytes = 0;
      const verify = new Transform({ transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length;
        for (let index = 0; index < chunk.length; index++) crc = crcTable[(crc ^ chunk[index]) & 0xff] ^ (crc >>> 8);
        callback(null, chunk);
      } });
      const input = file.compressedSize ? createReadStream(archivePath, { start, end: start + file.compressedSize - 1 }) : Readable.from([]);
      const output = createWriteStream(target, { flags: "wx", mode: 0o600 });
      if (file.method === 8) await pipeline(input, createInflateRaw(), verify, output);
      else if (file.method === 0) await pipeline(input, verify, output);
      else throw new Problem(415, "В архиве тура используется неподдерживаемое сжатие.");
      if (bytes !== file.size || ((crc ^ 0xffffffff) >>> 0) !== file.checksum) throw new Problem(415, item.error);
    };
    let next = 0;
    let failure: unknown;
    await Promise.all(Array.from({ length: Math.min(8, files.length) }, async () => {
      while (!failure) {
        const index = next++;
        const item = files[index];
        if (!item) return;
        try { await writeEntry(item); }
        catch (error) { failure = error; }
      }
    }));
    if (failure) throw failure;
  } catch (error) {
    await rm(base, { recursive: true, force: true });
    throw error;
  } finally {
    await archiveFile.close();
  }
  return {
    webUrl: "/tour-assets/" + id + "/" + entryPath.split("/").map(encodeURIComponent).join("/"),
    desktopExeUrl,
    desktopArchiveUrl,
  };
}
export async function deleteUploadedAsset(url: string) {
  const uploadId = /^\/uploads\/([a-f0-9]{64}\.(?:jpg|png|webp|mp4|webm))$/.exec(url)?.[1];
  const tourId = /^\/tour-assets\/([a-f0-9]{64}(?:-[a-f0-9]{32})?)\/[^?#]+$/.exec(url)?.[1];
  if (!uploadId && !tourId) throw new Problem(422, "Можно удалять только загруженные фотографии, видео и 3D-туры.");
  const key = "assets/" + (uploadId || tourId!.slice(0, 64) + ".zip");
  const address = tourId ? "/tour-assets/" + tourId + "/" : url;
  const label = tourId ? "3D-тур" : /\.(jpg|png|webp)$/.test(uploadId!) ? "Фотография" : "Видео";
  await withUploadGuards([key], async client => {
    const current = await client.boatRecord.findUnique({ where: { key }, select: { payload: true } });
    const asset = current?.payload as Asset | undefined;
    if (asset && (asset.url !== url || (tourId && asset.type !== "application/zip"))) {
      throw new Problem(404, "Файл не найден в медиатеке.");
    }
    const reference = await client.mediaSource.findFirst({ where: { content: { contains: address } }, select: { key: true } });
    const otherReference = !reference && (await client.$queryRaw<{ key: string }[]>`
      SELECT key FROM ${boatRecordsTable()}
      WHERE (key LIKE 'news-articles/%' OR key LIKE 'seo-pages/%') AND strpos(payload::text, ${address}) > 0
      LIMIT 1
    `).length > 0;
    if (reference || otherReference) throw new Problem(409, label + " используется на сайте. Сначала уберите ссылку из карточки, статьи или настроек.");
    await client.boatRecord.deleteMany({ where: { key } });
  });
  await withUploadGuards([key], async client => {
    const current = await client.boatRecord.findUnique({ where: { key }, select: { payload: true } });
    // A concurrent re-upload may reuse the content hash. Keep its file, but
    // a tour is extracted into a new, independent generation directory.
    if (current && (!tourId || (current.payload as Asset).url?.startsWith(address))) return;
    if (tourId) {
      await rm(join(uploadDir(), "tours", tourId), { recursive: true, force: true });
    } else {
      try { await unlink(join(uploadDir(), uploadId!)); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    }
  });
}
function format(b: Buffer) {
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "jpg";
  if (b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "png";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (b.subarray(0, 4).equals(Buffer.from("1a45dfa3", "hex")) && b.includes(Buffer.from("webm"))) return "webm";
  if (b.toString("ascii", 0, 5) === "%PDF-") return "pdf";
  if (b.length >= 4 && b.readUInt32LE(0) === 0x04034b50) return "zip";
}
export async function upload(request: Request) {
  if (Number(request.headers.get("content-length")) > limit)
    throw new Problem(413, "Предел файла — 512 МБ.");
  if (!request.body) throw new Problem(400, "Файл пуст. Выберите файл с содержимым.");
  let name = "Материал";
  try {
    name = decodeURIComponent(request.headers.get("x-file-name") || name)
      .trim()
      .slice(0, 200);
  } catch {
    throw new Problem(400, "Проверьте название файла.");
  }
  const dir = uploadDir();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const tmp = join(dir, randomUUID() + ".part");
  const file = await open(tmp, "wx+", 0o600);
  let stagingTourDir: string | undefined;
  let finalTourDir: string | undefined;
  let tourCommitted = false;
  let tourPublished = false;
  try {
    let bytes = 0;
    let signature = Buffer.alloc(0);
    let ext: string | undefined;
    const digest = createHash("sha256");
    const reader = request.body.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > limit) {
          await reader.cancel();
          throw new Problem(413, "Предел файла — 512 МБ.");
        }
        if (signature.length < 512)
          signature = Buffer.concat([signature, value.subarray(0, 512 - signature.length)]);
        digest.update(value);
        await file.writeFile(value);
      }
      if (!bytes) throw new Problem(400, "Файл пуст. Выберите файл с содержимым.");
      ext = format(signature) ?? ((await hasMp4Video(file, bytes)) ? "mp4" : undefined);
    } finally {
      reader.releaseLock();
      await file.close();
    }
    const hash = digest.digest("hex");
    if (!ext && /\.mp4$/i.test(name))
      throw new Problem(415, "Не удалось прочитать видеодорожку MP4. Проверьте исходный ролик или экспортируйте его в MP4 (H.264).");
    if (!ext) throw new Problem(415, "Поддерживаются JPG, PNG, WebP, MP4, WebM, PDF и ZIP с 3D-туром.");
    const id = hash + "." + ext;
    const key = "assets/" + id;
    let preparedTour: Asset | undefined;
    if (ext === "zip") {
      const existing = await record<Asset>(key);
      if (existing) return { ...existing.value, duplicate: true };
      const tourId = hash + "-" + randomUUID().replaceAll("-", "");
      stagingTourDir = join(dir, "tours", tourId + ".part");
      finalTourDir = join(dir, "tours", tourId);
      const tour = await extractTourPackage(tmp, tourId, stagingTourDir);
      preparedTour = {
        name, url: tour.webUrl, type: types[ext], bytes, createdAt: new Date().toISOString(),
        tourDesktopUrl: tour.desktopExeUrl, tourDesktopArchiveUrl: tour.desktopArchiveUrl,
      };
    }
    const result = await withUploadGuards([key], async client => {
      const saved = await client.boatRecord.findUnique({ where: { key } });
      if (saved) return { ...saved.payload as Asset, duplicate: true };
      if (preparedTour) {
        await rename(stagingTourDir!, finalTourDir!);
        stagingTourDir = undefined;
        tourPublished = true;
        await client.boatRecord.create({ data: { key, payload: preparedTour, revision: 1 } });
        return preparedTour;
      }
      try { await link(tmp, join(dir, id)); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
      const asset = { name, url: "/uploads/" + id, type: types[ext], bytes, createdAt: new Date().toISOString() };
      await client.boatRecord.create({ data: { key, payload: asset, revision: 1 } });
      return asset;
    });
    if (tourPublished) tourCommitted = true;
    return result;
  } finally {
    if (stagingTourDir) await rm(stagingTourDir, { recursive: true, force: true });
    if (finalTourDir && !tourCommitted) await rm(finalTourDir, { recursive: true, force: true });
    await unlink(tmp).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}
