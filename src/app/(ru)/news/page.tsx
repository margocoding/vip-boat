import { NewsIndexPage, newsIndexMetadata, type NewsIndexProps } from "@/views/NewsIndex";

export const generateMetadata = (props: NewsIndexProps) => newsIndexMetadata(props, "ru");
export default function Page(props: NewsIndexProps) {
  return <NewsIndexPage {...props} language="ru" />;
}
