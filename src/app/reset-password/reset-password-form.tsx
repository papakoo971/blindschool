"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Notice, SubmitButton, TextField } from "@/components/form-parts";
import { PASSWORD_MIN } from "@/lib/account-rules";
import { authClient, authErrorMessage } from "@/lib/auth-client";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password") ?? "");
    if (password.length < PASSWORD_MIN) {
      setError(`비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`);
      return;
    }
    if (password !== String(fd.get("passwordConfirm") ?? "")) {
      setError("비밀번호가 서로 달라요.");
      return;
    }
    setPending(true);
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    setPending(false);
    if (error) {
      setError(authErrorMessage(error));
      return;
    }
    router.replace("/login?reset=1");
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {error && <Notice tone="error">{error}</Notice>}
      <TextField
        id="reset-password"
        name="password"
        type="password"
        label="새 비밀번호"
        hint={`${PASSWORD_MIN}자 이상`}
        autoComplete="new-password"
        required
      />
      <TextField
        id="reset-passwordConfirm"
        name="passwordConfirm"
        type="password"
        label="새 비밀번호 확인"
        autoComplete="new-password"
        required
      />
      <SubmitButton pending={pending} className="w-full">
        비밀번호 바꾸기
      </SubmitButton>
    </form>
  );
}
