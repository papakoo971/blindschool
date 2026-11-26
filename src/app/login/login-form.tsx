"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { Notice, SubmitButton, TextField } from "@/components/form-parts";
import { Turnstile, captchaHeaders } from "@/components/turnstile";
import { authClient, authErrorMessage } from "@/lib/auth-client";

export function LoginForm({
  next,
  passwordReset,
  turnstileSiteKey,
}: {
  next: string;
  passwordReset: boolean;
  turnstileSiteKey?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const onToken = useCallback((t: string | null) => setCaptcha(t), []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    if (!email || !password) {
      setError("이메일과 비밀번호를 모두 넣어 주세요.");
      return;
    }
    if (turnstileSiteKey && !captcha) {
      setError("자동 가입 방지 확인을 마쳐 주세요.");
      return;
    }
    setPending(true);
    const { error } = await authClient.signIn.email({
      email,
      password,
      fetchOptions: { headers: captchaHeaders(captcha) },
    });
    if (error) {
      setPending(false);
      setError(authErrorMessage(error));
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {passwordReset && !error && (
        <Notice tone="success">비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.</Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <TextField id="login-email" name="email" type="email" label="이메일" autoComplete="email" required />
      <TextField
        id="login-password"
        name="password"
        type="password"
        label="비밀번호"
        autoComplete="current-password"
        required
      />
      <Turnstile siteKey={turnstileSiteKey} onToken={onToken} />
      <SubmitButton pending={pending} pendingLabel="로그인하는 중…" className="w-full">
        로그인
      </SubmitButton>
    </form>
  );
}
