import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import { listOpenReportCases } from "@/lib/moderation";
import { AdminNav } from "../admin-nav";

export const metadata: Metadata = { title: "신고", robots: { index: false } };

export default function ReportsPage() {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <Suspense fallback={<p className="text-muted-foreground">불러오는 중…</p>}>
        <ReportList />
      </Suspense>
    </div>
  );
}

async function ReportList() {
  await requireAdmin();
  const cases = await listOpenReportCases(db);
  return (
    <>
      <AdminNav current="/admin/reports" />
      <h1 className="text-[30px] font-bold leading-tight">신고</h1>
      <p className="mt-2 text-muted-foreground">같은 글·댓글에 들어온 신고는 하나로 묶어 보여요. 신고가 많은 것부터.</p>
      {cases.length === 0 ? (
        <p className="mt-6 rounded-xl border p-6 text-center text-muted-foreground">접수된 신고가 없어요.</p>
      ) : (
        <ul aria-label="신고 목록" className="mt-6 divide-y border-y">
          {cases.map((c) => (
            <li key={`${c.targetType}-${c.targetId}`}>
              <Link
                href={`/admin/reports/${c.targetType}/${c.targetId}`}
                className="grid gap-1 px-2 py-3 hover:bg-accent"
              >
                <span className="font-medium">
                  {c.targetType === "post" ? "글" : "댓글"} · {c.preview}
                  {c.targetStatus && c.targetStatus !== "published" && (
                    <span className="ml-2 text-sm text-muted-foreground">({c.targetStatus === "hidden" ? "숨김" : "작성자가 지움"})</span>
                  )}
                </span>
                <span className="text-sm text-muted-foreground">
                  신고 {c.total}건 — 식별 정보 {c.identifying} · 개인 공격 {c.attack} · 스팸 {c.spam}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
