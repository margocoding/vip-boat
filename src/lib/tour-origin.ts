export function tourAssetOrigin(requestUrl: string) {
  const configured = process.env.VIP_BOAT_TOUR_ORIGIN?.trim() || process.env.VIP_BOAT_SITE_URL?.trim();
  const url = new URL(configured || requestUrl);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Invalid tour origin");
  return url.origin;
}
