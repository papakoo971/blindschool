import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/tables";
import { adminAuditLog, posts, reports, schoolErrorReports, schools, session, teacherCredentials, user } from "@/db/tables";
import { daysUntil, expiringSoon } from "./account-rules";
import { createComment, createPost, getPost, listComments } from "./community";
import {
  ModerationError,
  adminCounts,
  closeSchoolError,
  getReportCase,
  listOpenReportCases,
  listOpenSchoolErrors,
  moderate,
  setAccountSuspended,
  submitReport,
  submitSchoolError,
} from "./moderation";
import { checkNote } from "./moderation-rules";
import { sendExpiryNotices } from "./teacher-verification";

describe("규칙", () => {
  it("조치 사유는 2~200자", () => {
    expect(checkNote(" ")).toMatchObject({ ok: false });
    expect(checkNote("식별 정보 포함")).toEqual({ ok: true, note: "식별 정보 포함" });
  });
  it("만료 14일 전부터 안내", () => {
    expect(daysUntil("2026-12-10", "2026-11-26")).toBe(14);
    expect(expiringSoon({ status: "approved", expiresOn: "2026-12-10" }, "2026-11-26")).toBe(14);
    expect(expiringSoon({ status: "approved", expiresOn: "2026-12-11" }, "2026-11-26")).toBeNull();
    expect(expiringSoon({ status: "approved", expiresOn: "2026-11-25" }, "2026-11-26")).toBeNull();
    expect(expiringSoon({ status: "approved", expiresOn: null }, "2026-11-26")).toBeNull();
    expect(expiringSoon({ status: "revoked", expiresOn: "2026-11-30" }, "2026-11-26")).toBeNull();
  });
});

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("신고와 운영 (테스트 DB)", () => {
  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool, schema });
  const created: string[] = [];

  async function makeUser(role: "member" | "admin" = "member") {
    const id = randomUUID();
    await db.insert(user).values({ id, name: `m${id.slice(0, 8)}`, email: `${id}@moderation.test`, emailVerified: true, role });
    created.push(id);
    return id;
  }
  async function makePost(authorId: string) {
    return (
      await createPost(db, {
        authorId,
        clientToken: randomUUID(),
        post: { type: "question", targetRegion: "all", targetPosition: "all", targetLevel: "all", title: "신고 대상 글", body: "본문 내용입니다." },
      })
    ).postId;
  }

  let admin: string;
  beforeAll(async () => {
    admin = await makeUser("admin");
  });
  afterAll(async () => {
    await db.delete(adminAuditLog).where(inArray(adminAuditLog.actorId, created));
    await db.delete(posts).where(inArray(posts.authorId, created));
    await db.delete(schoolErrorReports).where(inArray(schoolErrorReports.reporterId, created));
    await db.delete(user).where(inArray(user.id, created));
    await pool.end();
  });

  it("같은 글을 두 번 신고할 수 없고, 내 글은 신고할 수 없다", async () => {
    const author = await makeUser();
    const r = await makeUser();
    const postId = await makePost(author);
    await submitReport(db, { reporterId: r, targetType: "post", targetId: postId, reason: "spam", detail: null });
    await expect(
      submitReport(db, { reporterId: r, targetType: "post", targetId: postId, reason: "personal_attack", detail: null }),
    ).rejects.toMatchObject({ code: "DUPLICATE" });
    await expect(
      submitReport(db, { reporterId: author, targetType: "post", targetId: postId, reason: "spam", detail: null }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("같은 대상의 신고는 하나로 묶여 사유별 수가 보인다", async () => {
    const author = await makeUser();
    const postId = await makePost(author);
    for (const reason of ["identifying_info", "identifying_info", "spam"] as const) {
      await submitReport(db, { reporterId: await makeUser(), targetType: "post", targetId: postId, reason, detail: "설명" });
    }
    const c = (await listOpenReportCases(db)).find((x) => x.targetType === "post" && x.targetId === postId)!;
    expect(c).toMatchObject({ total: 3, identifying: 2, spam: 1, attack: 0, preview: "신고 대상 글" });
    expect((await adminCounts(db)).reportCases).toBeGreaterThanOrEqual(1);
  });

  it("숨기면 회원에게 보이지 않고 신고가 닫히며, 사유가 기록된다. 복구하면 다시 보인다", async () => {
    const author = await makeUser();
    const postId = await makePost(author);
    await submitReport(db, { reporterId: await makeUser(), targetType: "post", targetId: postId, reason: "identifying_info", detail: null });
    await moderate(db, { actorId: admin, targetType: "post", targetId: postId, action: "hide", note: "학생 이름 포함" });
    expect(await getPost(db, postId)).toBeNull();
    const c = await getReportCase(db, "post", postId);
    expect(c?.content.status).toBe("hidden");
    expect(c?.reports.every((r) => r.status === "resolved")).toBe(true);
    const [log] = await db
      .select()
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.targetType, "post"), eq(adminAuditLog.targetId, String(postId))));
    expect(log).toMatchObject({ action: "content.hidden", reason: "학생 이름 포함", actorId: admin });

    await moderate(db, { actorId: admin, targetType: "post", targetId: postId, action: "restore", note: "이름 지운 것 확인" });
    expect(await getPost(db, postId)).not.toBeNull();
  });

  it("댓글을 숨기면 댓글 수가 줄고, 되살리면 다시 는다", async () => {
    const author = await makeUser();
    const postId = await makePost(author);
    const { commentId } = await createComment(db, { postId, authorId: await makeUser(), clientToken: randomUUID(), body: "문제 댓글" });
    await moderate(db, { actorId: admin, targetType: "comment", targetId: commentId, action: "hide", note: "개인 공격" });
    expect(await listComments(db, postId)).toEqual([]);
    expect((await db.select().from(posts).where(eq(posts.id, postId)))[0].commentCount).toBe(0);
    await moderate(db, { actorId: admin, targetType: "comment", targetId: commentId, action: "restore", note: "오판" });
    expect((await db.select().from(posts).where(eq(posts.id, postId)))[0].commentCount).toBe(1);
  });

  it("기각하면 내용은 그대로 두고 신고만 닫는다", async () => {
    const postId = await makePost(await makeUser());
    await submitReport(db, { reporterId: await makeUser(), targetType: "post", targetId: postId, reason: "spam", detail: null });
    await moderate(db, { actorId: admin, targetType: "post", targetId: postId, action: "dismiss", note: "광고 아님" });
    expect(await getPost(db, postId)).not.toBeNull();
    const rows = await db.select().from(reports).where(and(eq(reports.targetType, "post"), eq(reports.targetId, postId)));
    expect(rows.map((r) => r.status)).toEqual(["dismissed"]);
    expect((await listOpenReportCases(db)).some((x) => x.targetType === "post" && x.targetId === postId)).toBe(false);
  });

  it("이용을 제한하면 세션이 끊기고, 운영자는 제한할 수 없다", async () => {
    const u = await makeUser();
    await db.insert(session).values({ id: randomUUID(), token: randomUUID(), userId: u, expiresAt: new Date(Date.now() + 86_400_000), updatedAt: new Date() });
    await setAccountSuspended(db, { actorId: admin, userId: u, suspended: true, note: "반복 신고" });
    expect((await db.select().from(user).where(eq(user.id, u)))[0].accountStatus).toBe("suspended");
    expect(await db.select().from(session).where(eq(session.userId, u))).toEqual([]);
    await setAccountSuspended(db, { actorId: admin, userId: u, suspended: false, note: "소명 확인" });
    expect((await db.select().from(user).where(eq(user.id, u)))[0].accountStatus).toBe("active");
    await expect(setAccountSuspended(db, { actorId: admin, userId: admin, suspended: true, note: "자기 제한" })).rejects.toBeInstanceOf(
      ModerationError,
    );
  });

  it("학교 정보 오류 제보를 접수하고 처리한다", async () => {
    const r = await makeUser();
    const [s] = await db.select({ id: schools.id }).from(schools).limit(1);
    await submitSchoolError(db, { schoolId: s.id, reporterId: r, field: "homepage", message: "홈페이지 주소가 바뀌었어요." });
    const open = (await listOpenSchoolErrors(db)).filter((x) => x.schoolId === s.id && x.message === "홈페이지 주소가 바뀌었어요.");
    expect(open.length).toBe(1);
    await closeSchoolError(db, { id: open[0].id, actorId: admin, status: "resolved", note: "다음 적재 때 반영 확인" });
    await expect(closeSchoolError(db, { id: open[0].id, actorId: admin, status: "dismissed", note: "다시" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("만료 14일 이내 기간제 회원에게 한 번만 안내 메일을 보낸다", async () => {
    const soon = await makeUser();
    const later = await makeUser();
    const base = { status: "approved" as const, positionCategory: "teacher" as const, isFixedTerm: true, region: "gumi" as const, verifiedAt: new Date() };
    await db.insert(teacherCredentials).values([
      { ...base, userId: soon, expiresOn: "2026-12-05" },
      { ...base, userId: later, expiresOn: "2027-02-28" },
    ]);
    const sent: string[] = [];
    const send = async (to: string) => {
      sent.push(to);
    };
    await sendExpiryNotices(db, send, "2026-11-26");
    await sendExpiryNotices(db, send, "2026-11-27");
    expect(sent.filter((e) => e === `${soon}@moderation.test`)).toHaveLength(1);
    expect(sent).not.toContain(`${later}@moderation.test`);
  });
});
