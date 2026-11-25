// 나이스 교육정보 개방 포털 학교기본정보(schoolInfo) 응답을 우리 학교 자료로 바꾼다.
// 네트워크나 DB에 기대지 않는 순수 함수만 두어 단위 테스트한다.
import type { NewSchool, Region, SchoolLevel } from "@/db/schema";

export const NEIS_BASE_URL = "https://open.neis.go.kr/hub/schoolInfo";
// 경상북도교육청 시도교육청코드. 실제 응답의 ATPT_OFCDC_SC_CODE로 다시 확인한다.
export const GYEONGBUK_OFFICE_CODE = "R10";
export const NEIS_SOURCE = "나이스 교육정보 개방 포털";

// 응답에서 쓰는 필드만 적는다. 나머지 필드는 무시한다.
export type NeisSchoolRow = {
  ATPT_OFCDC_SC_CODE: string;
  SD_SCHUL_CODE: string;
  SCHUL_NM: string;
  SCHUL_KND_SC_NM: string | null;
  JU_ORG_NM: string | null;
  ORG_RDNMA: string | null;
  ORG_RDNDA: string | null;
  HMPG_ADRES: string | null;
  LOAD_DTM: string | null;
};

const REGION_KEYWORDS: readonly [Region, string][] = [
  ["gumi", "구미"],
  ["gimcheon", "김천"],
  ["gyeongsan", "경산"],
  ["chilgok", "칠곡"],
];

/**
 * 관할 교육지원청 이름(예: 경상북도구미교육지원청)으로 먼저 판별하고,
 * 없으면 도로명 주소의 시군 이름(예: 경상북도 구미시 …)으로 판별한다.
 * 파일럿 지역이 아니면 null.
 */
export function detectRegion(
  juOrgName: string | null,
  address: string | null,
): Region | null {
  if (juOrgName) {
    for (const [region, keyword] of REGION_KEYWORDS) {
      if (juOrgName.includes(`${keyword}교육지원청`)) return region;
    }
  }
  if (address) {
    const parts = address.trim().split(/\s+/);
    // "경상북도 구미시 …" → 두 번째 토큰이 시군
    const sigungu = parts[0]?.startsWith("경상북도") ? parts[1] : parts[0];
    for (const [region, keyword] of REGION_KEYWORDS) {
      if (sigungu === `${keyword}시` || sigungu === `${keyword}군`) return region;
    }
  }
  return null;
}

export function mapSchoolLevel(kindName: string | null): SchoolLevel {
  switch (kindName?.trim()) {
    case "초등학교":
      return "elementary";
    case "중학교":
    case "방송통신중학교":
      return "middle";
    case "고등학교":
    case "방송통신고등학교":
    case "고등기술학교":
      return "high";
    case "특수학교":
      return "special";
    default:
      return "other";
  }
}

/** 빈 값과 의미 없는 값은 null, 프로토콜이 없으면 https를 붙인다. */
export function normalizeHomepage(raw: string | null): string | null {
  const value = raw?.trim();
  if (!value || value === "-" || value.toLowerCase() === "http://") return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    return url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

/** LOAD_DTM(YYYYMMDD)을 YYYY-MM-DD로. 형식이 다르면 null. */
export function parseLoadDate(raw: string | null): string | null {
  const m = raw?.trim().match(/^(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** 파일럿 지역 학교만 NewSchool로 바꾼다. 지역 밖이면 null. */
export function mapNeisRow(row: NeisSchoolRow): NewSchool | null {
  const address = [row.ORG_RDNMA, row.ORG_RDNDA]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(" ");
  const region = detectRegion(row.JU_ORG_NM, row.ORG_RDNMA);
  if (!region) return null;
  return {
    officeCode: row.ATPT_OFCDC_SC_CODE,
    sourceSchoolCode: row.SD_SCHUL_CODE,
    name: row.SCHUL_NM.trim(),
    region,
    level: mapSchoolLevel(row.SCHUL_KND_SC_NM),
    levelSourceName: row.SCHUL_KND_SC_NM?.trim() || "미상",
    address: address || null,
    homepage: normalizeHomepage(row.HMPG_ADRES),
    source: NEIS_SOURCE,
    sourceUpdatedOn: parseLoadDate(row.LOAD_DTM),
    isActive: true,
  };
}

type NeisResult = { CODE: string; MESSAGE: string };
type NeisResponse = {
  schoolInfo?: [
    { head: [{ list_total_count: number }, { RESULT: NeisResult }] },
    { row: NeisSchoolRow[] },
  ];
  RESULT?: NeisResult;
};

/** 응답 한 쪽을 해석한다. 자료 없음(INFO-200)은 빈 배열, 그 밖의 오류는 예외. */
export function parseNeisPage(json: unknown): {
  total: number;
  rows: NeisSchoolRow[];
} {
  const res = json as NeisResponse;
  if (res.RESULT) {
    if (res.RESULT.CODE === "INFO-200") return { total: 0, rows: [] };
    throw new Error(`나이스 오류 ${res.RESULT.CODE}: ${res.RESULT.MESSAGE}`);
  }
  const head = res.schoolInfo?.[0]?.head;
  const result = head?.[1]?.RESULT;
  if (!head || !result) throw new Error("나이스 응답 형식을 알 수 없습니다.");
  if (result.CODE !== "INFO-000") {
    throw new Error(`나이스 오류 ${result.CODE}: ${result.MESSAGE}`);
  }
  return {
    total: head[0].list_total_count,
    rows: res.schoolInfo?.[1]?.row ?? [],
  };
}
