import { describe, expect, it } from "vitest";
import {
  detectRegion,
  mapNeisRow,
  mapSchoolLevel,
  normalizeHomepage,
  parseLoadDate,
  parseNeisPage,
  type NeisSchoolRow,
} from "./neis";

function row(overrides: Partial<NeisSchoolRow> = {}): NeisSchoolRow {
  return {
    ATPT_OFCDC_SC_CODE: "R10",
    SD_SCHUL_CODE: "8750001",
    SCHUL_NM: "테스트중학교",
    SCHUL_KND_SC_NM: "중학교",
    JU_ORG_NM: "경상북도김천교육지원청",
    ORG_RDNMA: "경상북도 김천시 테스트로 1",
    ORG_RDNDA: "(테스트동)",
    HMPG_ADRES: "http://test.example.kr",
    LOAD_DTM: "20261101",
    ...overrides,
  };
}

describe("detectRegion", () => {
  it("관할 교육지원청 이름으로 시군을 판별한다", () => {
    expect(detectRegion("경상북도구미교육지원청", null)).toBe("gumi");
    expect(detectRegion("경상북도칠곡교육지원청", null)).toBe("chilgok");
  });

  it("교육지원청 이름이 없으면 도로명 주소로 판별한다", () => {
    expect(detectRegion(null, "경상북도 경산시 대학로 1")).toBe("gyeongsan");
    expect(detectRegion("경상북도교육청", "경상북도 칠곡군 왜관읍 1")).toBe("chilgok");
  });

  it("파일럿 지역이 아니면 null", () => {
    expect(detectRegion("경상북도포항교육지원청", "경상북도 포항시 북구 1")).toBeNull();
    expect(detectRegion(null, null)).toBeNull();
  });

  it("시군 이름이 다른 단어에 들어 있어도 잘못 판별하지 않는다", () => {
    // '구미'가 도로명에만 들어간 포항 주소
    expect(detectRegion(null, "경상북도 포항시 구미로 1")).toBeNull();
  });
});

describe("mapSchoolLevel", () => {
  it.each([
    ["초등학교", "elementary"],
    ["중학교", "middle"],
    ["방송통신중학교", "middle"],
    ["고등학교", "high"],
    ["특수학교", "special"],
    ["각종학교", "other"],
    [null, "other"],
  ] as const)("%s → %s", (kind, level) => {
    expect(mapSchoolLevel(kind)).toBe(level);
  });
});

describe("normalizeHomepage", () => {
  it("빈 값과 의미 없는 값은 null", () => {
    expect(normalizeHomepage(null)).toBeNull();
    expect(normalizeHomepage("  ")).toBeNull();
    expect(normalizeHomepage("-")).toBeNull();
    expect(normalizeHomepage("http://")).toBeNull();
  });

  it("프로토콜이 없으면 https를 붙인다", () => {
    expect(normalizeHomepage("school.example.kr")).toBe("https://school.example.kr/");
  });

  it("http 주소는 그대로 둔다", () => {
    expect(normalizeHomepage("http://school.example.kr/main")).toBe(
      "http://school.example.kr/main",
    );
  });

  it("도메인 형식이 아니면 null", () => {
    expect(normalizeHomepage("없음")).toBeNull();
  });
});

describe("parseLoadDate", () => {
  it("YYYYMMDD를 날짜로 바꾼다", () => {
    expect(parseLoadDate("20261101")).toBe("2026-11-01");
  });
  it("형식이 다르면 null", () => {
    expect(parseLoadDate("2026-11")).toBeNull();
    expect(parseLoadDate(null)).toBeNull();
  });
});

describe("mapNeisRow", () => {
  it("파일럿 지역 학교를 학교 자료로 바꾼다", () => {
    expect(mapNeisRow(row())).toEqual({
      officeCode: "R10",
      sourceSchoolCode: "8750001",
      name: "테스트중학교",
      region: "gimcheon",
      level: "middle",
      levelSourceName: "중학교",
      address: "경상북도 김천시 테스트로 1 (테스트동)",
      homepage: "http://test.example.kr/",
      source: "나이스 교육정보 개방 포털",
      sourceUpdatedOn: "2026-11-01",
      isActive: true,
    });
  });

  it("파일럿 지역 밖 학교는 null", () => {
    expect(
      mapNeisRow(row({ JU_ORG_NM: "경상북도안동교육지원청", ORG_RDNMA: "경상북도 안동시 1" })),
    ).toBeNull();
  });

  it("주소가 비어도 동작한다", () => {
    const mapped = mapNeisRow(row({ ORG_RDNMA: null, ORG_RDNDA: null }));
    expect(mapped?.address).toBeNull();
    expect(mapped?.region).toBe("gimcheon");
  });
});

describe("parseNeisPage", () => {
  it("정상 응답에서 전체 건수와 행을 꺼낸다", () => {
    const json = {
      schoolInfo: [
        { head: [{ list_total_count: 1 }, { RESULT: { CODE: "INFO-000", MESSAGE: "정상" } }] },
        { row: [row()] },
      ],
    };
    expect(parseNeisPage(json)).toEqual({ total: 1, rows: [row()] });
  });

  it("자료 없음(INFO-200)은 빈 결과", () => {
    expect(parseNeisPage({ RESULT: { CODE: "INFO-200", MESSAGE: "없음" } })).toEqual({
      total: 0,
      rows: [],
    });
  });

  it("인증키 오류 등은 예외", () => {
    expect(() =>
      parseNeisPage({ RESULT: { CODE: "ERROR-290", MESSAGE: "인증키가 유효하지 않습니다." } }),
    ).toThrow("ERROR-290");
  });

  it("알 수 없는 형식은 예외", () => {
    expect(() => parseNeisPage({})).toThrow();
  });
});
