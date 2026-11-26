// 재직증명서 자동 심사 규칙. 순수 함수만 둔다(PDF 읽기·DB 조회는 호출하는 쪽).
//
// 결과
// - auto_reject: 사람 없이 바로 반려(주민번호 노출, 증명서 아님, 오래된 발급, 재직 종료 등)
// - ready: 모든 확인을 통과. 운영자는 발급처 진위확인만 하고 승인한다(미리 채운 값 사용).
// - needs_review: 자동으로 판단할 수 없거나 위조 의심 신호가 있다. 운영자가 직접 본다.
//
// 진위확인(발급처에서 문서확인번호 조회)은 공개 API를 찾지 못해 자동화하지 않는다.
// 승인에는 언제나 운영자의 진위확인이 필요하다(사용자 결정, 2026-11-26).
import type { Region, SchoolLevel } from "@/db/schema";
import type { ClaimedPosition, PositionCategory } from "@/db/teacher-schema";
import type { PdfFacts } from "@/lib/pdf-facts";

export const MAX_ISSUE_AGE_DAYS = 90;

export type SchoolCandidate = { id: number; name: string; region: Region; level: SchoolLevel };

export type ScreeningFlag = { code: string; message: string };

export type ScreeningResult = {
  outcome: "auto_reject" | "ready" | "needs_review";
  rejectReason: string | null; // auto_reject일 때 신청자에게 보이는 사유
  flags: ScreeningFlag[]; // 운영자에게 보이는 확인 사항
  extracted: {
    detectedPosition: ClaimedPosition | null;
    positionCategory: PositionCategory | null;
    isFixedTerm: boolean;
    periodEnd: string | null; // YYYY-MM-DD
    issuedOn: string | null; // YYYY-MM-DD
    confirmationNumber: string | null;
    school: SchoolCandidate | null;
    region: Region | null;
  };
};

const RRN_FULL = /(?<!\d)\d{6}\s*-\s*[1-8]\d{6}(?!\d)/;

const OFFICE_REGIONS: [string, Region][] = [
  ["구미교육지원청", "gumi"],
  ["김천교육지원청", "gimcheon"],
  ["경산교육지원청", "gyeongsan"],
  ["칠곡교육지원청", "chilgok"],
];

// 문서를 만들거나 고친 프로그램 이름에 이런 말이 있으면 발급 시스템 원본이 아닐 가능성이 있다.
const EDITOR_HINTS = [
  "word",
  "hwp",
  "hancom",
  "한글",
  "powerpoint",
  "excel",
  "photoshop",
  "illustrator",
  "ilovepdf",
  "smallpdf",
  "pdfescape",
  "sejda",
  "canva",
  "foxit phantom",
  "acrobat pro",
  "pdf-xchange editor",
];

/** "2026. 2. 28.", "2026-02-28", "2026년 2월 28일" → "2026-02-28" */
export function parseKoreanDate(raw: string): string | null {
  const m = raw.match(/(\d{4})\s*(?:[.\-/년])\s*(\d{1,2})\s*(?:[.\-/월])\s*(\d{1,2})/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** 문서확인번호·발급번호. 숫자와 하이픈 8자 이상. */
export function findConfirmationNumber(text: string): string | null {
  const m = text.match(/(?:문서\s*확인\s*번호|발급\s*확인\s*번호|발급\s*번호|확인\s*번호)\s*[:：]?\s*([0-9A-Z][0-9A-Z\- ]{6,}[0-9A-Z])/i);
  if (!m) return null;
  const normalized = m[1].replace(/\s+/g, "").toUpperCase();
  return normalized.replace(/-/g, "").length >= 8 ? normalized : null;
}

function findLabeledDate(text: string, labels: string[]): string | null {
  for (const label of labels) {
    const m = text.match(new RegExp(`${label}\\s*[:：]?\\s*([^\\n]{6,20})`));
    const d = m ? parseKoreanDate(m[1]) : null;
    if (d) return d;
  }
  return null;
}

/** 재직기간 "2025. 3. 1. ~ 2026. 2. 28." 의 끝 날짜. "현재"면 null. */
export function findPeriodEnd(text: string): { end: string | null; ongoing: boolean } {
  const m = text.match(/(?:재직\s*기간|근무\s*기간|임용\s*기간|계약\s*기간)\s*[:：]?\s*([^\n]+)/);
  if (!m) return { end: null, ongoing: false };
  const parts = m[1].split(/~|∼|부터|-(?=\s*\d{4})/);
  const tail = parts.length > 1 ? parts[parts.length - 1] : "";
  if (/현재|재직\s*중/.test(tail)) return { end: null, ongoing: true };
  return { end: parseKoreanDate(tail), ongoing: false };
}

/**
 * 문서의 "직위:"(직급·직명·직종) 항목에서 직위를 읽는다. 더 구체적인 것부터 찾는다.
 * 항목이 없으면 추측하지 않는다(발급자 줄의 "○○학교장"을 교장으로 오인하지 않도록).
 */
export function detectPosition(text: string): { position: ClaimedPosition | null; isFixedTerm: boolean } {
  const fixed = /기간제|계약제/.test(text);
  const line = text.match(/(?:직\s*위|직\s*급|직\s*명|직\s*종)\s*[:：]?\s*([^\n]+)/)?.[1];
  if (!line) return { position: null, isFixedTerm: fixed };
  if (/수석\s*교사/.test(line)) return { position: "senior_teacher", isFixedTerm: false };
  if (/교\s*장/.test(line)) return { position: "principal", isFixedTerm: false };
  if (/교\s*감/.test(line)) return { position: "vice_principal", isFixedTerm: false };
  if (/장학(?:사|관)|교육\s*연구(?:사|관)/.test(line)) return { position: "supervisor", isFixedTerm: false };
  if (/교\s*사|교\s*원/.test(line)) return { position: fixed ? "fixed_term_teacher" : "teacher", isFixedTerm: fixed };
  return { position: null, isFixedTerm: fixed };
}

export function categoryOf(position: ClaimedPosition): PositionCategory {
  if (position === "senior_teacher") return "senior_teacher";
  if (position === "vice_principal" || position === "principal") return "administrator";
  if (position === "supervisor") return "supervisor";
  return "teacher";
}

/** 글에 나온 학교 이름을 파일럿 학교 목록에서 찾는다. 가장 긴 이름이 맞는 학교를 고른다. */
export function matchSchools(text: string, candidates: SchoolCandidate[]): SchoolCandidate[] {
  const compact = text.replace(/\s+/g, "");
  const hits = candidates.filter((c) => compact.includes(c.name.replace(/\s+/g, "")));
  if (hits.length === 0) return [];
  const longest = Math.max(...hits.map((h) => h.name.length));
  return hits.filter((h) => h.name.length === longest);
}

export function regionFromOffice(text: string): Region | null {
  const compact = text.replace(/\s+/g, "");
  return OFFICE_REGIONS.find(([name]) => compact.includes(name))?.[1] ?? null;
}

export function forgeryFlags(facts: Pick<PdfFacts, "eofCount" | "producer" | "creator" | "creationDate" | "modDate">): ScreeningFlag[] {
  const flags: ScreeningFlag[] = [];
  if (facts.eofCount > 1) {
    flags.push({ code: "incremental_edit", message: "발급 뒤에 덧붙여 다시 저장한 흔적이 있어요(증분 저장)." });
  }
  const tool = `${facts.producer ?? ""} ${facts.creator ?? ""}`.toLowerCase();
  const hint = EDITOR_HINTS.find((h) => tool.includes(h));
  if (hint) {
    flags.push({ code: "editor_tool", message: `문서 편집 프로그램으로 만든 흔적이 있어요(${facts.producer ?? facts.creator}).` });
  }
  if (facts.creationDate && facts.modDate && facts.creationDate.slice(0, 16) !== facts.modDate.slice(0, 16)) {
    flags.push({ code: "modified_after_creation", message: "만든 시각과 고친 시각이 달라요." });
  }
  return flags;
}

export function screenCertificate(input: {
  facts: PdfFacts;
  claimedPosition: ClaimedPosition;
  schools: SchoolCandidate[];
  today: string; // YYYY-MM-DD
  reusedByAnotherAccount: boolean;
}): ScreeningResult {
  const { facts, claimedPosition, today } = input;
  const text = facts.text;
  const flags: ScreeningFlag[] = [];
  const empty: ScreeningResult["extracted"] = {
    detectedPosition: null,
    positionCategory: null,
    isFixedTerm: claimedPosition === "fixed_term_teacher",
    periodEnd: null,
    issuedOn: null,
    confirmationNumber: null,
    school: null,
    region: null,
  };
  const reject = (reason: string, extracted = empty): ScreeningResult => ({
    outcome: "auto_reject",
    rejectReason: reason,
    flags,
    extracted,
  });

  // 1) 글자를 읽을 수 없는 PDF(스캔 이미지)는 사람이 본다.
  if (text.replace(/\s/g, "").length < 20) {
    flags.push({ code: "no_text", message: "글자를 읽을 수 없는 PDF예요(스캔 이미지). 직접 확인해 주세요." });
    flags.push(...forgeryFlags(facts));
    return { outcome: "needs_review", rejectReason: null, flags, extracted: empty };
  }

  // 2) 바로 반려할 것
  if (RRN_FULL.test(text)) return reject("주민등록번호 뒷자리가 보여요. 뒷자리를 가린 문서로 다시 신청해 주세요.");
  if (!/재\s*직/.test(text) || !/증\s*명/.test(text)) return reject("재직증명서가 아니에요. 재직증명서 PDF로 다시 신청해 주세요.");
  if (input.reusedByAnotherAccount) return reject("이미 다른 계정의 인증에 쓰인 문서예요.");

  const issuedOn = findLabeledDate(text, ["발급\\s*일(?:자)?", "발\\s*급", "증명\\s*일"]);
  if (issuedOn) {
    const age = daysBetween(issuedOn, today);
    if (age > MAX_ISSUE_AGE_DAYS) {
      return reject(`발급한 지 ${MAX_ISSUE_AGE_DAYS}일이 지난 문서예요. 새로 발급받아 다시 신청해 주세요.`);
    }
    if (age < -1) flags.push({ code: "future_issue_date", message: "발급일이 오늘보다 뒤예요." });
  } else {
    flags.push({ code: "no_issue_date", message: "발급일을 찾지 못했어요." });
  }

  const { position: detectedPosition, isFixedTerm: textFixedTerm } = detectPosition(text);
  const isFixedTerm = textFixedTerm || claimedPosition === "fixed_term_teacher";
  const period = findPeriodEnd(text);
  if (period.end && period.end < today) {
    return reject("재직 기간이 이미 끝난 문서예요.");
  }

  // 3) 운영자가 볼 것
  const confirmationNumber = findConfirmationNumber(text);
  if (!confirmationNumber) {
    flags.push({
      code: "no_confirmation_number",
      message: "문서확인번호(발급번호)를 찾지 못했어요. 발급처에 다른 방법으로 진위를 확인해야 해요.",
    });
  }

  if (!detectedPosition) {
    flags.push({ code: "position_not_found", message: "문서에서 직위를 찾지 못했어요." });
  } else if (categoryOf(detectedPosition) !== categoryOf(claimedPosition)) {
    flags.push({ code: "position_mismatch", message: "신청자가 고른 직위와 문서의 직위가 달라요." });
  }

  if (isFixedTerm && !period.end) {
    flags.push({ code: "fixed_term_no_end", message: "기간제인데 재직 기간 종료일을 찾지 못했어요." });
  }

  const matches = matchSchools(text, input.schools);
  let school: SchoolCandidate | null = null;
  let region: Region | null = null;
  if (matches.length === 1) {
    school = matches[0];
    region = school.region;
  } else if (matches.length > 1) {
    flags.push({ code: "school_ambiguous", message: "같은 이름의 학교가 여러 지역에 있어요. 지역을 직접 골라 주세요." });
  } else {
    region = regionFromOffice(text);
    if (!region) {
      flags.push({
        code: "school_not_found",
        message: "파일럿 지역(구미·김천·경산·칠곡) 학교나 교육지원청을 찾지 못했어요.",
      });
    }
  }

  flags.push(...forgeryFlags(facts));

  const positionForCategory = detectedPosition ?? claimedPosition;
  return {
    outcome: flags.length === 0 ? "ready" : "needs_review",
    rejectReason: null,
    flags,
    extracted: {
      detectedPosition,
      positionCategory: categoryOf(positionForCategory),
      isFixedTerm,
      periodEnd: period.end,
      issuedOn,
      confirmationNumber,
      school,
      region,
    },
  };
}
