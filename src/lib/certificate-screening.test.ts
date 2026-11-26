import { describe, expect, it } from "vitest";
import {
  detectPosition,
  findConfirmationNumber,
  findPeriodEnd,
  forgeryFlags,
  matchSchools,
  parseKoreanDate,
  screenCertificate,
  type SchoolCandidate,
} from "./certificate-screening";
import { extractPdfFacts } from "./pdf-facts";
import { makeCertificatePdf, type CertificateFields, type FixtureOptions } from "./test-fixtures/certificate-pdf";

const SCHOOLS: SchoolCandidate[] = [
  { id: 1, name: "한빛초등학교", region: "gumi", level: "elementary" },
  { id: 2, name: "한빛초등학교", region: "gyeongsan", level: "elementary" },
  { id: 3, name: "다솜중학교", region: "gimcheon", level: "middle" },
  { id: 4, name: "누리고등학교", region: "gyeongsan", level: "high" },
  { id: 5, name: "누리초등학교", region: "gumi", level: "elementary" },
];
const TODAY = "2026-11-26";

async function screen(
  fields: CertificateFields,
  claimed: Parameters<typeof screenCertificate>[0]["claimedPosition"] = "teacher",
  opts: FixtureOptions = {},
  reused = false,
) {
  const facts = await extractPdfFacts(await makeCertificatePdf(fields, opts));
  return screenCertificate({ facts, claimedPosition: claimed, schools: SCHOOLS, today: TODAY, reusedByAnotherAccount: reused });
}

describe("작은 규칙", () => {
  it("날짜 형식 여러 가지", () => {
    expect(parseKoreanDate("2026. 2. 28.")).toBe("2026-02-28");
    expect(parseKoreanDate("2026년 11월 20일")).toBe("2026-11-20");
    expect(parseKoreanDate("2026-03-01")).toBe("2026-03-01");
    expect(parseKoreanDate("2026. 13. 1.")).toBeNull();
  });
  it("문서확인번호", () => {
    expect(findConfirmationNumber("문서확인번호: 1234-5678-9012-3456")).toBe("1234-5678-9012-3456");
    expect(findConfirmationNumber("발급번호 : 2026-000123")).toBe("2026-000123");
    expect(findConfirmationNumber("확인번호 없음")).toBeNull();
  });
  it("재직기간 끝", () => {
    expect(findPeriodEnd("재직기간: 2025. 3. 1. ~ 2026. 2. 28.")).toEqual({ end: "2026-02-28", ongoing: false });
    expect(findPeriodEnd("재직기간: 2020. 3. 1. ~ 현재")).toEqual({ end: null, ongoing: true });
  });
  it("직위: 항목이 없으면 추측하지 않는다(발급자 '학교장' 오인 방지)", () => {
    expect(detectPosition("소속: 한빛초등학교\n한빛초등학교장")).toEqual({ position: null, isFixedTerm: false });
    expect(detectPosition("직위: 교사(기간제)")).toEqual({ position: "fixed_term_teacher", isFixedTerm: true });
    expect(detectPosition("직급: 교감")).toEqual({ position: "vice_principal", isFixedTerm: false });
    expect(detectPosition("직위: 장학사")).toEqual({ position: "supervisor", isFixedTerm: false });
  });
  it("학교 이름은 가장 긴 이름이 맞는 학교를 고른다", () => {
    expect(matchSchools("소속: 누리고등학교", SCHOOLS).map((s) => s.id)).toEqual([4]);
    expect(matchSchools("소속: 한빛 초등학교", SCHOOLS).map((s) => s.id)).toEqual([1, 2]);
  });
  it("위조 의심 신호", () => {
    expect(forgeryFlags({ eofCount: 2, producer: null, creator: null, creationDate: null, modDate: null }).map((f) => f.code)).toEqual([
      "incremental_edit",
    ]);
    expect(
      forgeryFlags({ eofCount: 1, producer: "Hancom PDF 1.3", creator: "Hwp 2022", creationDate: null, modDate: null }).map((f) => f.code),
    ).toEqual(["editor_tool"]);
  });
});

describe("PDF 자동 심사", () => {
  it("모든 확인을 통과하면 ready이고 지역·직위가 채워진다", async () => {
    const r = await screen({ school: "다솜중학교", position: "교사" });
    expect(r.flags).toEqual([]);
    expect(r.outcome).toBe("ready");
    expect(r.extracted).toMatchObject({
      region: "gimcheon",
      positionCategory: "teacher",
      confirmationNumber: "1234-5678-9012-3456",
      issuedOn: "2026-11-20",
      isFixedTerm: false,
    });
  });

  it("기간제는 재직 기간 끝을 만료일로 읽는다", async () => {
    const r = await screen(
      { school: "누리고등학교", position: "교사(기간제)", period: "2026. 3. 1. ~ 2027. 2. 28." },
      "fixed_term_teacher",
    );
    expect(r.outcome).toBe("ready");
    expect(r.extracted).toMatchObject({ isFixedTerm: true, periodEnd: "2027-02-28", region: "gyeongsan" });
  });

  it("주민등록번호 뒷자리가 보이면 자동 반려", async () => {
    const r = await screen({ rrn: "800101-1234567" });
    expect(r.outcome).toBe("auto_reject");
    expect(r.rejectReason).toContain("주민등록번호");
  });

  it("재직증명서가 아니면 자동 반려", async () => {
    const facts = await extractPdfFacts(await makeCertificatePdf({ extraLines: [] }));
    const r = screenCertificate({
      facts: { ...facts, text: "경력 확인서\n성명: 홍길동\n소속: 다솜중학교" + "-".repeat(20) },
      claimedPosition: "teacher",
      schools: SCHOOLS,
      today: TODAY,
      reusedByAnotherAccount: false,
    });
    expect(r.outcome).toBe("auto_reject");
    expect(r.rejectReason).toContain("재직증명서가 아니에요");
  });

  it("발급 90일이 지났으면 자동 반려", async () => {
    const r = await screen({ issuedOn: "2026년 5월 1일", school: "다솜중학교" });
    expect(r.outcome).toBe("auto_reject");
    expect(r.rejectReason).toContain("90일");
  });

  it("재직 기간이 끝났으면 자동 반려", async () => {
    const r = await screen({ period: "2025. 3. 1. ~ 2026. 2. 28.", school: "다솜중학교" }, "fixed_term_teacher");
    expect(r.outcome).toBe("auto_reject");
    expect(r.rejectReason).toContain("재직 기간");
  });

  it("다른 계정이 쓴 문서면 자동 반려", async () => {
    const r = await screen({ school: "다솜중학교" }, "teacher", {}, true);
    expect(r.outcome).toBe("auto_reject");
    expect(r.rejectReason).toContain("다른 계정");
  });

  it("고른 직위와 문서 직위가 다르면 운영자 확인", async () => {
    const r = await screen({ school: "다솜중학교", position: "교감" }, "teacher");
    expect(r.outcome).toBe("needs_review");
    expect(r.flags.map((f) => f.code)).toContain("position_mismatch");
  });

  it("같은 이름 학교가 여러 지역에 있으면 운영자가 지역을 고른다", async () => {
    const r = await screen({ school: "한빛초등학교" });
    expect(r.outcome).toBe("needs_review");
    expect(r.flags.map((f) => f.code)).toContain("school_ambiguous");
    expect(r.extracted.region).toBeNull();
  });

  it("파일럿 지역 학교가 아니면 운영자 확인", async () => {
    const r = await screen({ school: "서울중앙고등학교" });
    expect(r.flags.map((f) => f.code)).toContain("school_not_found");
  });

  it("장학사는 교육지원청 이름으로 지역을 정한다", async () => {
    const r = await screen({ school: "경상북도칠곡교육지원청", position: "장학사" }, "supervisor");
    expect(r.outcome).toBe("ready");
    expect(r.extracted).toMatchObject({ region: "chilgok", positionCategory: "supervisor" });
  });

  it("문서확인번호가 없으면 운영자 확인", async () => {
    const r = await screen({ school: "다솜중학교", confirmationNumber: "" });
    expect(r.flags.map((f) => f.code)).toContain("no_confirmation_number");
    expect(r.outcome).toBe("needs_review");
  });

  it("발급 뒤 고친 흔적이나 편집 프로그램 흔적이 있으면 운영자 확인", async () => {
    const edited = await screen({ school: "다솜중학교" }, "teacher", { incrementalEdit: true });
    expect(edited.flags.map((f) => f.code)).toContain("incremental_edit");
    expect(edited.outcome).toBe("needs_review");
    const hwp = await screen({ school: "다솜중학교" }, "teacher", { producer: "Hancom PDF", creator: "Hwp 2024" });
    expect(hwp.flags.map((f) => f.code)).toContain("editor_tool");
  });

  it("글자가 없는 PDF(스캔)는 운영자 확인", async () => {
    const r = await screen({}, "teacher", { noText: true });
    expect(r.outcome).toBe("needs_review");
    expect(r.flags.map((f) => f.code)).toContain("no_text");
  });

  it("심사 결과에 이름은 들어가지 않는다", async () => {
    const r = await screen({ name: "김비밀", school: "다솜중학교" });
    expect(JSON.stringify(r)).not.toContain("김비밀");
  });
});
