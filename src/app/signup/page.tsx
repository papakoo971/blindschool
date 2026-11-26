import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageShell } from "@/components/form-parts";
import { safeNextPath } from "@/lib/account-rules";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "회원 가입" };

export default function SignUpPage({ searchParams }: PageProps<"/signup">) {
  return (
    <PageShell
      title="회원 가입"
      lead="가입한 뒤 재직증명서로 교원 인증을 마치면 지역 게시판을 쓸 수 있어요."
    >
      <Suspense>
        <SignUpFormWithNext searchParams={searchParams} />
      </Suspense>
      <p className="mt-6 text-sm text-muted-foreground">
        이미 가입했나요?{" "}
        <Link href="/login" className="font-medium text-primary underline underline-offset-4">
          로그인
        </Link>
      </p>
    </PageShell>
  );
}

async function SignUpFormWithNext({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const { next } = await searchParams;
  return <SignUpForm next={safeNextPath(next, "")} turnstileSiteKey={process.env.TURNSTILE_SITE_KEY || undefined} />;
}
