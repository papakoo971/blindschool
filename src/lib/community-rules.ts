// 게시판 입력 규칙과 선택지. 화면(클라이언트)과 서버가 함께 쓴다. DB 접근 없음.
import type { LevelTarget, PositionTarget, PostType, RegionTarget } from "@/db/community-schema";

export const TITLE_MIN = 2;
export const TITLE_MAX = 100;
export const BODY_MIN = 5;
export const BODY_MAX = 5000;
export const COMMENT_MAX = 2000;
export const POSTS_PAGE_SIZE = 20;

export const POST_TYPES: readonly { value: PostType; label: string }[] = [
  { value: "question", label: "질문" },
  { value: "info", label: "정보 공유" },
  { value: "story", label: "경험담" },
];

export const REGION_TARGETS: readonly { value: RegionTarget; label: string }[] = [
  { value: "all", label: "전체 지역" },
  { value: "gumi", label: "구미시" },
  { value: "gimcheon", label: "김천시" },
  { value: "gyeongsan", label: "경산시" },
  { value: "chilgok", label: "칠곡군" },
];

export const POSITION_TARGETS: readonly { value: PositionTarget; label: string }[] = [
  { value: "all", label: "전체 직위" },
  { value: "teacher", label: "교사" },
  { value: "senior_teacher", label: "수석교사" },
  { value: "administrator", label: "교감·교장" },
  { value: "supervisor", label: "교육전문직" },
];

export const LEVEL_TARGETS: readonly { value: LevelTarget; label: string }[] = [
  { value: "all", label: "전체 학교급" },
  { value: "elementary", label: "초등학교" },
  { value: "middle", label: "중학교" },
  { value: "high", label: "고등학교" },
  { value: "special", label: "특수학교" },
  { value: "other", label: "기타 학교" },
];

function oneOf<T extends string>(options: readonly { value: T }[], value: unknown): T | null {
  return options.find((o) => o.value === value)?.value ?? null;
}
export const asPostType = (v: unknown) => oneOf(POST_TYPES, v);
export const asRegionTarget = (v: unknown) => oneOf(REGION_TARGETS, v);
export const asPositionTarget = (v: unknown) => oneOf(POSITION_TARGETS, v);
export const asLevelTarget = (v: unknown) => oneOf(LEVEL_TARGETS, v);

export const labelOf = <T extends string>(options: readonly { value: T; label: string }[], v: T) =>
  options.find((o) => o.value === v)?.label ?? v;

export type PostInput = {
  type: PostType;
  targetRegion: RegionTarget;
  targetPosition: PositionTarget;
  targetLevel: LevelTarget;
  title: string;
  body: string;
};

export type FieldErrors = Partial<Record<keyof PostInput, string>>;

/** 글 입력을 검사한다. 줄바꿈은 지키고 앞뒤 공백만 지운다. */
export function validatePost(raw: Record<string, unknown>): { ok: true; value: PostInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const type = asPostType(raw.type);
  const targetRegion = asRegionTarget(raw.targetRegion);
  const targetPosition = asPositionTarget(raw.targetPosition);
  const targetLevel = asLevelTarget(raw.targetLevel);
  const title = typeof raw.title === "string" ? raw.title.trim().replace(/\s+/g, " ") : "";
  const body = typeof raw.body === "string" ? raw.body.replace(/\r\n/g, "\n").trim() : "";
  if (!type) errors.type = "글 종류를 골라 주세요.";
  if (!targetRegion) errors.targetRegion = "지역을 골라 주세요.";
  if (!targetPosition) errors.targetPosition = "직위를 골라 주세요.";
  if (!targetLevel) errors.targetLevel = "학교급을 골라 주세요.";
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) errors.title = `제목은 ${TITLE_MIN}~${TITLE_MAX}자로 써 주세요.`;
  if (body.length < BODY_MIN || body.length > BODY_MAX) errors.body = `본문은 ${BODY_MIN}~${BODY_MAX.toLocaleString("ko-KR")}자로 써 주세요.`;
  if (Object.keys(errors).length > 0 || !type || !targetRegion || !targetPosition || !targetLevel) {
    return { ok: false, errors };
  }
  return { ok: true, value: { type, targetRegion, targetPosition, targetLevel, title, body } };
}

export function validateComment(raw: unknown): { ok: true; value: string } | { ok: false; message: string } {
  const body = typeof raw === "string" ? raw.replace(/\r\n/g, "\n").trim() : "";
  if (body.length < 1) return { ok: false, message: "댓글을 써 주세요." };
  if (body.length > COMMENT_MAX) return { ok: false, message: `댓글은 ${COMMENT_MAX.toLocaleString("ko-KR")}자까지 쓸 수 있어요.` };
  return { ok: true, value: body };
}

export type PostFilters = {
  region: RegionTarget; // all = 조건 없음
  position: PositionTarget;
  level: LevelTarget;
  type: PostType | null;
  page: number;
};

type RawParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parsePostFilters(params: RawParams): PostFilters {
  const page = Number.parseInt(first(params.page) ?? "", 10);
  return {
    region: asRegionTarget(first(params.region)) ?? "all",
    position: asPositionTarget(first(params.position)) ?? "all",
    level: asLevelTarget(first(params.level)) ?? "all",
    type: asPostType(first(params.type)),
    page: Number.isFinite(page) && page >= 1 ? page : 1,
  };
}

export function postFiltersHref(f: Partial<PostFilters>, base = "/community"): string {
  const p = new URLSearchParams();
  if (f.region && f.region !== "all") p.set("region", f.region);
  if (f.position && f.position !== "all") p.set("position", f.position);
  if (f.level && f.level !== "all") p.set("level", f.level);
  if (f.type) p.set("type", f.type);
  if (f.page && f.page > 1) p.set("page", String(f.page));
  const qs = p.toString();
  return qs ? `${base}?${qs}` : base;
}

export function hasPostFilters(f: PostFilters): boolean {
  return f.region !== "all" || f.position !== "all" || f.level !== "all" || f.type !== null;
}
