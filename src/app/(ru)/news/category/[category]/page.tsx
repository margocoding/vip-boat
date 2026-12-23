import { NewsCategoryPage, newsCategoryMetadata, type NewsCategoryProps } from "@/views/NewsIndex";

export const generateMetadata = (props: NewsCategoryProps) => newsCategoryMetadata(props, "ru");
export default function Page(props: NewsCategoryProps) {
  return <NewsCategoryPage {...props} language="ru" />;
}
