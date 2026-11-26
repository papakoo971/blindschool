// 교원 인증 신청·검토·자격 관리. DB 연결을 인자로 받아 스크립트와 테스트에서도 쓴다.
// 규칙(docs/plans/P1_PLAN.md 1절):
// - 검토 중 신청은 회원당 하나.
// - 승인·반려·만료가 나면 파일을 지우고 file_key를 비운다. 실명·학교명은 저장하지 않는다.
// - 운영자 조치와 파일 열람은 admin_audit_log에 남긴다.
// - 신청이 들어오면 자동 심사(certificate-screening)를 한다. 명백한 문제는 사람 없이 반려하고
//   파일은 저장하지도 않는다. 승인은 언제나 운영자의 발급처 진위확인을 거친다.
import { createHmac } from "node:crypto";
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "@/db/tables";
import {
  adminAuditLog,
  teacherCredentials,
  teacherVerificationRequests,
  type ClaimedPosition,
  type PositionCategory,
  type Region,
} from "@/db/tables";
import { EXPIRY_NOTICE_DAYS, resolveTeacherStatus, todayInKorea, type TeacherStatus } from "@/lib/account-rules";
import {
  categoryOf,
  findConfirmationNumber,
  screenCertificate,
  type ScreeningResult,
  type SchoolCandidate,
} from "@/lib/certificate-screening";
import { extractPdfFacts, type PdfFacts } from "@/lib/pdf-facts";
import { CLAIMED_POSITION_OPTIONS } from "@/lib/teacher-verification-rules";
import {
  checkPdf,
  deleteVerificationFile,
  sha256Hex,
  storeVerificationFile,
} from "@/lib/verification-file";

export type Db = NodePgDatabase<typeof schema>;

export const PENDING_EXPIRY_DAYS = 30;

export const CLAIMED_POSITIONS = CLAIMED_POSITION_OPTIONS;

export const POSITION_CATEGORIES: readonly { value: PositionCategory; label: string }[] = [
  { value: "teacher", label: "교사" },
  { value: "senior_teacher", label: "수석교사" },
  { value: "administrator", label: "교감·교장" },
  { value: "supervisor", label: "교육전문직" },
];

export const REJECT_REASONS = [
  "발급처 진위확인이 되지 않아요",
  "주민등록번호 뒷자리가 보여요",
  "문서 내용을 확인할 수 없어요",
  "재직증명서가 아니에요",
  "고른 직위와 문서의 직위가 달라요",
  "파일럿 지역(구미·김천·경산·칠곡) 소속이 아니에요",
  "재직 기간이 끝났어요",
] as const;

export const categoryFor = categoryOf;

export function claimedPositionLabel(value: ClaimedPosition): string {
  return CLAIMED_POSITIONS.find((p) => p.value === value)?.label ?? value;
}

export class VerificationError extends Error {
  constructor(
    message: string,
    readonly code: "INVALID_FILE" | "ALREADY_PENDING" | "NOT_PENDING" | "INVALID_INPUT",
  ) {
    super(message);
  }
}

// ---------- 회원 쪽 ----------

export type TeacherState = {
  status: TeacherStatus;
  credential: typeof teacherCredentials.$inferSelect | null;
  latestRequest: {
    id: number;
    status: typeof teacherVerificationRequests.$inferSelect.status;
    claimedPosition: ClaimedPosition;
    submittedAt: Date;
    decidedAt: Date | null;
    rejectReason: string | null;
  } | null;
};

export async function getTeacherState(db: Db, userId: string, today = todayInKorea()): Promise<TeacherState> {
  const [credential] = await db
    .select()
    .from(teacherCredentials)
    .where(eq(teacherCredentials.userId, userId))
    .limit(1);
  const [latest] = await db
    .select({
      id: teacherVerificationRequests.id,
      status: teacherVerificationRequests.status,
      claimedPosition: teacherVerificationRequests.claimedPosition,
      submittedAt: teacherVerificationRequests.submittedAt,
      decidedAt: teacherVerificationRequests.decidedAt,
      rejectReason: teacherVerificationRequests.rejectReason,
    })
    .from(teacherVerificationRequests)
    .where(eq(teacherVerificationRequests.userId, userId))
    .orderBy(desc(teacherVerificationRequests.id))
    .limit(1);
  return {
    status: resolveTeacherStatus({
      credential: credential ?? null,
      latestRequestStatus: latest?.status ?? null,
      today,
    }),
    credential: credential ?? null,
    latestRequest: latest ?? null,
  };
}

/** 문서확인번호를 서버 비밀값으로 HMAC. 숫자·영문만 남겨 표기 차이를 없앤다. */
export function confirmationHashOf(number: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET이 없습니다.");
  return createHmac("sha256", secret).update(number.replace(/[^0-9A-Z]/gi, "").toUpperCase()).digest("hex");
}

/** 자동 심사에 쓰는 파일럿 지역 운영 학교 목록. */
export async function loadSchoolCandidates(db: Db): Promise<SchoolCandidate[]> {
  return db
    .select({ id: schema.schools.id, name: schema.schools.name, region: schema.schools.region, level: schema.schools.level })
    .from(schema.schools)
    .where(eq(schema.schools.isActive, true));
}

/** 다른 계정의 검토 중·승인 신청이 같은 파일이나 같은 문서확인번호를 썼는지. */
async function isReusedByAnotherAccount(db: Db, userId: string, fileSha: string, confirmationHash: string | null) {
  const sameDoc = confirmationHash
    ? or(
        eq(teacherVerificationRequests.fileSha256, fileSha),
        eq(teacherVerificationRequests.confirmationHash, confirmationHash),
      )
    : eq(teacherVerificationRequests.fileSha256, fileSha);
  const rows = await db
    .select({ id: teacherVerificationRequests.id })
    .from(teacherVerificationRequests)
    .where(
      and(
        ne(teacherVerificationRequests.userId, userId),
        inArray(teacherVerificationRequests.status, ["pending", "approved"]),
        sameDoc,
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** 검토 중 운영자에게 보여 줄 심사 결과(이름은 애초에 들어 있지 않다). */
export type StoredScreening = Pick<ScreeningResult, "outcome" | "flags" | "extracted">;

export type SubmitResult =
  | { requestId: number; outcome: "auto_reject"; rejectReason: string }
  | { requestId: number; outcome: "ready" | "needs_review" };

const UNREADABLE: ScreeningResult = {
  outcome: "auto_reject",
  rejectReason: "PDF 파일을 열 수 없어요. 발급받은 원본 PDF로 다시 신청해 주세요.",
  flags: [],
  extracted: {
    detectedPosition: null,
    positionCategory: null,
    isFixedTerm: false,
    periodEnd: null,
    issuedOn: null,
    confirmationNumber: null,
    school: null,
    region: null,
  },
};

export async function submitVerificationRequest(
  db: Db,
  input: { userId: string; claimedPosition: ClaimedPosition; bytes: Uint8Array; today?: string },
): Promise<SubmitResult> {
  if (!CLAIMED_POSITIONS.some((p) => p.value === input.claimedPosition)) {
    throw new VerificationError("직위를 골라 주세요.", "INVALID_INPUT");
  }
  const check = checkPdf(input.bytes);
  if (!check.ok) throw new VerificationError(check.message, "INVALID_FILE");

  const pending = await db
    .select({ id: teacherVerificationRequests.id })
    .from(teacherVerificationRequests)
    .where(and(eq(teacherVerificationRequests.userId, input.userId), eq(teacherVerificationRequests.status, "pending")))
    .limit(1);
  if (pending.length > 0) {
    throw new VerificationError("이미 검토 중인 신청이 있어요. 결과를 기다려 주세요.", "ALREADY_PENDING");
  }

  const fileSha256 = sha256Hex(input.bytes);
  let facts: PdfFacts | null = null;
  try {
    facts = await extractPdfFacts(input.bytes);
  } catch {
    facts = null;
  }

  let screening: ScreeningResult = UNREADABLE;
  let confirmationHash: string | null = null;
  if (facts) {
    const number = findConfirmationNumber(facts.text);
    confirmationHash = number ? confirmationHashOf(number) : null;
    screening = screenCertificate({
      facts,
      claimedPosition: input.claimedPosition,
      schools: await loadSchoolCandidates(db),
      today: input.today ?? todayInKorea(),
      reusedByAnotherAccount: await isReusedByAnotherAccount(db, input.userId, fileSha256, confirmationHash),
    });
  }

  const base = {
    userId: input.userId,
    claimedPosition: input.claimedPosition,
    fileSize: input.bytes.byteLength,
    fileSha256,
    confirmationHash,
  };

  // 자동 반려: 파일을 저장하지 않고 결과만 남긴다.
  if (screening.outcome === "auto_reject") {
    const reason = screening.rejectReason ?? "재직증명서를 확인할 수 없어요.";
    const now = new Date();
    const [row] = await db
      .insert(teacherVerificationRequests)
      .values({
        ...base,
        status: "rejected",
        decidedAt: now,
        fileDeletedAt: now,
        rejectReason: reason,
        screening: { outcome: "auto_reject", flags: screening.flags.map((f) => f.code) },
      })
      .returning({ id: teacherVerificationRequests.id });
    await recordAudit(db, {
      actorId: null,
      action: "verification.auto_rejected",
      targetType: "verification_request",
      targetId: String(row.id),
      reason,
    });
    return { requestId: row.id, outcome: "auto_reject", rejectReason: reason };
  }

  const fileKey = await storeVerificationFile(input.bytes);
  try {
    const stored: StoredScreening = { outcome: screening.outcome, flags: screening.flags, extracted: screening.extracted };
    const [row] = await db
      .insert(teacherVerificationRequests)
      .values({ ...base, fileKey, screening: stored })
      .returning({ id: teacherVerificationRequests.id });
    return { requestId: row.id, outcome: screening.outcome };
  } catch (error) {
    // DB에 못 남기면 파일도 남기지 않는다.
    await deleteVerificationFile(fileKey);
    if (isUniqueViolation(error)) {
      throw new VerificationError("이미 검토 중인 신청이 있어요. 결과를 기다려 주세요.", "ALREADY_PENDING");
    }
    throw error;
  }
}

/** 신청자가 검토 중 신청을 거둔다. 파일도 지운다. */
export async function cancelOwnRequest(db: Db, userId: string): Promise<boolean> {
  const fileKey = await db.transaction(async (tx) => {
    const locked = await tx.execute<{ id: number; file_key: string | null }>(
      sql`select id, file_key from teacher_verification_requests where user_id = ${userId} and status = 'pending' for update`,
    );
    const row = locked.rows[0];
    if (!row) return undefined;
    const now = new Date();
    await tx
      .update(teacherVerificationRequests)
      .set({ status: "cancelled", decidedAt: now, fileKey: null, fileDeletedAt: now })
      .where(eq(teacherVerificationRequests.id, row.id));
    return row.file_key;
  });
  if (fileKey) await deleteVerificationFile(fileKey);
  return fileKey !== undefined;
}

// ---------- 운영자 쪽 ----------

export async function listPendingRequests(db: Db) {
  // 별칭은 보여주지 않는다(실명과 별칭 연결 방지). 이메일만 보인다.
  return db
    .select({
      id: teacherVerificationRequests.id,
      email: schema.user.email,
      claimedPosition: teacherVerificationRequests.claimedPosition,
      submittedAt: teacherVerificationRequests.submittedAt,
      fileSize: teacherVerificationRequests.fileSize,
      screening: teacherVerificationRequests.screening,
    })
    .from(teacherVerificationRequests)
    .innerJoin(schema.user, eq(schema.user.id, teacherVerificationRequests.userId))
    .where(eq(teacherVerificationRequests.status, "pending"))
    .orderBy(teacherVerificationRequests.submittedAt)
    .then((rows) => rows.map((r) => ({ ...r, screening: r.screening as StoredScreening | null })));
}

export async function getRequestForReview(db: Db, requestId: number) {
  const [row] = await db
    .select({
      id: teacherVerificationRequests.id,
      userId: teacherVerificationRequests.userId,
      email: schema.user.email,
      claimedPosition: teacherVerificationRequests.claimedPosition,
      status: teacherVerificationRequests.status,
      fileKey: teacherVerificationRequests.fileKey,
      fileSize: teacherVerificationRequests.fileSize,
      submittedAt: teacherVerificationRequests.submittedAt,
      decidedAt: teacherVerificationRequests.decidedAt,
      rejectReason: teacherVerificationRequests.rejectReason,
      screening: teacherVerificationRequests.screening,
    })
    .from(teacherVerificationRequests)
    .innerJoin(schema.user, eq(schema.user.id, teacherVerificationRequests.userId))
    .where(eq(teacherVerificationRequests.id, requestId))
    .limit(1);
  return row ? { ...row, screening: row.screening as StoredScreening | null } : null;
}

export async function recordAudit(
  db: Pick<Db, "insert">,
  entry: { actorId: string | null; action: string; targetType: string; targetId: string; reason?: string | null },
) {
  await db.insert(adminAuditLog).values({ ...entry, reason: entry.reason ?? null });
}

/** 검토 중인 신청을 잠그고 결정을 기록한다. 지울 파일 이름을 돌려준다. */
async function decide(
  tx: Parameters<Parameters<Db["transaction"]>[0]>[0],
  requestId: number,
  set: Partial<typeof teacherVerificationRequests.$inferInsert>,
) {
  const locked = await tx.execute<{ user_id: string; file_key: string | null; screening: StoredScreening | null }>(
    sql`select user_id, file_key, screening from teacher_verification_requests where id = ${requestId} and status = 'pending' for update`,
  );
  const row = locked.rows[0];
  if (!row) throw new VerificationError("이미 처리되었거나 없는 신청이에요.", "NOT_PENDING");
  const now = new Date();
  // 결정 뒤에는 문서확인번호·학교 같은 추출값을 지우고 결과 종류와 확인 항목 코드만 남긴다.
  const minimal = row.screening
    ? { outcome: row.screening.outcome, flags: (row.screening.flags ?? []).map((f) => f.code) }
    : null;
  await tx
    .update(teacherVerificationRequests)
    .set({ ...set, decidedAt: now, fileKey: null, fileDeletedAt: now, screening: minimal })
    .where(eq(teacherVerificationRequests.id, requestId));
  return { userId: row.user_id, fileKey: row.file_key };
}

export async function approveRequest(
  db: Db,
  input: {
    requestId: number;
    reviewerId: string;
    region: Region;
    positionCategory: PositionCategory;
    isFixedTerm: boolean;
    expiresOn: string | null; // YYYY-MM-DD
    // 발급처 진위확인을 마쳤는지와 그 방법. 없으면 승인할 수 없다(사용자 결정, 2026-11-26).
    authenticity: { confirmed: boolean; method: string };
  },
): Promise<void> {
  const method = input.authenticity?.method?.trim() ?? "";
  if (!input.authenticity?.confirmed || !method) {
    throw new VerificationError("발급처 진위확인을 마치고 확인 방법을 적어야 승인할 수 있어요.", "INVALID_INPUT");
  }
  if (input.isFixedTerm && !input.expiresOn) {
    throw new VerificationError("기간제 교원은 재직 기간 종료일을 넣어 주세요.", "INVALID_INPUT");
  }
  if (input.expiresOn && !/^\d{4}-\d{2}-\d{2}$/.test(input.expiresOn)) {
    throw new VerificationError("종료일 형식이 올바르지 않아요.", "INVALID_INPUT");
  }
  const { fileKey } = await db.transaction(async (tx) => {
    const decided = await decide(tx, input.requestId, { status: "approved", reviewerId: input.reviewerId });
    const now = new Date();
    const values = {
      userId: decided.userId,
      status: "approved" as const,
      positionCategory: input.positionCategory,
      isFixedTerm: input.isFixedTerm,
      region: input.region,
      expiresOn: input.expiresOn,
      verifiedAt: now,
      requestId: input.requestId,
    };
    await tx
      .insert(teacherCredentials)
      .values(values)
      .onConflictDoUpdate({ target: teacherCredentials.userId, set: { ...values, updatedAt: now } });
    await recordAudit(tx, {
      actorId: input.reviewerId,
      action: "verification.approved",
      targetType: "verification_request",
      targetId: String(input.requestId),
      reason: `진위확인: ${method.slice(0, 100)}`,
    });
    return decided;
  });
  if (fileKey) await deleteVerificationFile(fileKey);
}

export async function rejectRequest(
  db: Db,
  input: { requestId: number; reviewerId: string; reason: string },
): Promise<void> {
  const reason = input.reason.trim();
  if (!reason || reason.length > 200) {
    throw new VerificationError("반려 사유를 200자 안에서 적어 주세요.", "INVALID_INPUT");
  }
  const { fileKey } = await db.transaction(async (tx) => {
    const decided = await decide(tx, input.requestId, {
      status: "rejected",
      reviewerId: input.reviewerId,
      rejectReason: reason,
    });
    await recordAudit(tx, {
      actorId: input.reviewerId,
      action: "verification.rejected",
      targetType: "verification_request",
      targetId: String(input.requestId),
      reason,
    });
    return decided;
  });
  if (fileKey) await deleteVerificationFile(fileKey);
}

export async function revokeCredential(
  db: Db,
  input: { userId: string; actorId: string; reason: string },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(teacherCredentials)
      .set({ status: "revoked" })
      .where(and(eq(teacherCredentials.userId, input.userId), eq(teacherCredentials.status, "approved")))
      .returning({ userId: teacherCredentials.userId });
    if (rows.length === 0) return false;
    await recordAudit(tx, {
      actorId: input.actorId,
      action: "credential.revoked",
      targetType: "user",
      targetId: input.userId,
      reason: input.reason,
    });
    return true;
  });
}

// ---------- 정리 작업 ----------

/**
 * 매일 돌린다.
 * 1) 30일 넘게 결정되지 않은 신청을 만료하고 파일을 지운다.
 * 2) 종료일이 지난 자격을 만료로 바꾼다.
 */
export async function expireStale(db: Db, now = new Date()) {
  const cutoff = new Date(now.getTime() - PENDING_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
  const stale = await db
    .select({ id: teacherVerificationRequests.id, fileKey: teacherVerificationRequests.fileKey })
    .from(teacherVerificationRequests)
    .where(and(eq(teacherVerificationRequests.status, "pending"), lt(teacherVerificationRequests.submittedAt, cutoff)));
  if (stale.length > 0) {
    await db
      .update(teacherVerificationRequests)
      .set({
        status: "expired",
        decidedAt: now,
        fileKey: null,
        fileDeletedAt: now,
        screening: sql`jsonb_build_object('outcome', ${teacherVerificationRequests.screening}->'outcome')`,
      })
      .where(inArray(teacherVerificationRequests.id, stale.map((s) => s.id)));
    for (const s of stale) if (s.fileKey) await deleteVerificationFile(s.fileKey);
  }
  const expiredCredentials = await db
    .update(teacherCredentials)
    .set({ status: "expired" })
    .where(
      and(
        eq(teacherCredentials.status, "approved"),
        isNotNull(teacherCredentials.expiresOn),
        lt(teacherCredentials.expiresOn, todayInKorea(now)),
      ),
    )
    .returning({ userId: teacherCredentials.userId });
  return { expiredRequests: stale.length, expiredCredentials: expiredCredentials.length };
}

/**
 * 검토 중 신청이 가리키지 않는 파일을 지운다(결정 직후 삭제 실패 등으로 남은 파일).
 * listFiles는 막 올라와 아직 DB에 기록되기 전인 파일을 지우지 않도록
 * 충분히 오래된 파일(예: 1시간 이상)만 돌려줘야 한다.
 */
export async function sweepOrphanFiles(db: Db, listFiles: () => Promise<string[]>) {
  const files = await listFiles();
  if (files.length === 0) return 0;
  const referenced = await db
    .select({ fileKey: teacherVerificationRequests.fileKey })
    .from(teacherVerificationRequests)
    .where(and(eq(teacherVerificationRequests.status, "pending"), inArray(teacherVerificationRequests.fileKey, files)));
  const keep = new Set(referenced.map((r) => r.fileKey));
  let removed = 0;
  for (const f of files) {
    if (!keep.has(f)) {
      await deleteVerificationFile(f);
      removed++;
    }
  }
  return removed;
}

function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/**
 * 만료 14일 전 안내 메일(F-13). 정리 작업이 매일 부르고, 회원마다 한 번만 보낸다.
 * 보내는 함수는 인자로 받는다(스크립트는 sendMail, 테스트는 가짜).
 */
export async function sendExpiryNotices(
  db: Db,
  send: (to: string, expiresOn: string) => Promise<void>,
  today = todayInKorea(),
): Promise<number> {
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + EXPIRY_NOTICE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const due = await db
    .select({ userId: teacherCredentials.userId, expiresOn: teacherCredentials.expiresOn, email: schema.user.email })
    .from(teacherCredentials)
    .innerJoin(schema.user, eq(schema.user.id, teacherCredentials.userId))
    .where(
      and(
        eq(teacherCredentials.status, "approved"),
        isNull(teacherCredentials.expiryNoticeSentAt),
        gte(teacherCredentials.expiresOn, today),
        lte(teacherCredentials.expiresOn, until),
      ),
    );
  let sent = 0;
  for (const d of due) {
    if (!d.expiresOn) continue;
    await send(d.email, d.expiresOn);
    await db
      .update(teacherCredentials)
      .set({ expiryNoticeSentAt: new Date() })
      .where(eq(teacherCredentials.userId, d.userId));
    sent++;
  }
  return sent;
}
