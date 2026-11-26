// 신고와 학교 정보 오류 제보(P1-C). docs/PRD.md F-05, F-30~F-32.
// 조치(숨김·복구·이용 제한)와 그 사유는 admin_audit_log에 남긴다.
import { index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { schools } from "./schema";

export const reportTargetEnum = pgEnum("report_target", ["post", "comment"]);
export const reportReasonEnum = pgEnum("report_reason", ["identifying_info", "personal_attack", "spam"]);
// open: 접수 / resolved: 조치함 / dismissed: 문제없음으로 기각
export const caseStatusEnum = pgEnum("case_status", ["open", "resolved", "dismissed"]);

export const reports = pgTable(
  "reports",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    targetType: reportTargetEnum("target_type").notNull(),
    targetId: integer("target_id").notNull(),
    reporterId: text("reporter_id").references(() => user.id, { onDelete: "set null" }),
    reason: reportReasonEnum("reason").notNull(),
    detail: text("detail"),
    status: caseStatusEnum("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: text("resolved_by").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [
    index("reports_open_idx").on(t.status, t.targetType, t.targetId),
    // 같은 사람이 같은 대상을 두 번 신고할 수 없다.
    uniqueIndex("reports_once_uq").on(t.targetType, t.targetId, t.reporterId),
  ],
);

export const schoolErrorFieldEnum = pgEnum("school_error_field", ["name", "address", "homepage", "level", "closed", "other"]);

export const schoolErrorReports = pgTable(
  "school_error_reports",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    reporterId: text("reporter_id").references(() => user.id, { onDelete: "set null" }),
    field: schoolErrorFieldEnum("field").notNull(),
    message: text("message").notNull(),
    status: caseStatusEnum("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: text("resolved_by").references(() => user.id, { onDelete: "set null" }),
    resolutionNote: text("resolution_note"),
  },
  (t) => [index("school_error_open_idx").on(t.status, t.createdAt)],
);

export type ReportReason = (typeof reportReasonEnum.enumValues)[number];
export type ReportTarget = (typeof reportTargetEnum.enumValues)[number];
export type SchoolErrorField = (typeof schoolErrorFieldEnum.enumValues)[number];
