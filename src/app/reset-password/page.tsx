import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Notice, PageShell } from "@/components/form-parts";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "비밀번호 다시 정하기" };

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <PageShell title="비밀번호 다시 정하기">
      <Suspense>
        <ResetBody searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function ResetBody({ searchParams }: { searchParams: PageProps<"/reset-password">["searchParams"] }) {
  const { token, error } = await searchParams;
  if (typeof token !== "string" || !token || error) {
    return (
      <Notice tone="error" title="주소가 만료되었거나 올바르지 않아요">
        <Link href="/forgot-password" className="underline underline-offset-4">
          비밀번호 찾기
        </Link>
        에서 다시 요청해 주세요.
      </Notice>
    );
  }
  return <ResetPasswordForm token={token} />;
}
