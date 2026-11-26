// 신고·제보 선택지와 입력 규칙. 화면과 서버가 함께 쓴다(DB 접근 없음).
import type { ReportReason, ReportTarget, SchoolErrorField } from "@/db/moderation-schema";

export const REPORT_REASONS: readonly { value: ReportReason; label: string }[] = [
  { value: "identifying_info", label: "학생·학부모·동료를 알아볼 수 있는 정보가 있어요" },
  { value: "personal_attack", label: "특정인을 공격하거나 모욕해요" },
  { value: "spam", label: "같은 글이 반복되거나 광고예요" },
];

export const SCHOOL_ERROR_FIELDS: readonly { value: SchoolErrorField; label: string }[] = [
  { value: "name", label: "학교 이름" },
  { value: "address", label: "주소" },
  { value: "homepage", label: "홈페이지" },
  { value: "level", label: "학교급" },
  { value: "closed", label: "폐교·이전·통합" },
  { value: "other", label: "그 밖의 내용" },
];

export const DETAIL_MAX = 500;
export const NOTE_MIN = 2;
export const NOTE_MAX = 200;

export const asReportReason = (v: unknown) => REPORT_REASONS.find((r) => r.value === v)?.value ?? null;
export const asReportTarget = (v: unknown): ReportTarget | null => (v === "post" || v === "comment" ? v : null);
export const asSchoolErrorField = (v: unknown) => SCHOOL_ERROR_FIELDS.find((f) => f.value === v)?.value ?? null;

export const reasonLabel = (v: ReportReason) => REPORT_REASONS.find((r) => r.value === v)?.label ?? v;
export const fieldLabel = (v: SchoolErrorField) => SCHOOL_ERROR_FIELDS.find((f) => f.value === v)?.label ?? v;

/** 줄바꿈을 지키며 앞뒤 공백을 지운다. 빈 값은 null. */
export function cleanText(raw: unknown, max: number): string | null {
  const s = typeof raw === "string" ? raw.replace(/\r\n/g, "\n").trim() : "";
  if (!s) return null;
  return s.slice(0, max);
}

/** 운영 조치 사유: 2~200자. 신고자·작성자 이름은 쓰지 않도록 화면에서 안내한다. */
export function checkNote(raw: unknown): { ok: true; note: string } | { ok: false; message: string } {
  const note = typeof raw === "string" ? raw.trim() : "";
  if (note.length < NOTE_MIN || note.length > NOTE_MAX) {
    return { ok: false, message: `조치 사유를 ${NOTE_MIN}~${NOTE_MAX}자로 적어 주세요.` };
  }
  return { ok: true, note };
}
