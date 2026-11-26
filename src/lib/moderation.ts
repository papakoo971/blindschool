// 신고·운영 조치·학교 정보 오류 제보(P1-C). DB 연결을 인자로 받아 테스트에서도 쓴다.
// 운영자 권한은 호출하는 쪽(requireAdmin)이 확인한다. 모든 조치는 사유와 함께 admin_audit_log에 남긴다.
import { and, count, desc, eq, gte, inArray, min, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "@/db/tables";
import {
  comments,
  posts,
  reports,
  schoolErrorReports,
  schools,
  session,
  teacherCredentials,
  teacherVerificationRequests,
  user,
  type ReportReason,
  type ReportTarget,
  type SchoolErrorField,
} from "@/db/tables";
import { recordAudit } from "@/lib/teacher-verification";

export type Db = NodePgDatabase<typeof schema>;

export const REPORT_LIMIT = { windowMinutes: 10, max: 10 };
export const SCHOOL_ERROR_LIMIT = { windowMinutes: 10, max: 5 };

export class ModerationError extends Error {
  constructor(
    message: string,
    readonly code: "NOT_FOUND" | "FORBIDDEN" | "RATE_LIMITED" | "INVALID" | "DUPLICATE",
  ) {
    super(message);
  }
}

async function recent(db: Db, table: typeof reports | typeof schoolErrorReports, reporterId: string, minutes: number) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(table)
    .where(and(eq(table.reporterId, reporterId), gte(table.createdAt, new Date(Date.now() - minutes * 60_000))));
  return n;
}

/** 신고 대상의 작성자와 상태. 없으면 null. */
async function targetInfo(db: Pick<Db, "select">, type: ReportTarget, id: number) {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const table = type === "post" ? posts : comments;
  const [row] = await db
    .select({ authorId: table.authorId, status: table.status })
    .from(table)
    .where(eq(table.id, id))
    .limit(1);
  return row ?? null;
}

// ---------- 회원: 신고 ----------

export async function submitReport(
  db: Db,
  input: { reporterId: string; targetType: ReportTarget; targetId: number; reason: ReportReason; detail: string | null },
): Promise<void> {
  const target = await targetInfo(db, input.targetType, input.targetId);
  if (!target || target.status !== "published") throw new ModerationError("신고할 글을 찾을 수 없어요.", "NOT_FOUND");
  if (target.authorId === input.reporterId) throw new ModerationError("내가 쓴 글은 신고할 수 없어요.", "FORBIDDEN");
  if ((await recent(db, reports, input.reporterId, REPORT_LIMIT.windowMinutes)) >= REPORT_LIMIT.max) {
    throw new ModerationError("짧은 시간에 신고를 너무 많이 했어요. 잠시 후 다시 해 주세요.", "RATE_LIMITED");
  }
  const rows = await db
    .insert(reports)
    .values({ ...input })
    .onConflictDoNothing()
    .returning({ id: reports.id });
  if (rows.length === 0) throw new ModerationError("이미 신고한 글이에요. 운영자가 확인하고 있어요.", "DUPLICATE");
}

// ---------- 운영자: 신고 처리 ----------

/** 접수 상태 신고를 대상별로 묶는다. 신고가 많은 대상, 오래된 대상 순. */
export async function listOpenReportCases(db: Db) {
  const groups = await db
    .select({
      targetType: reports.targetType,
      targetId: reports.targetId,
      total: count(),
      firstAt: min(reports.createdAt),
      identifying: sql<number>`count(*) filter (where ${reports.reason} = 'identifying_info')`.mapWith(Number),
      attack: sql<number>`count(*) filter (where ${reports.reason} = 'personal_attack')`.mapWith(Number),
      spam: sql<number>`count(*) filter (where ${reports.reason} = 'spam')`.mapWith(Number),
    })
    .from(reports)
    .where(eq(reports.status, "open"))
    .groupBy(reports.targetType, reports.targetId)
    .orderBy(desc(count()), min(reports.createdAt));
  const postIds = groups.filter((g) => g.targetType === "post").map((g) => g.targetId);
  const commentIds = groups.filter((g) => g.targetType === "comment").map((g) => g.targetId);
  const postRows = postIds.length
    ? await db.select({ id: posts.id, text: posts.title, status: posts.status }).from(posts).where(inArray(posts.id, postIds))
    : [];
  const commentRows = commentIds.length
    ? await db
        .select({ id: comments.id, text: comments.body, status: comments.status })
        .from(comments)
        .where(inArray(comments.id, commentIds))
    : [];
  const preview = (type: ReportTarget, id: number) =>
    (type === "post" ? postRows : commentRows).find((r) => r.id === id) ?? null;
  return groups.map((g) => {
    const p = preview(g.targetType, g.targetId);
    return { ...g, preview: p ? p.text.slice(0, 80) : "(지워진 내용)", targetStatus: p?.status ?? null };
  });
}

/** 신고 대상 한 건과 그 신고들. 숨긴 내용도 운영자에게는 보인다. */
export async function getReportCase(db: Db, targetType: ReportTarget, targetId: number) {
  if (!Number.isSafeInteger(targetId) || targetId < 1) return null;
  let content: {
    postId: number;
    title: string | null;
    body: string;
    status: "published" | "hidden" | "deleted";
    authorId: string | null;
    authorAlias: string | null;
    createdAt: Date;
  } | null = null;
  if (targetType === "post") {
    const [r] = await db
      .select({ postId: posts.id, title: posts.title, body: posts.body, status: posts.status, authorId: posts.authorId, authorAlias: user.name, createdAt: posts.createdAt })
      .from(posts)
      .leftJoin(user, eq(user.id, posts.authorId))
      .where(eq(posts.id, targetId))
      .limit(1);
    content = r ?? null;
  } else {
    const [r] = await db
      .select({ postId: comments.postId, title: sql<null>`null`, body: comments.body, status: comments.status, authorId: comments.authorId, authorAlias: user.name, createdAt: comments.createdAt })
      .from(comments)
      .leftJoin(user, eq(user.id, comments.authorId))
      .where(eq(comments.id, targetId))
      .limit(1);
    content = r ?? null;
  }
  if (!content) return null;
  const list = await db
    .select({ id: reports.id, reason: reports.reason, detail: reports.detail, status: reports.status, createdAt: reports.createdAt })
    .from(reports)
    .where(and(eq(reports.targetType, targetType), eq(reports.targetId, targetId)))
    .orderBy(desc(reports.createdAt));
  let authorStatus: "active" | "suspended" | null = null;
  if (content.authorId) {
    const [u] = await db.select({ s: user.accountStatus }).from(user).where(eq(user.id, content.authorId)).limit(1);
    authorStatus = u?.s ?? null;
  }
  return { targetType, targetId, content, reports: list, authorStatus };
}

export type ModerationAction = "hide" | "restore" | "dismiss";

/**
 * - hide: 보이는 내용을 숨기고, 접수된 신고를 '조치함'으로 닫는다.
 * - restore: 숨긴 내용을 다시 보이게 한다(작성자가 지운 것은 되살리지 않는다).
 * - dismiss: 문제없다고 보고 접수된 신고를 '기각'으로 닫는다.
 */
export async function moderate(
  db: Db,
  input: { actorId: string; targetType: ReportTarget; targetId: number; action: ModerationAction; note: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    const target = await targetInfo(tx, input.targetType, input.targetId);
    if (!target) throw new ModerationError("대상을 찾을 수 없어요.", "NOT_FOUND");
    const now = new Date();
    const isComment = input.targetType === "comment";
    const table = isComment ? comments : posts;

    if (input.action === "hide") {
      if (target.status !== "published") throw new ModerationError("이미 숨겨졌거나 지워진 내용이에요.", "INVALID");
      await tx.update(table).set({ status: "hidden" }).where(eq(table.id, input.targetId));
      if (isComment) await adjustCommentCount(tx, input.targetId, -1);
    } else if (input.action === "restore") {
      if (target.status !== "hidden") throw new ModerationError("숨긴 내용만 되살릴 수 있어요.", "INVALID");
      await tx.update(table).set({ status: "published" }).where(eq(table.id, input.targetId));
      if (isComment) await adjustCommentCount(tx, input.targetId, 1);
    }
    if (input.action !== "restore") {
      await tx
        .update(reports)
        .set({ status: input.action === "hide" ? "resolved" : "dismissed", resolvedAt: now, resolvedBy: input.actorId })
        .where(and(eq(reports.targetType, input.targetType), eq(reports.targetId, input.targetId), eq(reports.status, "open")));
    }
    await recordAudit(tx, {
      actorId: input.actorId,
      action: { hide: "content.hidden", restore: "content.restored", dismiss: "reports.dismissed" }[input.action],
      targetType: input.targetType,
      targetId: String(input.targetId),
      reason: input.note,
    });
  });
}

async function adjustCommentCount(tx: Pick<Db, "update" | "select">, commentId: number, delta: 1 | -1) {
  const [c] = await tx.select({ postId: comments.postId }).from(comments).where(eq(comments.id, commentId)).limit(1);
  if (!c) return;
  await tx
    .update(posts)
    .set({ commentCount: sql`greatest(${posts.commentCount} + ${delta}, 0)` })
    .where(eq(posts.id, c.postId));
}

// ---------- 운영자: 회원 이용 제한 ----------

export async function setAccountSuspended(
  db: Db,
  input: { actorId: string; userId: string; suspended: boolean; note: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    const [u] = await tx.select({ role: user.role, status: user.accountStatus }).from(user).where(eq(user.id, input.userId)).limit(1);
    if (!u) throw new ModerationError("회원을 찾을 수 없어요.", "NOT_FOUND");
    if (u.role === "admin") throw new ModerationError("운영자 계정은 제한할 수 없어요.", "FORBIDDEN");
    const next = input.suspended ? "suspended" : "active";
    if (u.status === next) throw new ModerationError(input.suspended ? "이미 이용이 제한된 회원이에요." : "제한된 회원이 아니에요.", "INVALID");
    await tx.update(user).set({ accountStatus: next }).where(eq(user.id, input.userId));
    // 제한하면 접속 중인 세션을 모두 끊는다(다음 요청부터 로그아웃 상태).
    if (input.suspended) await tx.delete(session).where(eq(session.userId, input.userId));
    await recordAudit(tx, {
      actorId: input.actorId,
      action: input.suspended ? "user.suspended" : "user.unsuspended",
      targetType: "user",
      targetId: input.userId,
      reason: input.note,
    });
  });
}

/** 운영자 회원 조회(이메일로). 별칭과 상태만 보여 준다. */
export async function findMemberByEmail(db: Db, email: string) {
  const [u] = await db
    .select({ id: user.id, email: user.email, alias: user.name, role: user.role, accountStatus: user.accountStatus, createdAt: user.createdAt })
    .from(user)
    .where(eq(user.email, email.trim().toLowerCase()))
    .limit(1);
  if (!u) return null;
  const [cred] = await db
    .select({ status: teacherCredentials.status, region: teacherCredentials.region, expiresOn: teacherCredentials.expiresOn })
    .from(teacherCredentials)
    .where(eq(teacherCredentials.userId, u.id))
    .limit(1);
  return { ...u, credential: cred ?? null };
}

// ---------- 학교 정보 오류 제보 ----------

export async function submitSchoolError(
  db: Db,
  input: { schoolId: number; reporterId: string; field: SchoolErrorField; message: string },
): Promise<void> {
  const [s] = await db.select({ id: schools.id }).from(schools).where(eq(schools.id, input.schoolId)).limit(1);
  if (!s) throw new ModerationError("학교를 찾을 수 없어요.", "NOT_FOUND");
  if ((await recent(db, schoolErrorReports, input.reporterId, SCHOOL_ERROR_LIMIT.windowMinutes)) >= SCHOOL_ERROR_LIMIT.max) {
    throw new ModerationError("짧은 시간에 제보를 너무 많이 했어요. 잠시 후 다시 해 주세요.", "RATE_LIMITED");
  }
  await db.insert(schoolErrorReports).values(input);
}

export async function listOpenSchoolErrors(db: Db) {
  return db
    .select({
      id: schoolErrorReports.id,
      schoolId: schoolErrorReports.schoolId,
      schoolName: schools.name,
      region: schools.region,
      field: schoolErrorReports.field,
      message: schoolErrorReports.message,
      createdAt: schoolErrorReports.createdAt,
    })
    .from(schoolErrorReports)
    .innerJoin(schools, eq(schools.id, schoolErrorReports.schoolId))
    .where(eq(schoolErrorReports.status, "open"))
    .orderBy(schoolErrorReports.createdAt);
}

export async function closeSchoolError(
  db: Db,
  input: { id: number; actorId: string; status: "resolved" | "dismissed"; note: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx
      .update(schoolErrorReports)
      .set({ status: input.status, resolvedAt: new Date(), resolvedBy: input.actorId, resolutionNote: input.note })
      .where(and(eq(schoolErrorReports.id, input.id), eq(schoolErrorReports.status, "open")))
      .returning({ id: schoolErrorReports.id });
    if (rows.length === 0) throw new ModerationError("이미 처리되었거나 없는 제보예요.", "NOT_FOUND");
    await recordAudit(tx, {
      actorId: input.actorId,
      action: input.status === "resolved" ? "school_error.resolved" : "school_error.dismissed",
      targetType: "school_error_report",
      targetId: String(input.id),
      reason: input.note,
    });
  });
}

// ---------- 운영 첫 화면 ----------

export async function adminCounts(db: Db) {
  const [[v], [r], [e]] = await Promise.all([
    db.select({ n: count() }).from(teacherVerificationRequests).where(eq(teacherVerificationRequests.status, "pending")),
    db
      .select({ n: sql<number>`count(distinct (${reports.targetType}, ${reports.targetId}))`.mapWith(Number) })
      .from(reports)
      .where(eq(reports.status, "open")),
    db.select({ n: count() }).from(schoolErrorReports).where(eq(schoolErrorReports.status, "open")),
  ]);
  return { verifications: v.n, reportCases: r.n, schoolErrors: e.n };
}
