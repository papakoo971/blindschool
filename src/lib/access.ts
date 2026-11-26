import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { user } from "@/db/tables";
import type { TeacherStatus } from "@/lib/account-rules";
import { auth } from "@/lib/auth";
import { getTeacherState, type TeacherState } from "@/lib/teacher-verification";

export type Viewer = {
  id: string;
  email: string;
  alias: string;
  role: "member" | "admin";
  teacher: TeacherState;
};

/**
 * 지금 요청한 회원. 세션이 있어도 계정 상태와 교원 자격은 매번 DB에서 다시 읽는다(F-16).
 * 같은 요청 안에서는 한 번만 조회한다.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const [row] = await db
    .select({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      accountStatus: user.accountStatus,
      emailVerified: user.emailVerified,
    })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);
  if (!row || row.accountStatus !== "active" || !row.emailVerified) return null;
  return {
    id: row.id,
    email: row.email,
    alias: row.name,
    role: row.role,
    teacher: await getTeacherState(db, row.id),
  };
});

function loginPath(next: string) {
  return `/login?next=${encodeURIComponent(next)}`;
}

/** 로그인한 회원만. 아니면 로그인 화면으로 보내고, 마친 뒤 next로 돌아온다. */
export async function requireMember(next: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(loginPath(next));
  return viewer;
}

/** 교원 인증이 유효한 회원만. 아니면 인증 상태 화면으로 보낸다. */
export async function requireVerifiedTeacher(next: string): Promise<Viewer> {
  const viewer = await requireMember(next);
  if (viewer.teacher.status !== "approved") redirect(`/verify?next=${encodeURIComponent(next)}`);
  return viewer;
}

/** 운영자만. 운영 화면이 있다는 것 자체를 드러내지 않도록 404로 응답한다. */
export async function requireAdmin(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "admin") notFound();
  return viewer;
}

export const TEACHER_STATUS_LABEL: Record<TeacherStatus, string> = {
  none: "인증 전",
  pending: "검토 중",
  approved: "인증 완료",
  rejected: "반려됨",
  expired: "인증 만료",
  revoked: "인증 취소됨",
};
