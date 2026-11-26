import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Notice } from "@/components/form-parts";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import { getReportCase } from "@/lib/moderation";
import { asReportTarget, reasonLabel } from "@/lib/moderation-rules";
import { ModerateForm, SuspendForm } from "../../../admin-forms";
import { AdminNav } from "../../../admin-nav";

export const metadata: Metadata = { title: "신고 처리", robots: { index: false } };

export default function ReportCasePage({ params }: PageProps<"/admin/reports/[type]/[id]">) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <Suspense fallback={<p className="text-muted-foreground">불러오는 중…</p>}>
        <ReportCase params={params} />
      </Suspense>
    </div>
  );
}

const STATUS = { published: "보이는 중", hidden: "숨김", deleted: "작성자가 지움" } as const;
const REPORT_STATUS = { open: "접수", resolved: "조치함", dismissed: "기각" } as const;

function formatDateTime(d: Date) {
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }).format(d);
}

async function ReportCase({ params }: { params: PageProps<"/admin/reports/[type]/[id]">["params"] }) {
  await requireAdmin();
  const { type, id } = await params;
  const targetType = asReportTarget(type);
  const c = targetType && /^\d{1,9}$/.test(id) ? await getReportCase(db, targetType, Number(id)) : null;
  if (!c) notFound();
  const what = c.targetType === "post" ? "글" : "댓글";

  return (
    <>
      <AdminNav current="/admin/reports" />
      <h1 className="text-[30px] font-bold leading-tight">
        신고된 {what} #{c.targetId}
      </h1>
      <div className="mt-6 grid max-w-[48rem] gap-6">
        <section aria-labelledby="content-heading" className="rounded-xl border p-4">
          <h2 id="content-heading" className="text-sm font-medium text-muted-foreground">
            내용 · {STATUS[c.content.status]} · 작성 {c.content.authorAlias ?? "탈퇴한 회원"} · {formatDateTime(c.content.createdAt)}
          </h2>
          {c.content.title && <p className="mt-2 text-lg font-semibold">{c.content.title}</p>}
          <p className="mt-2 whitespace-pre-wrap break-words">{c.content.body}</p>
          {c.content.status === "published" && (
            <Link
              href={`/community/${c.content.postId}`}
              target="_blank"
              className="mt-3 inline-flex min-h-11 items-center text-sm underline underline-offset-4"
            >
              게시판에서 보기 (새 창)
            </Link>
          )}
        </section>

        <section aria-labelledby="reports-heading">
          <h2 id="reports-heading" className="text-lg font-semibold">
            신고 {c.reports.length}건
          </h2>
          <ul className="mt-2 divide-y border-y">
            {c.reports.map((r) => (
              <li key={r.id} className="grid gap-1 px-2 py-3">
                <span>
                  {reasonLabel(r.reason)} <span className="text-sm text-muted-foreground">· {REPORT_STATUS[r.status]}</span>
                </span>
                {r.detail && <span className="whitespace-pre-wrap text-sm text-muted-foreground">“{r.detail}”</span>}
                <span className="text-sm text-muted-foreground">{formatDateTime(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="action-heading" className="grid gap-3">
          <h2 id="action-heading" className="text-lg font-semibold">
            조치
          </h2>
          <ModerateForm targetType={c.targetType} targetId={c.targetId} status={c.content.status} />
        </section>

        {c.content.authorId && (
          <section aria-labelledby="author-heading" className="grid gap-3">
            <h2 id="author-heading" className="text-lg font-semibold">
              작성자 이용 제한
            </h2>
            {c.authorStatus === "suspended" && <Notice tone="warning">이 작성자는 이용이 제한되어 있어요.</Notice>}
            <p className="text-sm text-muted-foreground">
              반복되거나 심각한 경우에만 써 주세요. 제한하면 로그인이 막히고 접속 중인 세션도 끊겨요.
            </p>
            <SuspendForm userId={c.content.authorId} suspended={c.authorStatus === "suspended"} />
          </section>
        )}
      </div>
    </>
  );
}
