import type { ReactNode } from "react";

// 하단 안내 페이지 공통 틀. 내용은 정책이 확정되면 채운다.
export function InfoPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <h1 className="text-[30px] font-bold leading-tight md:text-[40px]">{title}</h1>
      <div className="mt-6 max-w-[42rem] space-y-4 leading-relaxed">{children}</div>
    </article>
  );
}

export function PreparingNotice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-xl bg-warning-bg p-4 text-warning">
      {children}
    </p>
  );
}
