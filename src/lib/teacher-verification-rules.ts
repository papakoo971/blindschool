// 교원 인증 화면과 서버가 함께 쓰는 값. DB·파일 접근 없음(클라이언트에서도 import 가능).
import type { ClaimedPosition } from "@/db/teacher-schema";

export const CLAIMED_POSITION_OPTIONS: readonly { value: ClaimedPosition; label: string }[] = [
  { value: "teacher", label: "교사" },
  { value: "fixed_term_teacher", label: "기간제 교사" },
  { value: "senior_teacher", label: "수석교사" },
  { value: "vice_principal", label: "교감" },
  { value: "principal", label: "교장" },
  { value: "supervisor", label: "장학사" },
];

export function isClaimedPosition(value: unknown): value is ClaimedPosition {
  return CLAIMED_POSITION_OPTIONS.some((p) => p.value === value);
}
