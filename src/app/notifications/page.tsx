import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/db";
import { requireVerifiedTeacher } from "@/lib/access";
import { expiringSoon, todayInKorea } from "@/lib/account-rules";
import { Notice } from "@/components/form-parts";
import { listNotifications } from "@/lib/community";
import { markAllReadAction } from "../community/actions";

export const metadata: Metadata = { title: "알림" };

export default function NotificationsPage() {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <div className="max-w-[44rem]">
        <h1 className="text-[30px] font-bold leading-tight md:text-[36px]">알림</h1>
        <Suspense fallback={<p className="mt-6 text-muted-foreground">불러오는 중이에요…</p>}>
          <NotificationList />
        </Suspense>
      </div>
    </div>
  );
}

function formatDateTime(d: Date) {
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }).format(d);
}

async function NotificationList() {
  const viewer = await requireVerifiedTeacher("/notifications");
  const items = await listNotifications(db, viewer.id);
  const unread = items.filter((i) => !i.readAt && i.visible).length;
  const daysLeft = expiringSoon(viewer.teacher.credential, todayInKorea());
  return (
    <div className="mt-6 grid gap-4">
      {daysLeft !== null && (
        <Notice tone="warning" title={`교원 인증이 ${daysLeft}일 뒤에 끝나요`}>
          <Link href="/verify" className="underline underline-offset-4">
            교원 인증 화면
          </Link>
          에서 새 재직증명서로 다시 인증할 수 있어요.
        </Notice>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground">내 글에 새 댓글이 달리면 여기에 알려 드려요.</p>
        {unread > 0 && (
          <form action={markAllReadAction}>
            <button type="submit" className="inline-flex h-11 items-center rounded-lg border border-input px-4 font-medium hover:bg-accent">
              모두 읽음으로
            </button>
          </form>
        )}
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-muted-foreground">아직 알림이 없어요.</p>
      ) : (
        <ul aria-label="알림 목록" className="divide-y border-y">
          {items.map((n) => (
            <li key={n.id} className="px-2 py-3">
              {n.visible ? (
                <Link href={`/community/${n.postId}`} className="grid gap-1 hover:underline">
                  <span className={n.readAt ? "" : "font-semibold"}>
                    {!n.readAt && <span className="mr-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">새 댓글</span>}
                    {n.commenterAlias}님이 ‘{n.postTitle}’에 댓글을 달았어요.
                  </span>
                  <span className="text-sm text-muted-foreground">{formatDateTime(n.createdAt)}</span>
                </Link>
              ) : (
                <p className="text-muted-foreground">
                  지워지거나 숨겨진 글·댓글의 알림이에요. <span className="text-sm">{formatDateTime(n.createdAt)}</span>
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
