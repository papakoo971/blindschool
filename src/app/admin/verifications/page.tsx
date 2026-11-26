import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import { claimedPositionLabel, listPendingRequests } from "@/lib/teacher-verification";
import { AdminNav } from "../admin-nav";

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
  // 진위확인만 남은 신청을 먼저, 그다음 오래된 순서.
  const sorted = [...rows].sort((a, b) => {
    const ra = a.screening?.outcome === "ready" ? 0 : 1;
    const rb = b.screening?.outcome === "ready" ? 0 : 1;
    return ra - rb || a.submittedAt.getTime() - b.submittedAt.getTime();
  });
  return (
    <>
      <AdminNav current="/admin/verifications" />
      <h1 className="text-[30px] font-bold leading-tight">교원 인증 검토</h1>
      <p className="mt-2 text-muted-foreground">
        자동 심사를 통과한 신청은 발급처 진위확인만 하면 돼요. 결정하면 파일은 바로 지워져요.
      </p>
      <h2 className="mt-8 text-lg font-semibold">
        검토 대기 <span className="text-muted-foreground">{rows.length}건</span>
      </h2>
      {rows.length === 0 ? (
        <p className="mt-4 rounded-xl border p-6 text-center text-muted-foreground">기다리는 신청이 없어요.</p>
      ) : (
        <ul aria-label="검토 대기 목록" className="mt-4 divide-y border-y">
          {sorted.map((r) => {
            const ready = r.screening?.outcome === "ready";
            return (
              <li key={r.id}>
                <Link
                  href={`/admin/verifications/${r.id}`}
                  className="flex min-h-14 flex-col justify-center gap-1 px-2 py-3 hover:bg-accent sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="flex flex-wrap items-center gap-2 font-medium">
                    #{r.id} · {claimedPositionLabel(r.claimedPosition)}
                    <span
                      className={
                        ready
                          ? "rounded-full bg-success-bg px-2 py-0.5 text-xs text-success"
                          : "rounded-full bg-warning-bg px-2 py-0.5 text-xs text-warning"
                      }
                    >
                      {ready ? "진위확인만 남음" : `확인 필요 ${r.screening?.flags.length ?? 0}건`}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {r.email} · {formatDateTime(r.submittedAt)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
