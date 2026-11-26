import Link from "next/link";
import { db } from "@/db";
import { getViewer } from "@/lib/access";
import { countUnread } from "@/lib/community";
import { SignOutButton } from "./sign-out-button";

const linkClass = "inline-flex min-h-11 items-center rounded-md px-3 hover:bg-accent";

/** 상단 계정 메뉴. 세션을 읽으므로 레이아웃에서 Suspense 안에 둔다. */
export async function AccountMenu() {
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <li>
        <Link href="/login" className={linkClass}>
          로그인
        </Link>
      </li>
    );
  }
  const verified = viewer.teacher.status === "approved";
  const unread = verified ? await countUnread(db, viewer.id) : 0;
  return (
    <>
      {verified && (
        <li>
          <Link href="/notifications" className={linkClass}>
            알림
            {unread > 0 && (
              <span className="ml-1 rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
                {unread > 99 ? "99+" : unread}
                <span className="sr-only">개 새 알림</span>
              </span>
            )}
          </Link>
        </li>
      )}
      {viewer.role === "admin" && (
        <li>
          <Link href="/admin/verifications" className={linkClass}>
            운영
          </Link>
        </li>
      )}
      {!verified && (
        <li>
          <Link href="/verify" className={linkClass}>
            {viewer.teacher.status === "pending" ? "인증 상태" : "교원 인증"}
          </Link>
        </li>
      )}
      <li>
        <SignOutButton className={linkClass} />
      </li>
    </>
  );
}

export function AccountMenuFallback() {
  return (
    <li>
      <Link href="/login" className={linkClass}>
        로그인
      </Link>
    </li>
  );
}
