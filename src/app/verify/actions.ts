"use server";
import { refresh } from "next/cache";
import { db } from "@/db";
import { getViewer } from "@/lib/access";
import { cancelOwnRequest } from "@/lib/teacher-verification";

export async function cancelVerificationRequest(): Promise<{ ok: boolean; message?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, message: "로그인이 필요해요." };
  const cancelled = await cancelOwnRequest(db, viewer.id);
  refresh();
  return cancelled ? { ok: true } : { ok: false, message: "취소할 신청이 없어요." };
}
