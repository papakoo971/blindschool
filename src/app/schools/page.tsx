import { SearchXIcon, TriangleAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SchoolPagination } from "@/components/school-pagination";
import { SchoolSearchForm } from "@/components/school-search-form";
import { levelLabel, regionLabel } from "@/lib/school-codes";
import { searchSchools, type SchoolSearchResult } from "@/lib/school-queries";
import {
  hasFilters,
  parseSchoolSearch,
  schoolSearchHref,
  type SchoolSearch,
} from "@/lib/school-search";

export const metadata: Metadata = { title: "학교 찾기" };

export default function SchoolsPage({ searchParams }: PageProps<"/schools">) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <h1 className="text-[30px] font-bold leading-tight md:text-[40px]">학교 찾기</h1>
      <Suspense fallback={<SearchSkeleton />}>
        <SchoolResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SchoolResults({
  searchParams,
}: {
  searchParams: PageProps<"/schools">["searchParams"];
}) {
  const search = parseSchoolSearch(await searchParams);

  let result: SchoolSearchResult | null = null;
  try {
    result = await searchSchools(search);
  } catch (error) {
    // 사용자에게는 다시 시도할 길을 보여주고, 원인은 서버 로그에 남긴다(검색어는 남기지 않는다).
    console.error("학교 검색 실패:", error instanceof Error ? error.message : error);
  }

  return (
    <>
      <div className="mt-6 rounded-xl bg-muted p-4 md:p-6">
        {/* 조건이 바뀌면 폼을 새로 그려 입력값을 주소와 맞춘다. */}
        <SchoolSearchForm
          key={schoolSearchHref(search)}
          idPrefix="results"
          defaults={search}
        />
      </div>
      <section aria-labelledby="results-heading" className="mt-8">
        {result === null ? (
          <SearchError search={search} />
        ) : result.total === 0 ? (
          <NoResults search={search} />
        ) : (
          <ResultList search={search} result={result} />
        )}
      </section>
    </>
  );
}

function ResultList({ search, result }: { search: SchoolSearch; result: SchoolSearchResult }) {
  return (
    <>
      <h2 id="results-heading" className="text-lg font-semibold">
        {hasFilters(search) ? "검색 결과" : "전체 학교"}{" "}
        <span className="text-muted-foreground">{result.total.toLocaleString("ko-KR")}곳</span>
      </h2>
      <ul aria-label="학교 목록" className="mt-4 divide-y border-y">
        {result.items.map((school) => (
          <li key={school.id}>
            <Link
              href={`/schools/${school.id}`}
              className="flex min-h-14 flex-col justify-center gap-1 px-2 py-3 hover:bg-accent sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="font-medium">{school.name}</span>
              <span className="text-sm text-muted-foreground">
                {regionLabel(school.region)} · {levelLabel(school.level)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <SchoolPagination search={search} page={result.page} pageCount={result.pageCount} />
    </>
  );
}

function NoResults({ search }: { search: SchoolSearch }) {
  return (
    <div className="rounded-xl border p-6 text-center">
      <SearchXIcon aria-hidden="true" className="mx-auto size-8 text-muted-foreground" />
      <h2 id="results-heading" className="mt-3 text-lg font-semibold">
        일치하는 학교가 없어요
      </h2>
      <p className="mt-1 text-muted-foreground">
        학교명을 바꾸거나 지역·학교급을 ‘전체’로 바꿔 보세요.
      </p>
      {hasFilters(search) && (
        <Link
          href="/schools"
          className="mt-4 inline-flex h-11 items-center rounded-lg border border-input px-4 font-medium hover:bg-accent"
        >
          필터 초기화
        </Link>
      )}
    </div>
  );
}

function SearchError({ search }: { search: SchoolSearch }) {
  return (
    <div role="alert" className="rounded-xl bg-destructive-bg p-6 text-center">
      <TriangleAlertIcon aria-hidden="true" className="mx-auto size-8 text-destructive" />
      <h2 id="results-heading" className="mt-3 text-lg font-semibold text-destructive">
        학교 정보를 불러오지 못했어요
      </h2>
      <p className="mt-1">잠시 후 다시 시도해 주세요. 입력한 검색 조건은 그대로 남아 있어요.</p>
      {/* 같은 주소로 다시 요청한다. 일반 링크라 화면 전체를 새로 받는다. */}
      <a
        href={schoolSearchHref(search)}
        className="mt-4 inline-flex h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground"
      >
        다시 시도
      </a>
    </div>
  );
}

function SearchSkeleton() {
  return (
    <div className="mt-6" aria-busy="true" aria-live="polite">
      <div className="h-40 animate-pulse rounded-xl bg-muted md:h-24" />
      <p className="mt-8 text-muted-foreground">학교 목록을 불러오는 중이에요…</p>
    </div>
  );
}
