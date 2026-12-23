import { randomUUID } from "node:crypto";
import { boatRecordsTable, collection, openStore, saveRecord, withUploadGuards } from "./store";
import { Prisma } from "@prisma/client";

export type NewsComment = { id: string; slug: string; name: string; text: string; createdAt: string; approved: boolean };
export const commentGroup = (slug: string) => "news-comments/" + slug;
export const commentKey = (slug: string, id: string) => commentGroup(slug) + "/" + id;
export const commentRows = (slug: string) => collection<NewsComment>(commentGroup(slug));

export async function recentNewsComments(slugs: string[]) {
  if (!slugs.length) return [];
  const db = await openStore();
  return db.$queryRaw<{ slug: string; name: string }[]>`
    SELECT payload->>'slug' AS slug, payload->>'name' AS name
    FROM ${boatRecordsTable()}
    WHERE key LIKE 'news-comments/%'
      AND payload->'approved' = 'true'::jsonb
      AND payload->>'slug' IN (${Prisma.join(slugs)})
    ORDER BY payload->>'createdAt' DESC
    LIMIT 5
  `;
}

export function submitComment(slug: string, name: string, text: string) {
  const createdAt = new Date().toISOString();
  const id = createdAt + "-" + randomUUID();
  const group = commentGroup(slug);
  return withUploadGuards(["news-comment:" + slug], async db => {
    const where = { key: { gte: group + "/", lt: group + "0" } };
    const recent = await db.boatRecord.count({ where: {
      key: { gte: group + "/" + new Date(Date.now() - 3_600_000).toISOString(), lt: group + "0" },
    } });
    if (recent >= 20 || await db.boatRecord.count({ where }) >= 500) return false;
    await db.boatRecord.create({ data: { key: commentKey(slug, id), revision: 1,
      payload: { id, slug, name, text, createdAt, approved: false } satisfies NewsComment } });
    return true;
  });
}

export function moderateComment(comment: NewsComment, approved: boolean, revision: number) {
  return saveRecord(commentKey(comment.slug, comment.id), { ...comment, approved }, revision);
}
