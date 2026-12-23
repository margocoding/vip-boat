import { NewsCategoryPage, newsCategoryMetadata, type NewsCategoryProps } from "@/views/NewsIndex";

export const generateMetadata = (props: NewsCategoryProps) => newsCategoryMetadata(props, "zh");
export default function Page(props: NewsCategoryProps) {
  return <NewsCategoryPage {...props} language="zh" />;
}
