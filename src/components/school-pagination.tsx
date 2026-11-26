import { Pager } from "@/components/pager";
import { schoolSearchHref, type SchoolSearch } from "@/lib/school-search";

export function SchoolPagination({ search, page, pageCount }: { search: SchoolSearch; page: number; pageCount: number }) {
  return (
    <Pager
      label="검색 결과 쪽 이동"
      page={page}
      pageCount={pageCount}
      hrefFor={(p) => schoolSearchHref({ ...search, page: p })}
    />
  );
}
