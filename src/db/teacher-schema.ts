// 교원 인증(재직증명서 검토)과 운영 기록. docs/plans/P1_PLAN.md 1절.
// 실명·학교명은 어디에도 저장하지 않는다. 파일은 결정 즉시 지우고 file_key를 비운다.
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { user } from "./auth-schema";
import { regionEnum } from "./schema";

// 신청자가 고르는 직위. 운영자가 증명서와 대조한다.
export const claimedPositionEnum = pgEnum("claimed_position", [
  "teacher",
  "fixed_term_teacher",
  "senior_teacher",
  "vice_principal",
  "principal",
  "supervisor",
]);

// 게시판에서 쓰는 직위 분류(PRD F-21). 기간제는 teacher에 들어간다.
export const positionCategoryEnum = pgEnum("position_category", [
  "teacher",
  "senior_teacher",
  "administrator",
  "supervisor",
]);

export const verificationRequestStatusEnum = pgEnum("verification_request_status", [
  "pending",
  "approved",
  "rejected",
  "expired", // 30일 동안 결정이 없어 정리됨
  "cancelled", // 신청자가 취소함
]);

export const teacherVerificationRequests = pgTable(
  "teacher_verification_requests",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    claimedPosition: claimedPositionEnum("claimed_position").notNull(),
    status: verificationRequestStatusEnum("status").notNull().default("pending"),
    // 암호화한 파일의 저장 이름. 파일을 지우면 null.
    fileKey: text("file_key"),
    fileSize: integer("file_size").notNull(),
    fileSha256: text("file_sha256").notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    reviewerId: text("reviewer_id").references(() => user.id, { onDelete: "set null" }),
    rejectReason: text("reject_reason"),
    fileDeletedAt: timestamp("file_deleted_at", { withTimezone: true }),
    // 자동 심사 결과. 검토 중에는 운영자가 볼 추출값(문서확인번호, 학교 등)을 담고,
    // 결정이 나면 결과 종류와 확인 항목 코드만 남긴다.
    screening: jsonb("screening"),
    // 문서확인번호의 HMAC. 번호 자체는 남기지 않고, 같은 문서를 다른 계정이 다시 쓰는 것을 막는다.
    confirmationHash: text("confirmation_hash"),
  },
  (t) => [
    index("tvr_status_idx").on(t.status, t.submittedAt),
    index("tvr_confirmation_hash_idx").on(t.confirmationHash),
    index("tvr_file_sha_idx").on(t.fileSha256),
    // 한 회원은 검토 중인 신청을 하나만 가질 수 있다.
    uniqueIndex("tvr_one_pending_per_user").on(t.userId).where(sql`${t.status} = 'pending'`),
  ],
);

export const teacherCredentialStatusEnum = pgEnum("teacher_credential_status", [
  "approved",
  "revoked", // 운영자가 취소함
  "expired", // 기간제 계약 종료 등
]);

// 회원당 한 줄. 게시판 권한은 이 표의 현재 상태로 매 요청 판단한다(F-16).
export const teacherCredentials = pgTable("teacher_credentials", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  status: teacherCredentialStatusEnum("status").notNull(),
  positionCategory: positionCategoryEnum("position_category").notNull(),
  isFixedTerm: boolean("is_fixed_term").notNull().default(false),
  region: regionEnum("region").notNull(),
  // 이 날짜가 지나면 만료. 정규 교원은 null(정기 재인증 정책은 D8에서 정함).
  expiresOn: date("expires_on"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull(),
  // 만료 14일 전 안내 메일을 보낸 시각(한 번만 보낸다).
  expiryNoticeSentAt: timestamp("expiry_notice_sent_at", { withTimezone: true }),
  requestId: integer("request_id").references(() => teacherVerificationRequests.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// 운영자 조치와 민감 자료 열람 기록. 운영자만 본다.
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(), // 예: verification.file_viewed, verification.approved
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_target_idx").on(t.targetType, t.targetId)],
);

export type TeacherVerificationRequest = typeof teacherVerificationRequests.$inferSelect;
export type TeacherCredential = typeof teacherCredentials.$inferSelect;
export type ClaimedPosition = (typeof claimedPositionEnum.enumValues)[number];
export type PositionCategory = (typeof positionCategoryEnum.enumValues)[number];
