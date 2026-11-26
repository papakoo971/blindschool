import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import { adminCounts } from "@/lib/moderation";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = { title: "운영", robots: { index: false } };

export default function AdminHome() {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <Suspense fallback={<p className="text-muted-foreground">불러오는 중…</p>}>
        <Dashboard />
      </Suspense>
    </div>
  );
}

async function Dashboard() {
  await requireAdmin();
  const c = await adminCounts(db);
  const cards = [
    { href: "/admin/verifications", label: "교원 인증 대기", n: c.verifications, unit: "건" },
    { href: "/admin/reports", label: "신고 접수된 글·댓글", n: c.reportCases, unit: "개" },
    { href: "/admin/school-reports", label: "학교 정보 제보", n: c.schoolErrors, unit: "건" },
  ];
  return (
    <>
      <AdminNav current="/admin" />
      <h1 className="text-[30px] font-bold leading-tight">운영</h1>
      <p className="mt-2 text-muted-foreground">처리할 일이 있는 곳부터 확인해 주세요. 모든 조치에는 사유가 기록돼요.</p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <li key={card.href}>
            <Link href={card.href} className="grid gap-1 rounded-xl border p-5 hover:bg-accent">
              <span className="text-sm text-muted-foreground">{card.label}</span>
              <span className="text-3xl font-bold">
                {card.n}
                <span className="ml-1 text-base font-normal">{card.unit}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
