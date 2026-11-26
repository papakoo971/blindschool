"use server";
import { db } from "@/db";
import { requireMember, requireVerifiedTeacher } from "@/lib/access";
import { ModerationError, submitReport, submitSchoolError } from "@/lib/moderation";
import { DETAIL_MAX, asReportReason, asReportTarget, asSchoolErrorField, cleanText } from "@/lib/moderation-rules";

export type ReportState = { message?: string; done?: boolean };

export async function reportAction(_prev: ReportState, fd: FormData): Promise<ReportState> {
  const viewer = await requireVerifiedTeacher("/community");
  const targetType = asReportTarget(fd.get("targetType"));
  const targetId = Number(fd.get("targetId"));
  const reason = asReportReason(fd.get("reason"));
  if (!targetType || !Number.isSafeInteger(targetId)) return { message: "잘못된 요청이에요." };
  if (!reason) return { message: "신고 사유를 골라 주세요." };
  try {
    await submitReport(db, { reporterId: viewer.id, targetType, targetId, reason, detail: cleanText(fd.get("detail"), DETAIL_MAX) });
  } catch (e) {
    if (e instanceof ModerationError) return { message: e.message, done: e.code === "DUPLICATE" };
    throw e;
  }
  return { done: true };
}

export async function schoolErrorAction(_prev: ReportState, fd: FormData): Promise<ReportState> {
  const schoolId = Number(fd.get("schoolId"));
  const viewer = await requireMember(Number.isSafeInteger(schoolId) ? `/schools/${schoolId}` : "/schools");
  const field = asSchoolErrorField(fd.get("field"));
  const message = cleanText(fd.get("message"), DETAIL_MAX);
  if (!Number.isSafeInteger(schoolId)) return { message: "잘못된 요청이에요." };
  if (!field) return { message: "어떤 정보가 틀렸는지 골라 주세요." };
  if (!message || message.length < 5) return { message: "무엇이 어떻게 다른지 5자 이상 적어 주세요." };
  try {
    await submitSchoolError(db, { schoolId, reporterId: viewer.id, field, message });
  } catch (e) {
    if (e instanceof ModerationError) return { message: e.message };
    throw e;
  }
  return { done: true };
}
