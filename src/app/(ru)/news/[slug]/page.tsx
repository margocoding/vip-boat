import { NewsArticlePage, newsArticleMetadata, type NewsArticleProps } from "@/views/NewsArticlePage";

export const generateMetadata = (props: NewsArticleProps) => newsArticleMetadata(props, "ru");
export default function Page(props: NewsArticleProps) {
  return <NewsArticlePage {...props} language="ru" />;
}
