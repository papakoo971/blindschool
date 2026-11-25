// 학교 검색 조건을 URL 검색 매개변수와 주고받는다. 순수 함수만 둔다.
import type { Region, SchoolLevel } from "@/db/schema";
import { isRegion, isSchoolLevel } from "@/lib/school-codes";

export const PAGE_SIZE = 20;
export const MAX_QUERY_LENGTH = 50;

export type SchoolSearch = {
  q: string;
  region: Region | null; // null = 전체
  level: SchoolLevel | null; // null = 전체
  page: number;
};

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** 잘못된 값은 오류 대신 기본값(전체, 1쪽)으로 바꾼다. */
export function parseSchoolSearch(params: RawParams): SchoolSearch {
  const q = (first(params.q) ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  const region = first(params.region);
  const level = first(params.level);
  const pageNum = Number.parseInt(first(params.page) ?? "", 10);
  return {
    q,
    region: isRegion(region) ? region : null,
    level: isSchoolLevel(level) ? level : null,
    page: Number.isFinite(pageNum) && pageNum >= 1 ? pageNum : 1,
  };
}

/** 검색 조건을 /schools 주소로. 기본값은 주소에 넣지 않는다. */
export function schoolSearchHref(
  search: Partial<SchoolSearch>,
  basePath = "/schools",
): string {
  const params = new URLSearchParams();
  if (search.q) params.set("q", search.q);
  if (search.region) params.set("region", search.region);
  if (search.level) params.set("level", search.level);
  if (search.page && search.page > 1) params.set("page", String(search.page));
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function hasFilters(search: SchoolSearch): boolean {
  return Boolean(search.q || search.region || search.level);
}

/** ILIKE 패턴에서 %, _, \ 를 글자 그대로 찾도록 이스케이프한다. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** 쪽 이동에 보여줄 쪽 번호. 처음·끝과 현재 주변만 보이고 나머지는 null(…)로. */
export function pageWindow(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const result: (number | null)[] = [];
  for (const p of sorted) {
    const prev = result.at(-1);
    if (typeof prev === "number" && p - prev > 1) result.push(null);
    result.push(p);
  }
  return result;
}
