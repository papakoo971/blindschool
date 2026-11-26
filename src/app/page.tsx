import Link from "next/link";
import { Suspense } from "react";
import { SchoolSearchForm } from "@/components/school-search-form";
import { getViewer } from "@/lib/access";

export default function Home() {
  return (
    <>
      <section aria-labelledby="home-heading" className="bg-muted">
        <div className="mx-auto w-full max-w-[1120px] px-4 py-12 md:py-16">
          <h1 id="home-heading" className="text-[30px] font-bold leading-tight md:text-[40px]">
            어느 학교를 찾고 있나요?
          </h1>
          <p className="mt-3 text-muted-foreground">경상북도 구미·김천·경산·칠곡의 학교를 찾아볼 수 있어요.</p>
          <div className="mt-8">
            <SchoolSearchForm idPrefix="home" />
          </div>
          <p className="mt-4">
            <Link
              href="/schools"
              className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
            >
              전체 학교 보기
            </Link>
          </p>
        </div>
      </section>
      <section aria-labelledby="board-heading" className="mx-auto w-full max-w-[1120px] px-4 py-10">
        <h2 id="board-heading" className="text-xl font-semibold">
          지역 게시판
        </h2>
        <Suspense fallback={<BoardIntro verified={false} />}>
          <BoardIntroForViewer />
        </Suspense>
      </section>
    </>
  );
}

async function BoardIntroForViewer() {
  const viewer = await getViewer();
  return <BoardIntro verified={viewer?.teacher.status === "approved"} />;
}

function BoardIntro({ verified }: { verified: boolean }) {
  const button = "inline-flex h-11 items-center rounded-lg px-5 font-medium";
  if (verified) {
    return (
      <>
        <p className="mt-2 text-muted-foreground">같은 지역 교원에게 별칭으로 묻고 답해요.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/community" className={`${button} border border-input hover:bg-accent`}>
            게시판 보기
          </Link>
          <Link href="/community/new" className={`${button} bg-primary text-primary-foreground hover:bg-primary/90`}>
            질문하기
          </Link>
        </div>
      </>
    );
  }
  return (
    <>
      <p className="mt-2 text-muted-foreground">교원 인증 후 지역·직위별 질문과 답변을 볼 수 있어요.</p>
      <Link href="/verify" className={`${button} mt-4 bg-primary text-primary-foreground hover:bg-primary/90`}>
        교원 인증하기
      </Link>
    </>
  );
}
