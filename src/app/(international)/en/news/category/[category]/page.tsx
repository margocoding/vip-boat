import { NewsCategoryPage, newsCategoryMetadata, type NewsCategoryProps } from "@/views/NewsIndex";

export const generateMetadata = (props: NewsCategoryProps) => newsCategoryMetadata(props, "en");
export default function Page(props: NewsCategoryProps) {
  return <NewsCategoryPage {...props} language="en" />;
}
