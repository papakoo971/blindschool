import { ArrowLeftIcon, ExternalLinkIcon, InfoIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SchoolErrorForm } from "@/components/school-error-form";
import { getViewer } from "@/lib/access";
import { levelLabel, regionLabel } from "@/lib/school-codes";
import { getSchool } from "@/lib/school-queries";

export const metadata: Metadata = { title: "학교 정보" };

export default function SchoolProfilePage({ params }: PageProps<"/schools/[id]">) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <Link
        href="/schools"
        className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        학교 찾기
      </Link>
      <Suspense fallback={<p className="mt-6 text-muted-foreground">학교 정보를 불러오는 중이에요…</p>}>
        <SchoolProfile params={params} />
      </Suspense>
    </div>
  );
}

function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${y}년 ${Number(m)}월 ${Number(d)}일`;
}

async function SchoolProfile({ params }: { params: PageProps<"/schools/[id]">["params"] }) {
  const { id } = await params;
  // 숫자가 아닌 주소(예: /schools/abc)도 없는 학교로 처리한다.
  const school = /^\d{1,10}$/.test(id) ? await getSchool(Number(id)) : null;
  if (!school) notFound();

  const rows: { label: string; value: React.ReactNode }[] = [
    { label: "학교명", value: school.name },
    { label: "지역", value: `경상북도 ${regionLabel(school.region)}` },
    {
      label: "학교급",
      value:
        school.levelSourceName && school.levelSourceName !== levelLabel(school.level)
          ? `${levelLabel(school.level)} (${school.levelSourceName})`
          : levelLabel(school.level),
    },
    { label: "주소", value: school.address ?? "등록된 주소 없음" },
    {
      label: "홈페이지",
      value: school.homepage ? (
        <a
          href={school.homepage}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 break-all text-primary underline underline-offset-4"
        >
          {school.homepage}
          <ExternalLinkIcon aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">(새 창에서 열림)</span>
        </a>
      ) : (
        "등록된 홈페이지 없음"
      ),
    },
  ];

  return (
    <article aria-labelledby="school-name" className="mt-4">
      <h1 id="school-name" className="text-[30px] font-bold leading-tight md:text-[40px]">
        {school.name}
      </h1>
      <p className="mt-2 text-muted-foreground">
        {regionLabel(school.region)} · {levelLabel(school.level)}
      </p>

      {!school.isActive && (
        <div role="status" className="mt-6 flex gap-3 rounded-xl bg-warning-bg p-4 text-warning">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <p>
            <strong className="font-semibold">더 이상 운영하지 않는 학교예요.</strong> 최근 자료에서
            이 학교가 빠졌어요. 폐교·이전·통합 여부는 교육청에 확인해 주세요.
          </p>
        </div>
      )}

      <dl className="mt-8 divide-y border-y">
        {rows.map((row) => (
          <div key={row.label} className="grid gap-1 px-2 py-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
            <dt className="text-sm font-medium text-muted-foreground sm:text-base">{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-4 text-sm text-muted-foreground">
        자료 출처: {school.source}
        {school.sourceUpdatedOn && <> · 기준일 {formatDate(school.sourceUpdatedOn)}</>}
      </p>

      <div className="mt-2">
        <Suspense fallback={null}>
          <SchoolErrorSection schoolId={school.id} />
        </Suspense>
      </div>

      <section aria-labelledby="ask-heading" className="mt-8 rounded-xl bg-muted p-4 md:p-6">
        <h2 id="ask-heading" className="text-lg font-semibold">
          이 지역 교원에게 묻고 싶은 게 있나요?
        </h2>
        <p className="mt-1 text-muted-foreground">
          {regionLabel(school.region)} · {levelLabel(school.level)} 대상으로 질문을 올릴 수 있어요. 교원 인증이 필요해요.
          질문에는 이 학교 이름이 저장되지 않아요.
        </p>
        <Link
          href={`/community/new?${new URLSearchParams({ region: school.region, level: school.level })}`}
          className="mt-4 inline-flex h-11 items-center rounded-lg bg-primary px-5 font-medium text-primary-foreground hover:bg-primary/90"
        >
          이 지역 교원에게 질문하기
        </Link>
      </section>
    </article>
  );
}

/** 오류 제보는 로그인한 회원만. 비회원에게는 로그인 안내 링크를 보인다. */
async function SchoolErrorSection({ schoolId }: { schoolId: number }) {
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/schools/${schoolId}`)}`}
        className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
      >
        정보가 틀렸나요? 로그인하고 오류 제보하기
      </Link>
    );
  }
  return <SchoolErrorForm schoolId={schoolId} />;
}
