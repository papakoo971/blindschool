import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import { claimedPositionLabel, listPendingRequests } from "@/lib/teacher-verification";

export const metadata: Metadata = { title: "교원 인증 검토", robots: { index: false } };

export default function AdminVerificationsPage() {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <Suspense fallback={<p className="text-muted-foreground">불러오는 중…</p>}>
        <PendingList />
      </Suspense>
    </div>
  );
}

function formatDateTime(d: Date) {
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }).format(d);
}

async function PendingList() {
  await requireAdmin();
  const rows = await listPendingRequests(db);
  return (
    <>
      <h1 className="text-[30px] font-bold leading-tight">교원 인증 검토</h1>
      <p className="mt-2 text-muted-foreground">
        검토 화면에는 별칭을 보이지 않아요. 결정하면 파일은 바로 지워져요.
      </p>
      <h2 className="mt-8 text-lg font-semibold">
        검토 대기 <span className="text-muted-foreground">{rows.length}건</span>
      </h2>
      {rows.length === 0 ? (
        <p className="mt-4 rounded-xl border p-6 text-center text-muted-foreground">기다리는 신청이 없어요.</p>
      ) : (
        <ul aria-label="검토 대기 목록" className="mt-4 divide-y border-y">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/admin/verifications/${r.id}`}
                className="flex min-h-14 flex-col justify-center gap-1 px-2 py-3 hover:bg-accent sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-medium">
                  #{r.id} · {claimedPositionLabel(r.claimedPosition)}
                </span>
                <span className="text-sm text-muted-foreground">
                  {r.email} · {formatDateTime(r.submittedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
