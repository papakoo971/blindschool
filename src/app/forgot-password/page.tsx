import type { Metadata } from "next";
import { PageShell } from "@/components/form-parts";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "비밀번호 찾기" };

export default function ForgotPasswordPage() {
  return (
    <PageShell title="비밀번호 찾기" lead="가입한 이메일로 비밀번호를 다시 정할 수 있는 주소를 보내 드려요.">
      <ForgotPasswordForm turnstileSiteKey={process.env.TURNSTILE_SITE_KEY || undefined} />
    </PageShell>
  );
}
