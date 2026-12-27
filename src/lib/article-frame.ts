export function articleFrameUrl(value: string) {
  const source = value.trim();
  if (source.startsWith("/tour-assets/")) {
    const local = new URL(source, "https://local.invalid");
    if (local.origin !== "https://local.invalid" ||
      !/^\/tour-assets\/[a-f0-9]{64}(?:-[a-f0-9]{32})?\/(?:[^/]+\/)*index\.html?$/i.test(local.pathname)) return;
    local.searchParams.set("cors", "1");
    return local.pathname + local.search + local.hash;
  }
  const url = new URL(source);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return;
  if (url.origin === "https://vk.com" && url.pathname === "/video_ext.php") url.searchParams.delete("autoplay");
  return url.href;
}
