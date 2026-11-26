"use server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import { isRegion } from "@/lib/school-codes";
import { POSITION_CATEGORIES, VerificationError, approveRequest, rejectRequest } from "@/lib/teacher-verification";

export type DecisionState = { message?: string };

function readId(fd: FormData): number | null {
  const id = Number(fd.get("requestId"));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function approveAction(_prev: DecisionState, fd: FormData): Promise<DecisionState> {
  const admin = await requireAdmin();
  const requestId = readId(fd);
  const region = fd.get("region");
  const category = fd.get("positionCategory");
  const isFixedTerm = fd.get("isFixedTerm") === "on";
  const expiresOn = String(fd.get("expiresOn") ?? "").trim() || null;
  const authenticityConfirmed = fd.get("authenticityConfirmed") === "on";
  const authenticityMethod = String(fd.get("authenticityMethod") ?? "");
  if (!requestId) return { message: "잘못된 요청이에요." };
  if (!isRegion(region)) return { message: "소속 지역을 골라 주세요." };
  const positionCategory = POSITION_CATEGORIES.find((c) => c.value === category)?.value;
  if (!positionCategory) return { message: "직위 분류를 골라 주세요." };
  try {
    await approveRequest(db, {
      requestId,
      reviewerId: admin.id,
      region,
      positionCategory,
      isFixedTerm,
      expiresOn: isFixedTerm ? expiresOn : null,
      authenticity: { confirmed: authenticityConfirmed, method: authenticityMethod },
    });
  } catch (e) {
    if (e instanceof VerificationError) return { message: e.message };
    throw e;
  }
  redirect("/admin/verifications");
}

export async function rejectAction(_prev: DecisionState, fd: FormData): Promise<DecisionState> {
  const admin = await requireAdmin();
  const requestId = readId(fd);
  const preset = String(fd.get("reason") ?? "");
  const custom = String(fd.get("customReason") ?? "").trim();
  const reason = preset === "other" ? custom : preset;
  if (!requestId) return { message: "잘못된 요청이에요." };
  if (!reason) return { message: "반려 사유를 골라 주세요." };
  try {
    await rejectRequest(db, { requestId, reviewerId: admin.id, reason });
  } catch (e) {
    if (e instanceof VerificationError) return { message: e.message };
    throw e;
  }
  redirect("/admin/verifications");
}
