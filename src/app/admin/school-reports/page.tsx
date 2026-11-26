import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import { listOpenSchoolErrors } from "@/lib/moderation";
import { fieldLabel } from "@/lib/moderation-rules";
import { regionLabel } from "@/lib/school-codes";
import { SchoolErrorCloseForm } from "../admin-forms";
import { AdminNav } from "../admin-nav";

export const metadata: Metadata = { title: "학교 정보 제보", robots: { index: false } };

export default function SchoolReportsPage() {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <Suspense fallback={<p className="text-muted-foreground">불러오는 중…</p>}>
        <SchoolReports />
      </Suspense>
    </div>
  );
}

async function SchoolReports() {
  await requireAdmin();
  const items = await listOpenSchoolErrors(db);
  return (
    <>
      <AdminNav current="/admin/school-reports" />
      <h1 className="text-[30px] font-bold leading-tight">학교 정보 제보</h1>
      <p className="mt-2 text-muted-foreground">
        나이스 자료로 다시 적재하면 직접 고친 값은 덮어써져요. 출처 자료가 틀렸다면 교육청 나이스 담당에 정정을 요청해 주세요.
      </p>
      {items.length === 0 ? (
        <p className="mt-6 rounded-xl border p-6 text-center text-muted-foreground">기다리는 제보가 없어요.</p>
      ) : (
        <ul aria-label="제보 목록" className="mt-6 grid gap-4">
          {items.map((i) => (
            <li key={i.id} className="grid gap-3 rounded-xl border p-4">
              <p>
                <Link href={`/schools/${i.schoolId}`} className="font-semibold underline underline-offset-4">
                  {i.schoolName}
                </Link>{" "}
                <span className="text-sm text-muted-foreground">
                  {regionLabel(i.region)} · {fieldLabel(i.field)}
                </span>
              </p>
              <p className="whitespace-pre-wrap">{i.message}</p>
              <SchoolErrorCloseForm id={i.id} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
