// 개발·테스트용 샘플 학교. 실제 학교 정보가 아니다.
// 테스트가 기대는 경우를 일부러 넣었다:
// - 같은 이름 학교: '한빛초등학교'가 구미시와 경산시에 있다 (AC-5)
// - 홈페이지 없는 학교 (AC-8)
// - 운영하지 않는 학교: '옛솔중학교' (AC-9)
// - 김천시 중학교 3곳 (AC-2)
import type { NewSchool, Region, SchoolLevel } from "@/db/schema";

export const SAMPLE_OFFICE_CODE = "SAMPLE";
export const SAMPLE_SOURCE = "샘플 자료(개발용)";

type Seed = [
  name: string,
  region: Region,
  level: SchoolLevel,
  homepage: string | null,
  active?: boolean,
];

const LEVEL_NAME: Record<SchoolLevel, string> = {
  elementary: "초등학교",
  middle: "중학교",
  high: "고등학교",
  special: "특수학교",
  other: "각종학교",
};

const SIGUNGU: Record<Region, string> = {
  gumi: "구미시",
  gimcheon: "김천시",
  gyeongsan: "경산시",
  chilgok: "칠곡군",
};

const SEEDS: Seed[] = [
  // 구미시 9
  ["한빛초등학교", "gumi", "elementary", "https://hanbit-gm.example.kr/"],
  ["누리초등학교", "gumi", "elementary", "https://nuri-gm.example.kr/"],
  ["솔빛초등학교", "gumi", "elementary", null],
  ["가람중학교", "gumi", "middle", "https://garam-gm.example.kr/"],
  ["다온중학교", "gumi", "middle", "https://daon-gm.example.kr/"],
  ["푸른고등학교", "gumi", "high", "https://pureun-gm.example.kr/"],
  ["새솔고등학교", "gumi", "high", null],
  ["하늘학교", "gumi", "special", "https://haneul-gm.example.kr/"],
  ["옛솔중학교", "gumi", "middle", null, false],
  // 김천시 8
  ["은하초등학교", "gimcheon", "elementary", "https://eunha-gc.example.kr/"],
  ["바다초등학교", "gimcheon", "elementary", "https://bada-gc.example.kr/"],
  ["별빛중학교", "gimcheon", "middle", "https://byeolbit-gc.example.kr/"],
  ["너울중학교", "gimcheon", "middle", null],
  ["다솜중학교", "gimcheon", "middle", "https://dasom-gc.example.kr/"],
  ["한결고등학교", "gimcheon", "high", "https://hangyeol-gc.example.kr/"],
  ["미르고등학교", "gimcheon", "high", "https://mir-gc.example.kr/"],
  ["늘봄학교", "gimcheon", "other", null],
  // 경산시 7
  ["한빛초등학교", "gyeongsan", "elementary", "https://hanbit-gs.example.kr/"],
  ["아라초등학교", "gyeongsan", "elementary", "https://ara-gs.example.kr/"],
  ["이음초등학교", "gyeongsan", "elementary", null],
  ["새봄중학교", "gyeongsan", "middle", "https://saebom-gs.example.kr/"],
  ["온새미중학교", "gyeongsan", "middle", "https://onsaemi-gs.example.kr/"],
  ["누리고등학교", "gyeongsan", "high", "https://nuri-gs.example.kr/"],
  ["해밀학교", "gyeongsan", "special", "https://haemil-gs.example.kr/"],
  // 칠곡군 6
  ["단비초등학교", "chilgok", "elementary", "https://danbi-cg.example.kr/"],
  ["모아초등학교", "chilgok", "elementary", null],
  ["여울중학교", "chilgok", "middle", "https://yeoul-cg.example.kr/"],
  ["그린중학교", "chilgok", "middle", "https://green-cg.example.kr/"],
  ["라온고등학교", "chilgok", "high", "https://raon-cg.example.kr/"],
  ["미리내고등학교", "chilgok", "high", null],
];

export function sampleSchools(): NewSchool[] {
  return SEEDS.map(([name, region, level, homepage, active = true], i) => ({
    officeCode: SAMPLE_OFFICE_CODE,
    sourceSchoolCode: `S${String(i + 1).padStart(4, "0")}`,
    name,
    region,
    level,
    levelSourceName: LEVEL_NAME[level],
    address: `경상북도 ${SIGUNGU[region]} 샘플로 ${i + 1}`,
    homepage,
    source: SAMPLE_SOURCE,
    sourceUpdatedOn: "2026-11-01",
    isActive: active,
  }));
}
