import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageShell } from "@/components/form-parts";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "비밀번호 찾기" };

export default function ForgotPasswordPage() {
  return (
    <PageShell title="비밀번호 찾기" lead="가입한 이메일로 비밀번호를 다시 정할 수 있는 주소를 보내 드려요.">
      <Suspense>
        <FormWithRuntimeKey />
      </Suspense>
    </PageShell>
  );
}

// Turnstile 사이트 키를 빌드가 아니라 요청 때 읽는다. 키를 바꿔도 이미지를 다시 빌드할 필요가 없다.
async function FormWithRuntimeKey() {
  await connection();
  return <ForgotPasswordForm turnstileSiteKey={process.env.TURNSTILE_SITE_KEY || undefined} />;
}
