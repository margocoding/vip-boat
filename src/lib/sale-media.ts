import { photoKey } from "./media.ts";

export function saleMedia(item: { image: string; photos?: string[]; interiorPhotos?: string[] }) {
  const unique = new Map<string, string>();
  for (const asset of [...(item.photos ?? []), item.image, ...(item.interiorPhotos ?? [])]) {
    if (asset && !unique.has(photoKey(asset))) unique.set(photoKey(asset), asset);
  }
  const assets = [...unique.values()];
  const interiorKeys = new Set((item.interiorPhotos ?? []).map(photoKey));
  const interior = assets.filter(asset => interiorKeys.has(photoKey(asset)));
  return { assets, interior, exterior: assets.filter(asset => !interiorKeys.has(photoKey(asset))) };
}
