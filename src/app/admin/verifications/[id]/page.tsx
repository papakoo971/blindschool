import { ArrowLeftIcon, ExternalLinkIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Notice } from "@/components/form-parts";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import {
  REJECT_REASONS,
  categoryFor,
  claimedPositionLabel,
  getRequestForReview,
} from "@/lib/teacher-verification";
import { DecisionForms } from "./decision-forms";

export const metadata: Metadata = { title: "인증 신청 검토", robots: { index: false } };

export default function ReviewPage({ params }: PageProps<"/admin/verifications/[id]">) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <Link
        href="/admin/verifications"
        className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        검토 목록
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">불러오는 중…</p>}>
        <Review params={params} />
      </Suspense>
    </div>
  );
}

async function Review({ params }: { params: PageProps<"/admin/verifications/[id]">["params"] }) {
  await requireAdmin();
  const { id } = await params;
  const request = /^\d{1,9}$/.test(id) ? await getRequestForReview(db, Number(id)) : null;
  if (!request) notFound();

  return (
    <article className="mt-4 grid max-w-[40rem] gap-6">
      <h1 className="text-[30px] font-bold leading-tight">신청 #{request.id}</h1>
      <dl className="divide-y border-y">
        {[
          ["가입 이메일", request.email],
          ["고른 직위", claimedPositionLabel(request.claimedPosition)],
          [
            "신청 시각",
            new Intl.DateTimeFormat("ko-KR", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Seoul" }).format(
              request.submittedAt,
            ),
          ],
          ["파일 크기", `${Math.ceil(request.fileSize / 1024).toLocaleString("ko-KR")}KB`],
        ].map(([label, value]) => (
          <div key={label} className="grid gap-1 px-2 py-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
            <dd className="break-all">{value}</dd>
          </div>
        ))}
      </dl>

      {request.status !== "pending" ? (
        <Notice tone="info" title="이미 처리된 신청이에요">
          상태: {request.status}
          {request.rejectReason && <> · 사유: {request.rejectReason}</>}
        </Notice>
      ) : (
        <>
          <a
            href={`/admin/verifications/${request.id}/file`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 w-fit items-center gap-2 rounded-lg border border-input px-4 font-medium hover:bg-accent"
          >
            재직증명서 열기
            <ExternalLinkIcon aria-hidden="true" className="size-4" />
            <span className="sr-only">(새 창, 열람 기록이 남아요)</span>
          </a>
          <p className="text-sm text-muted-foreground">
            파일을 열면 열람 기록이 남아요. 확인할 것: 직위, 소속 학교의 시군(구미·김천·경산·칠곡), 재직 기간,
            주민등록번호 뒷자리가 가려졌는지. 이름과 학교명은 어디에도 적지 마세요.
          </p>
          <DecisionForms
            requestId={request.id}
            defaultCategory={categoryFor(request.claimedPosition)}
            defaultFixedTerm={request.claimedPosition === "fixed_term_teacher"}
            rejectReasons={[...REJECT_REASONS]}
          />
        </>
      )}
    </article>
  );
}
