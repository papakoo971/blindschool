"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import { ModerationError, closeSchoolError, moderate, setAccountSuspended, type ModerationAction } from "@/lib/moderation";
import { asReportTarget, checkNote } from "@/lib/moderation-rules";

export type AdminActionState = { message?: string; done?: string };

function fail(e: unknown): AdminActionState {
  if (e instanceof ModerationError) return { message: e.message };
  throw e;
}

export async function moderateAction(_prev: AdminActionState, fd: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin();
  const targetType = asReportTarget(fd.get("targetType"));
  const targetId = Number(fd.get("targetId"));
  const action = fd.get("action");
  const note = checkNote(fd.get("note"));
  if (!targetType || !Number.isSafeInteger(targetId)) return { message: "잘못된 요청이에요." };
  if (action !== "hide" && action !== "restore" && action !== "dismiss") return { message: "조치를 골라 주세요." };
  if (!note.ok) return { message: note.message };
  try {
    await moderate(db, { actorId: admin.id, targetType, targetId, action: action as ModerationAction, note: note.note });
  } catch (e) {
    return fail(e);
  }
  if (action === "restore") {
    refresh();
    return { done: "다시 보이게 했어요." };
  }
  redirect("/admin/reports");
}

export async function suspendAction(_prev: AdminActionState, fd: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin();
  const userId = String(fd.get("userId") ?? "");
  const suspended = fd.get("suspended") === "true";
  const note = checkNote(fd.get("note"));
  if (!userId) return { message: "잘못된 요청이에요." };
  if (!note.ok) return { message: note.message };
  try {
    await setAccountSuspended(db, { actorId: admin.id, userId, suspended, note: note.note });
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { done: suspended ? "이용을 제한했어요. 접속 중인 세션도 끊었어요." : "이용 제한을 풀었어요." };
}

export async function closeSchoolErrorAction(_prev: AdminActionState, fd: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin();
  const id = Number(fd.get("id"));
  const status = fd.get("status");
  const note = checkNote(fd.get("note"));
  if (!Number.isSafeInteger(id) || (status !== "resolved" && status !== "dismissed")) return { message: "잘못된 요청이에요." };
  if (!note.ok) return { message: note.message };
  try {
    await closeSchoolError(db, { id, actorId: admin.id, status, note: note.note });
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { done: "처리했어요." };
}
