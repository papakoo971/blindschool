import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/tables";
import { adminAuditLog, teacherCredentials, teacherVerificationRequests, user } from "@/db/tables";
import {
  VerificationError,
  approveRequest,
  cancelOwnRequest,
  categoryFor,
  expireStale,
  getTeacherState,
  listPendingRequests,
  rejectRequest,
  revokeCredential,
  submitVerificationRequest,
  sweepOrphanFiles,
} from "./teacher-verification";

const pdf = Buffer.from("%PDF-1.7\n%%EOF\n", "latin1");

describe("categoryFor", () => {
  it("기간제는 교사, 교감·교장은 관리자로 묶는다", () => {
    expect(categoryFor("fixed_term_teacher")).toBe("teacher");
    expect(categoryFor("vice_principal")).toBe("administrator");
    expect(categoryFor("principal")).toBe("administrator");
    expect(categoryFor("supervisor")).toBe("supervisor");
  });
});

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("교원 인증 흐름 (테스트 DB)", () => {
  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool, schema });
  const created: string[] = [];
  let dir: string;
  const prev = { STORAGE_DIR: process.env.STORAGE_DIR, KEY: process.env.VERIFICATION_FILE_KEY };

  const fileOf = (key: string) => path.join(dir, "verification", key);

  async function makeUser(role: "member" | "admin" = "member") {
    const id = randomUUID();
    await db.insert(user).values({
      id,
      name: `t${id.slice(0, 8)}`,
      email: `${id}@test.local`,
      emailVerified: true,
      role,
    });
    created.push(id);
    return id;
  }
  async function fileKeyOf(requestId: number) {
    const [r] = await db
      .select({ fileKey: teacherVerificationRequests.fileKey })
      .from(teacherVerificationRequests)
      .where(eq(teacherVerificationRequests.id, requestId));
    return r.fileKey;
  }

  let admin: string;
  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "bs-tv-"));
    process.env.STORAGE_DIR = dir;
    process.env.VERIFICATION_FILE_KEY = randomBytes(32).toString("base64");
    admin = await makeUser("admin");
  });
  beforeEach(async () => {
    // 다른 테스트 회원의 검토 중 신청이 목록 검사에 섞이지 않게 비운다.
    await db.delete(teacherVerificationRequests).where(inArray(teacherVerificationRequests.userId, created));
  });
  afterAll(async () => {
    await db.delete(adminAuditLog).where(inArray(adminAuditLog.actorId, created));
    await db.delete(user).where(inArray(user.id, created));
    await pool.end();
    rmSync(dir, { recursive: true, force: true });
    process.env.STORAGE_DIR = prev.STORAGE_DIR;
    process.env.VERIFICATION_FILE_KEY = prev.KEY;
  });

  it("신청하면 검토 중이 되고 암호화 파일이 생긴다", async () => {
    const u = await makeUser();
    expect((await getTeacherState(db, u)).status).toBe("none");
    const { requestId } = await submitVerificationRequest(db, { userId: u, claimedPosition: "teacher", bytes: pdf });
    expect((await getTeacherState(db, u)).status).toBe("pending");
    const key = await fileKeyOf(requestId);
    expect(key && existsSync(fileOf(key))).toBe(true);
  });

  it("PDF가 아니면 저장하지 않는다", async () => {
    const u = await makeUser();
    await expect(
      submitVerificationRequest(db, { userId: u, claimedPosition: "teacher", bytes: Buffer.from("hello") }),
    ).rejects.toMatchObject({ code: "INVALID_FILE" });
    expect((await getTeacherState(db, u)).status).toBe("none");
  });

  it("검토 중 신청이 있으면 다시 낼 수 없고, 남는 파일도 없다", async () => {
    const u = await makeUser();
    await submitVerificationRequest(db, { userId: u, claimedPosition: "teacher", bytes: pdf });
    const before = existsSync(path.join(dir, "verification"))
      ? (await import("node:fs")).readdirSync(path.join(dir, "verification")).length
      : 0;
    await expect(
      submitVerificationRequest(db, { userId: u, claimedPosition: "teacher", bytes: pdf }),
    ).rejects.toMatchObject({ code: "ALREADY_PENDING" });
    const after = (await import("node:fs")).readdirSync(path.join(dir, "verification")).length;
    expect(after).toBe(before);
  });

  it("검토 목록에는 별칭이 없다", async () => {
    const u = await makeUser();
    await submitVerificationRequest(db, { userId: u, claimedPosition: "senior_teacher", bytes: pdf });
    const list = await listPendingRequests(db);
    const mine = list.find((r) => r.email === `${u}@test.local`);
    expect(mine).toBeDefined();
    expect(Object.keys(mine!)).not.toContain("name");
  });

  it("승인하면 자격이 생기고, 파일이 지워지고, 기록이 남는다", async () => {
    const u = await makeUser();
    const { requestId } = await submitVerificationRequest(db, {
      userId: u,
      claimedPosition: "fixed_term_teacher",
      bytes: pdf,
    });
    const key = (await fileKeyOf(requestId))!;
    await approveRequest(db, {
      requestId,
      reviewerId: admin,
      region: "gimcheon",
      positionCategory: "teacher",
      isFixedTerm: true,
      expiresOn: "2099-02-28",
    });
    const state = await getTeacherState(db, u);
    expect(state.status).toBe("approved");
    expect(state.credential).toMatchObject({ region: "gimcheon", isFixedTerm: true, expiresOn: "2099-02-28" });
    expect(await fileKeyOf(requestId)).toBeNull();
    expect(existsSync(fileOf(key))).toBe(false);
    const logs = await db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, String(requestId)));
    expect(logs.map((l) => l.action)).toContain("verification.approved");
  });

  it("기간제를 종료일 없이 승인할 수 없다", async () => {
    const u = await makeUser();
    const { requestId } = await submitVerificationRequest(db, {
      userId: u,
      claimedPosition: "fixed_term_teacher",
      bytes: pdf,
    });
    await expect(
      approveRequest(db, {
        requestId,
        reviewerId: admin,
        region: "gumi",
        positionCategory: "teacher",
        isFixedTerm: true,
        expiresOn: null,
      }),
    ).rejects.toBeInstanceOf(VerificationError);
    expect((await getTeacherState(db, u)).status).toBe("pending");
  });

  it("반려하면 사유가 남고 파일이 지워지며, 다시 신청할 수 있다", async () => {
    const u = await makeUser();
    const { requestId } = await submitVerificationRequest(db, { userId: u, claimedPosition: "teacher", bytes: pdf });
    const key = (await fileKeyOf(requestId))!;
    await rejectRequest(db, { requestId, reviewerId: admin, reason: "주민등록번호 뒷자리가 보여요" });
    const state = await getTeacherState(db, u);
    expect(state.status).toBe("rejected");
    expect(state.latestRequest?.rejectReason).toBe("주민등록번호 뒷자리가 보여요");
    expect(existsSync(fileOf(key))).toBe(false);
    await submitVerificationRequest(db, { userId: u, claimedPosition: "teacher", bytes: pdf });
    expect((await getTeacherState(db, u)).status).toBe("pending");
  });

  it("이미 처리된 신청은 다시 처리할 수 없다", async () => {
    const u = await makeUser();
    const { requestId } = await submitVerificationRequest(db, { userId: u, claimedPosition: "teacher", bytes: pdf });
    await rejectRequest(db, { requestId, reviewerId: admin, reason: "문서 내용을 확인할 수 없어요" });
    await expect(
      approveRequest(db, {
        requestId,
        reviewerId: admin,
        region: "gumi",
        positionCategory: "teacher",
        isFixedTerm: false,
        expiresOn: null,
      }),
    ).rejects.toMatchObject({ code: "NOT_PENDING" });
  });

  it("신청자가 취소하면 파일이 바로 지워진다", async () => {
    const u = await makeUser();
    const { requestId } = await submitVerificationRequest(db, { userId: u, claimedPosition: "teacher", bytes: pdf });
    const key = (await fileKeyOf(requestId))!;
    expect(await cancelOwnRequest(db, u)).toBe(true);
    expect(existsSync(fileOf(key))).toBe(false);
    expect((await getTeacherState(db, u)).status).toBe("none");
    expect(await cancelOwnRequest(db, u)).toBe(false);
  });

  it("자격을 취소하면 revoked가 된다", async () => {
    const u = await makeUser();
    const { requestId } = await submitVerificationRequest(db, { userId: u, claimedPosition: "principal", bytes: pdf });
    await approveRequest(db, {
      requestId,
      reviewerId: admin,
      region: "chilgok",
      positionCategory: "administrator",
      isFixedTerm: false,
      expiresOn: null,
    });
    expect(await revokeCredential(db, { userId: u, actorId: admin, reason: "허위 신청" })).toBe(true);
    expect((await getTeacherState(db, u)).status).toBe("revoked");
  });

  it("정리 작업: 30일 지난 신청은 만료·파일 삭제, 종료일 지난 자격은 만료", async () => {
    const stale = await makeUser();
    const { requestId } = await submitVerificationRequest(db, { userId: stale, claimedPosition: "teacher", bytes: pdf });
    const key = (await fileKeyOf(requestId))!;
    await db
      .update(teacherVerificationRequests)
      .set({ submittedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) })
      .where(eq(teacherVerificationRequests.id, requestId));

    const ft = await makeUser();
    const r2 = await submitVerificationRequest(db, { userId: ft, claimedPosition: "fixed_term_teacher", bytes: pdf });
    await approveRequest(db, {
      requestId: r2.requestId,
      reviewerId: admin,
      region: "gyeongsan",
      positionCategory: "teacher",
      isFixedTerm: true,
      expiresOn: "2020-02-28",
    });

    const result = await expireStale(db);
    expect(result.expiredRequests).toBeGreaterThanOrEqual(1);
    expect(existsSync(fileOf(key))).toBe(false);
    expect((await getTeacherState(db, stale)).status).toBe("none");
    const [cred] = await db.select().from(teacherCredentials).where(eq(teacherCredentials.userId, ft));
    expect(cred.status).toBe("expired");
    expect((await getTeacherState(db, ft)).status).toBe("expired");
  });

  it("정리 작업: 어떤 검토 중 신청도 가리키지 않는 파일만 지운다", async () => {
    const u = await makeUser();
    const { requestId } = await submitVerificationRequest(db, { userId: u, claimedPosition: "teacher", bytes: pdf });
    const live = (await fileKeyOf(requestId))!;
    const { storeVerificationFile } = await import("./verification-file");
    const orphan = await storeVerificationFile(pdf);
    const removed = await sweepOrphanFiles(db, async () => [live, orphan]);
    expect(removed).toBe(1);
    expect(existsSync(fileOf(live))).toBe(true);
    expect(existsSync(fileOf(orphan))).toBe(false);
  });
});
