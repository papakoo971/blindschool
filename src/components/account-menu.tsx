import Link from "next/link";
import { getViewer } from "@/lib/access";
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
  return (
    <>
      {viewer.role === "admin" && (
        <li>
          <Link href="/admin/verifications" className={linkClass}>
            운영
          </Link>
        </li>
      )}
      {viewer.teacher.status !== "approved" && (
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
