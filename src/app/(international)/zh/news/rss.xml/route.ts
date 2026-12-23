import { newsRss } from "@/lib/news-rss";

export const dynamic = "force-dynamic";
export const GET = () => newsRss("zh");
