import Link from "next/link";

export default function SchoolNotFound() {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-12">
      <h1 className="text-[30px] font-bold leading-tight">학교를 찾을 수 없어요</h1>
      <p className="mt-3 text-muted-foreground">
        주소가 잘못되었거나 등록되지 않은 학교예요.
      </p>
      <Link
        href="/schools"
        className="mt-6 inline-flex h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground"
      >
        학교 찾기로 가기
      </Link>
    </div>
  );
}
