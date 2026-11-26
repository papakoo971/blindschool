import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Notice } from "@/components/form-parts";
import { TEACHER_STATUS_LABEL, requireMember } from "@/lib/access";
import { expiringSoon, safeNextPath, todayInKorea } from "@/lib/account-rules";
import { regionLabel } from "@/lib/school-codes";
import { POSITION_CATEGORIES, PENDING_EXPIRY_DAYS, claimedPositionLabel } from "@/lib/teacher-verification";
import { CancelRequestButton } from "./cancel-request-button";
import { VerificationForm } from "./verification-form";

export const metadata: Metadata = { title: "교원 인증" };

export default function VerifyPage({ searchParams }: PageProps<"/verify">) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <div className="max-w-[40rem]">
        <h1 className="text-[30px] font-bold leading-tight md:text-[36px]">교원 인증</h1>
        <Suspense fallback={<p className="mt-6 text-muted-foreground">인증 상태를 불러오는 중이에요…</p>}>
          <VerifyBody searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

function formatDate(d: Date | string) {
  const date = typeof d === "string" ? new Date(`${d}T00:00:00+09:00`) : d;
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "long", timeZone: "Asia/Seoul" }).format(date);
}

async function VerifyBody({ searchParams }: { searchParams: PageProps<"/verify">["searchParams"] }) {
  const { next: rawNext } = await searchParams;
  const next = safeNextPath(rawNext, "");
  const viewer = await requireMember(next ? `/verify?next=${encodeURIComponent(next)}` : "/verify");
  const { status, credential, latestRequest } = viewer.teacher;

  return (
    <div className="mt-6 grid gap-6">
      <p className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">현재 상태</span>
        <strong className="rounded-full bg-muted px-3 py-1 text-sm">{TEACHER_STATUS_LABEL[status]}</strong>
      </p>

      {status === "approved" && credential && expiringSoon(credential, todayInKorea()) !== null && (
        <Notice tone="warning" title={`교원 인증이 ${expiringSoon(credential, todayInKorea())}일 뒤에 끝나요`}>
          재계약했다면 아래에서 새 재직증명서로 다시 인증해 주세요. 계정과 쓴 글은 그대로 남아요.
        </Notice>
      )}
      {status === "approved" && credential && (
        <>
          <Notice tone="success" title="교원 인증을 마쳤어요">
            <p>
              {POSITION_CATEGORIES.find((c) => c.value === credential.positionCategory)?.label} ·{" "}
              {regionLabel(credential.region)}
              {credential.expiresOn && <> · {formatDate(credential.expiresOn)}까지</>}
            </p>
          </Notice>
          {next && (
            <Link
              href={next}
              className="inline-flex h-11 w-fit items-center rounded-lg bg-primary px-5 font-medium text-primary-foreground"
            >
              하던 일 계속하기
            </Link>
          )}
        </>
      )}

      {status === "pending" && latestRequest && (
        <>
          <Notice tone="warning" title="운영자가 재직증명서를 확인하고 있어요">
            <p>
              {formatDate(latestRequest.submittedAt)}에 {claimedPositionLabel(latestRequest.claimedPosition)}(으)로
              신청했어요. 결과가 나오면 이 화면에서 확인할 수 있어요. {PENDING_EXPIRY_DAYS}일 안에 결정되지 않으면
              신청이 자동으로 정리되고 파일도 지워져요.
            </p>
          </Notice>
          <CancelRequestButton />
        </>
      )}

      {status === "rejected" && latestRequest?.rejectReason && (
        <Notice tone="error" title="신청이 반려되었어요">
          <p>사유: {latestRequest.rejectReason}</p>
          <p className="mt-1">제출한 파일은 지웠어요. 내용을 고쳐 다시 신청할 수 있어요.</p>
        </Notice>
      )}
      {status === "expired" && (
        <Notice tone="warning" title="교원 인증 기간이 끝났어요">
          새 재직증명서로 다시 인증하면 게시판을 계속 쓸 수 있어요.
        </Notice>
      )}
      {status === "revoked" && (
        <Notice tone="error" title="교원 인증이 취소되었어요">
          문의 페이지로 연락하거나, 새 재직증명서로 다시 신청해 주세요.
        </Notice>
      )}

      {(status === "none" ||
        status === "rejected" ||
        status === "expired" ||
        status === "revoked" ||
        (status === "approved" && credential && expiringSoon(credential, todayInKorea()) !== null)) && (
        <>
          <section aria-labelledby="how-heading" className="grid gap-3">
            <h2 id="how-heading" className="text-lg font-semibold">
              이렇게 확인해요
            </h2>
            <ol className="grid list-decimal gap-2 pl-5 leading-relaxed">
              <li>
                정부24나 나이스에서 <strong>최근 90일 안에 발급한 재직증명서 원본 PDF</strong>를 받아 주세요. 문서확인번호가
                보이는 원본이어야 하고, 고치거나 다시 저장하면 확인이 늦어져요.
              </li>
              <li>
                <strong>주민등록번호 뒷자리는 가린 채로</strong> 발급받아 주세요. 뒷자리가 보이면 바로 반려하고 파일을
                저장하지 않아요.
              </li>
              <li>
                내자마자 자동으로 문서를 확인해요. 문제가 없으면 운영자가 발급처에서 진위만 확인하고 승인해요.
              </li>
              <li>이름과 학교명은 저장하지 않아요. 직위 분류, 소속 지역, 기간제 종료일만 남고, 파일은 결정 즉시 지워요.</li>
            </ol>
            <p className="text-sm text-muted-foreground">
              운영자는 확인하는 동안 문서의 이름과 학교를 보게 돼요. 운영자는 검토 화면에서 별칭을 볼 수 없어요.
            </p>
          </section>
          <VerificationForm />
        </>
      )}
    </div>
  );
}
