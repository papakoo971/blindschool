import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageShell } from "@/components/form-parts";
import { safeNextPath } from "@/lib/account-rules";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "로그인" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <PageShell title="로그인">
      <Suspense>
        <LoginFormWithNext searchParams={searchParams} />
      </Suspense>
      <div className="mt-6 grid gap-2 text-sm text-muted-foreground">
        <p>
          <Link href="/forgot-password" className="inline-flex min-h-11 items-center underline underline-offset-4">
            비밀번호를 잊었어요
          </Link>
        </p>
        <p>
          처음이신가요?{" "}
          <Link href="/signup" className="font-medium text-primary underline underline-offset-4">
            회원 가입
          </Link>
        </p>
      </div>
    </PageShell>
  );
}

async function LoginFormWithNext({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next, reset } = await searchParams;
  return (
    <LoginForm
      next={safeNextPath(next)}
      passwordReset={reset === "1"}
      turnstileSiteKey={process.env.TURNSTILE_SITE_KEY || undefined}
    />
  );
}
