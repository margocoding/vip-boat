import { NewsArchivePage, newsArchiveMetadata, type NewsArchiveProps } from "@/views/NewsIndex";

export const generateMetadata = (props: NewsArchiveProps) => newsArchiveMetadata(props, "zh");
export default function Page(props: NewsArchiveProps) {
  return <NewsArchivePage {...props} language="zh" />;
}
