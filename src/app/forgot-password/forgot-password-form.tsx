"use client";
import { useCallback, useState, type FormEvent } from "react";
import { Notice, SubmitButton, TextField } from "@/components/form-parts";
import { Turnstile, captchaHeaders } from "@/components/turnstile";
import { authClient, authErrorMessage } from "@/lib/auth-client";

export function ForgotPasswordForm({ turnstileSiteKey }: { turnstileSiteKey?: string }) {
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const onToken = useCallback((t: string | null) => setCaptcha(t), []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    if (!email) {
      setError("이메일을 넣어 주세요.");
      return;
    }
    setPending(true);
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: "/reset-password",
      fetchOptions: { headers: captchaHeaders(captcha) },
    });
    setPending(false);
    // 가입 여부가 드러나지 않도록, 요청 횟수 초과 외에는 같은 안내를 보인다.
    if (error && error.status === 429) {
      setError(authErrorMessage(error));
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <Notice tone="success" title="메일을 확인해 주세요">
        가입된 이메일이라면 비밀번호를 다시 정할 수 있는 주소를 보냈어요. 주소는 1시간 동안 쓸 수 있어요.
      </Notice>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {error && <Notice tone="error">{error}</Notice>}
      <TextField id="forgot-email" name="email" type="email" label="이메일" autoComplete="email" required />
      <Turnstile siteKey={turnstileSiteKey} onToken={onToken} />
      <SubmitButton pending={pending} className="w-full">
        주소 받기
      </SubmitButton>
    </form>
  );
}
