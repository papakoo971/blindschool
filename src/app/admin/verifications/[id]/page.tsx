import { ArrowLeftIcon, ExternalLinkIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Notice } from "@/components/form-parts";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import { levelLabel, regionLabel } from "@/lib/school-codes";
import {
  REJECT_REASONS,
  categoryFor,
  claimedPositionLabel,
  getRequestForReview,
} from "@/lib/teacher-verification";
import { DecisionForms } from "./decision-forms";

export const metadata: Metadata = { title: "인증 신청 검토", robots: { index: false } };

// 정부24 발급문서 진위확인. 메뉴 위치가 바뀔 수 있어 첫 화면으로 연결하고 경로를 글로 안내한다.
const GOV24_URL = "https://www.gov.kr/";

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

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

async function Review({ params }: { params: PageProps<"/admin/verifications/[id]">["params"] }) {
  await requireAdmin();
  const { id } = await params;
  const request = /^\d{1,9}$/.test(id) ? await getRequestForReview(db, Number(id)) : null;
  if (!request) notFound();
  const s = request.screening;
  const x = s?.extracted;

  return (
    <article className="mt-4 grid max-w-[48rem] gap-6">
      <h1 className="text-[30px] font-bold leading-tight">신청 #{request.id}</h1>

      {request.status === "pending" && s && (
        <Notice
          tone={s.outcome === "ready" ? "success" : "warning"}
          title={s.outcome === "ready" ? "자동 심사 통과 — 발급처 진위확인만 하면 돼요" : "자동 심사: 직접 확인할 것이 있어요"}
        >
          {s.flags.length > 0 ? (
            <ul className="mt-1 grid list-disc gap-1 pl-5">
              {s.flags.map((f) => (
                <li key={f.code}>{f.message}</li>
              ))}
            </ul>
          ) : (
            <p>주민등록번호 가림, 문서 종류, 발급일(90일 이내), 재직 기간, 직위, 학교·지역, 편집 흔적을 확인했어요.</p>
          )}
        </Notice>
      )}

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
          ...(x
            ? ([
                ["문서확인번호", x.confirmationNumber ?? "찾지 못함"],
                ["발급일", x.issuedOn ? formatDate(x.issuedOn) : "찾지 못함"],
                [
                  "학교·지역",
                  x.school
                    ? `${x.school.name} · ${regionLabel(x.school.region)} · ${levelLabel(x.school.level)}`
                    : x.region
                      ? `${regionLabel(x.region)} (교육지원청)`
                      : "찾지 못함",
                ],
                ["재직 기간 끝", x.periodEnd ? formatDate(x.periodEnd) : x.isFixedTerm ? "찾지 못함" : "현재 재직"],
              ] as [string, string][])
            : []),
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
          <section aria-labelledby="authenticity-heading" className="grid gap-3 rounded-xl border p-4">
            <h2 id="authenticity-heading" className="text-lg font-semibold">
              1. 발급처 진위확인 (필수)
            </h2>
            <ol className="grid list-decimal gap-1 pl-5 leading-relaxed">
              <li>
                <a
                  href={GOV24_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
                >
                  정부24
                  <ExternalLinkIcon aria-hidden="true" className="size-4" />
                  <span className="sr-only">(새 창)</span>
                </a>
                에서 ‘발급문서 진위확인’을 열어요.
              </li>
              <li>
                문서확인번호 <strong className="font-mono">{x?.confirmationNumber ?? "(문서에서 직접 찾기)"}</strong>
                를 넣고 조회해요.
              </li>
              <li>조회된 문서의 성명·소속·직위·재직 기간이 제출한 PDF와 같은지 봐요.</li>
              <li>번호가 없거나 정부24 문서가 아니면 발급 기관(학교 행정실·교육지원청)에 전화로 확인해요.</li>
            </ol>
            <a
              href={`/admin/verifications/${request.id}/file`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 w-fit items-center gap-2 rounded-lg border border-input px-4 font-medium hover:bg-accent"
            >
              제출한 재직증명서 열기
              <ExternalLinkIcon aria-hidden="true" className="size-4" />
              <span className="sr-only">(새 창, 열람 기록이 남아요)</span>
            </a>
            <p className="text-sm text-muted-foreground">
              파일을 열면 열람 기록이 남아요. 이름과 학교명은 어디에도 적지 마세요.
            </p>
          </section>
          <DecisionForms
            requestId={request.id}
            defaults={{
              region: x?.region ?? null,
              category: x?.positionCategory ?? categoryFor(request.claimedPosition),
              isFixedTerm: x?.isFixedTerm ?? request.claimedPosition === "fixed_term_teacher",
              expiresOn: x?.periodEnd ?? null,
            }}
            rejectReasons={[...REJECT_REASONS]}
          />
        </>
      )}
    </article>
  );
}
