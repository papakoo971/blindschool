import type { Region, SchoolLevel } from "@/db/schema";

// 화면 표시 순서와 이름. 검색 필터 선택지도 이 순서를 따른다.
export const REGIONS: readonly { value: Region; label: string }[] = [
  { value: "gumi", label: "구미시" },
  { value: "gimcheon", label: "김천시" },
  { value: "gyeongsan", label: "경산시" },
  { value: "chilgok", label: "칠곡군" },
];

export const SCHOOL_LEVELS: readonly { value: SchoolLevel; label: string }[] =
  [
    { value: "elementary", label: "초등학교" },
    { value: "middle", label: "중학교" },
    { value: "high", label: "고등학교" },
    { value: "special", label: "특수학교" },
    { value: "other", label: "기타 학교" },
  ];

export function regionLabel(value: Region): string {
  return REGIONS.find((r) => r.value === value)?.label ?? value;
}

export function levelLabel(value: SchoolLevel): string {
  return SCHOOL_LEVELS.find((l) => l.value === value)?.label ?? value;
}

export function isRegion(value: unknown): value is Region {
  return REGIONS.some((r) => r.value === value);
}

export function isSchoolLevel(value: unknown): value is SchoolLevel {
  return SCHOOL_LEVELS.some((l) => l.value === value);
}
