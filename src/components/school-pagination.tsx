import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { pageWindow, schoolSearchHref, type SchoolSearch } from "@/lib/school-search";

const itemClass =
  "inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-3 text-sm hover:bg-accent";

export function SchoolPagination({
  search,
  page,
  pageCount,
}: {
  search: SchoolSearch;
  page: number;
  pageCount: number;
}) {
  if (pageCount <= 1) return null;
  const href = (p: number) => schoolSearchHref({ ...search, page: p });
  return (
    <nav aria-label="검색 결과 쪽 이동" className="mt-8 flex justify-center">
      <ul className="flex flex-wrap items-center gap-1">
        <li>
          {page > 1 ? (
            <Link href={href(page - 1)} className={itemClass}>
              <ChevronLeftIcon aria-hidden="true" className="size-4" />
              이전
            </Link>
          ) : (
            <span className={cn(itemClass, "pointer-events-none opacity-50")} aria-disabled="true">
              <ChevronLeftIcon aria-hidden="true" className="size-4" />
              이전
            </span>
          )}
        </li>
        {pageWindow(page, pageCount).map((p, i) =>
          p === null ? (
            <li key={`gap-${i}`} aria-hidden="true" className="px-2 text-muted-foreground">
              …
            </li>
          ) : (
            <li key={p}>
              <Link
                href={href(p)}
                aria-current={p === page ? "page" : undefined}
                className={cn(
                  itemClass,
                  p === page && "bg-primary font-semibold text-primary-foreground hover:bg-primary",
                )}
              >
                {p}
                <span className="sr-only">쪽</span>
              </Link>
            </li>
          ),
        )}
        <li>
          {page < pageCount ? (
            <Link href={href(page + 1)} className={itemClass}>
              다음
              <ChevronRightIcon aria-hidden="true" className="size-4" />
            </Link>
          ) : (
            <span className={cn(itemClass, "pointer-events-none opacity-50")} aria-disabled="true">
              다음
              <ChevronRightIcon aria-hidden="true" className="size-4" />
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}
