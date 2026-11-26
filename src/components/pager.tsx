import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { pageWindow } from "@/lib/school-search";
import { cn } from "@/lib/utils";

const itemClass = "inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-3 text-sm hover:bg-accent";

/** 쪽 이동. hrefFor로 각 쪽 주소를 만든다. */
export function Pager({
  label,
  page,
  pageCount,
  hrefFor,
}: {
  label: string;
  page: number;
  pageCount: number;
  hrefFor: (page: number) => string;
}) {
  if (pageCount <= 1) return null;
  const disabled = cn(itemClass, "pointer-events-none opacity-50");
  return (
    <nav aria-label={label} className="mt-8 flex justify-center">
      <ul className="flex flex-wrap items-center gap-1">
        <li>
          {page > 1 ? (
            <Link href={hrefFor(page - 1)} className={itemClass}>
              <ChevronLeftIcon aria-hidden="true" className="size-4" />
              이전
            </Link>
          ) : (
            <span className={disabled} aria-disabled="true">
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
                href={hrefFor(p)}
                aria-current={p === page ? "page" : undefined}
                className={cn(itemClass, p === page && "bg-primary font-semibold text-primary-foreground hover:bg-primary")}
              >
                {p}
                <span className="sr-only">쪽</span>
              </Link>
            </li>
          ),
        )}
        <li>
          {page < pageCount ? (
            <Link href={hrefFor(page + 1)} className={itemClass}>
              다음
              <ChevronRightIcon aria-hidden="true" className="size-4" />
            </Link>
          ) : (
            <span className={disabled} aria-disabled="true">
              다음
              <ChevronRightIcon aria-hidden="true" className="size-4" />
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}
