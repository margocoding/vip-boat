import { NewsArchivePage, newsArchiveMetadata, type NewsArchiveProps } from "@/views/NewsIndex";

export const generateMetadata = (props: NewsArchiveProps) => newsArchiveMetadata(props, "en");
export default function Page(props: NewsArchiveProps) {
  return <NewsArchivePage {...props} language="en" />;
}
