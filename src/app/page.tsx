import Link from "next/link";
import { SchoolSearchForm } from "@/components/school-search-form";

export default function Home() {
  return (
    <section aria-labelledby="home-heading" className="bg-muted">
      <div className="mx-auto w-full max-w-[1120px] px-4 py-12 md:py-16">
        <h1 id="home-heading" className="text-[30px] font-bold leading-tight md:text-[40px]">
          어느 학교를 찾고 있나요?
        </h1>
        <p className="mt-3 text-muted-foreground">
          경상북도 구미·김천·경산·칠곡의 학교를 찾아볼 수 있어요.
        </p>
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
  );
}
