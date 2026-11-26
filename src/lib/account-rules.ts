// 계정 관련 규칙. 서버와 화면이 함께 쓰는 순수 함수만 둔다.

export const ALIAS_MIN = 2;
export const ALIAS_MAX = 12;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

// 운영자로 오해받거나 시스템 문구와 겹치는 별칭. 소문자·공백 제거 후 비교한다.
const RESERVED_ALIASES = [
  "운영자",
  "관리자",
  "운영팀",
  "admin",
  "administrator",
  "탈퇴한회원",
  "알수없음",
  "인증교원",
];

export type AliasCheck = { ok: true; alias: string } | { ok: false; message: string };

/** 별칭: 2~12자, 한글 완성형·영문·숫자만. 앞뒤 공백은 지운다. */
export function checkAlias(raw: unknown): AliasCheck {
  const alias = typeof raw === "string" ? raw.trim().normalize("NFC") : "";
  if (alias.length < ALIAS_MIN || alias.length > ALIAS_MAX) {
    return { ok: false, message: `별칭은 ${ALIAS_MIN}~${ALIAS_MAX}자로 정해 주세요.` };
  }
  if (!/^[가-힣a-zA-Z0-9]+$/.test(alias)) {
    return { ok: false, message: "별칭에는 한글, 영문, 숫자만 쓸 수 있어요. 띄어쓰기도 쓸 수 없어요." };
  }
  const folded = alias.toLowerCase();
  if (RESERVED_ALIASES.some((r) => folded.includes(r))) {
    return { ok: false, message: "운영자나 안내 문구로 오해될 수 있는 별칭은 쓸 수 없어요." };
  }
  return { ok: true, alias };
}

/**
 * 로그인·인증 뒤 돌아갈 주소. 서비스 안 경로만 허용한다.
 * 외부 주소(//evil.com, https://…, /\evil)나 인증 API 경로는 홈으로 바꾼다.
 */
export function safeNextPath(raw: unknown, fallback = "/"): string {
  if (typeof raw !== "string" || raw.length > 512) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(raw)) return fallback;
  if (raw.startsWith("/api/")) return fallback;
  return raw;
}

/** 한국 시간 기준 오늘 날짜(YYYY-MM-DD). 만료일 비교에 쓴다. */
export function todayInKorea(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
}

export type TeacherStatus = "none" | "pending" | "approved" | "rejected" | "expired" | "revoked";

/**
 * 교원 인증의 현재 상태를 하나로 정한다.
 * 자격(credential)이 우선이고, 없으면 가장 최근 신청 상태를 본다.
 * 만료일은 그날 하루까지 유효하다.
 */
export function resolveTeacherStatus(input: {
  credential: { status: "approved" | "revoked" | "expired"; expiresOn: string | null } | null;
  latestRequestStatus: "pending" | "approved" | "rejected" | "expired" | "cancelled" | null;
  today: string;
}): TeacherStatus {
  const { credential, latestRequestStatus, today } = input;
  if (latestRequestStatus === "pending") return "pending";
  if (credential) {
    if (credential.status === "revoked") return "revoked";
    if (credential.status === "expired") return "expired";
    if (credential.expiresOn && credential.expiresOn < today) return "expired";
    return "approved";
  }
  if (latestRequestStatus === "rejected") return "rejected";
  return "none";
}

export const EXPIRY_NOTICE_DAYS = 14;

/** 만료일까지 남은 날 수(만료일 당일 0). 만료일이 없으면 null. */
export function daysUntil(expiresOn: string | null, today: string): number | null {
  if (!expiresOn) return null;
  return Math.round((Date.parse(`${expiresOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** 인증이 유효하고 만료까지 14일 이하로 남았으면 남은 날 수, 아니면 null. */
export function expiringSoon(
  credential: { status: string; expiresOn: string | null } | null,
  today: string,
): number | null {
  if (!credential || credential.status !== "approved") return null;
  const d = daysUntil(credential.expiresOn, today);
  return d !== null && d >= 0 && d <= EXPIRY_NOTICE_DAYS ? d : null;
}
