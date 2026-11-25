import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-12">
      <h1 className="text-[30px] font-bold leading-tight">페이지를 찾을 수 없어요</h1>
      <p className="mt-3 text-muted-foreground">주소를 다시 확인해 주세요.</p>
      <Link
        href="/"
        className="mt-6 inline-flex h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground"
      >
        처음으로
      </Link>
    </div>
  );
}
