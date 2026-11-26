"use client";
import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { CheckboxField, Notice, SubmitButton, TextField } from "@/components/form-parts";
import { Turnstile, captchaHeaders } from "@/components/turnstile";
import { ALIAS_MAX, ALIAS_MIN, PASSWORD_MIN, checkAlias } from "@/lib/account-rules";
import { authClient, authErrorMessage } from "@/lib/auth-client";

type Errors = Partial<Record<"email" | "password" | "passwordConfirm" | "alias" | "agree", string>>;

export function SignUpForm({ next, turnstileSiteKey }: { next: string; turnstileSiteKey?: string }) {
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const onToken = useCallback((t: string | null) => setCaptcha(t), []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    const passwordConfirm = String(fd.get("passwordConfirm") ?? "");
    const aliasCheck = checkAlias(fd.get("alias"));

    const found: Errors = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) found.email = "이메일 주소 형식을 확인해 주세요.";
    if (password.length < PASSWORD_MIN) found.password = `비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`;
    if (password !== passwordConfirm) found.passwordConfirm = "비밀번호가 서로 달라요.";
    if (!aliasCheck.ok) found.alias = aliasCheck.message;
    if (!fd.get("agreePrivacy") || !fd.get("agreeTerms")) found.agree = "두 가지 모두 동의해야 가입할 수 있어요.";
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length > 0 || !aliasCheck.ok) {
      const firstKey = Object.keys(found)[0];
      document.getElementById(`signup-${firstKey === "agree" ? "agreePrivacy" : firstKey}`)?.focus();
      return;
    }
    if (turnstileSiteKey && !captcha) {
      setFormError("자동 가입 방지 확인을 마쳐 주세요.");
      return;
    }

    setPending(true);
    const verifyTarget = next ? `/verify?next=${encodeURIComponent(next)}` : "/verify";
    const { error } = await authClient.signUp.email({
      email,
      password,
      name: aliasCheck.alias,
      callbackURL: verifyTarget,
      fetchOptions: { headers: captchaHeaders(captcha) },
    });
    setPending(false);
    if (error) {
      if (error.code === "ALIAS_TAKEN" || error.code === "INVALID_ALIAS") {
        setErrors({ alias: authErrorMessage(error) });
        document.getElementById("signup-alias")?.focus();
      } else {
        setFormError(authErrorMessage(error));
      }
      return;
    }
    setSentTo(email);
  }

  if (sentTo) {
    return (
      <Notice tone="success" title="확인 메일을 보냈어요">
        <p>
          <strong>{sentTo}</strong>로 보낸 메일의 주소를 열면 가입이 끝나요. 메일이 보이지 않으면 스팸함도 확인해
          주세요.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          이미 가입한 이메일이라면 새 메일이 가지 않을 수 있어요. 그때는{" "}
          <Link href="/login" className="underline underline-offset-4">
            로그인
          </Link>
          하거나 비밀번호를 다시 정해 주세요.
        </p>
      </Notice>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {formError && <Notice tone="error">{formError}</Notice>}
      <TextField
        id="signup-email"
        name="email"
        type="email"
        label="이메일"
        autoComplete="email"
        hint="로그인과 비밀번호 찾기에 써요. 게시판에는 보이지 않아요."
        error={errors.email}
        required
      />
      <TextField
        id="signup-password"
        name="password"
        type="password"
        label="비밀번호"
        autoComplete="new-password"
        hint={`${PASSWORD_MIN}자 이상`}
        error={errors.password}
        required
      />
      <TextField
        id="signup-passwordConfirm"
        name="passwordConfirm"
        type="password"
        label="비밀번호 확인"
        autoComplete="new-password"
        error={errors.passwordConfirm}
        required
      />
      <TextField
        id="signup-alias"
        name="alias"
        label="별칭"
        autoComplete="off"
        maxLength={ALIAS_MAX}
        hint={`게시판에 보이는 이름이에요. ${ALIAS_MIN}~${ALIAS_MAX}자 한글·영문·숫자. 실명이나 학교를 짐작할 수 있는 이름은 피해 주세요. 가입 뒤에는 바꿀 수 없어요.`}
        error={errors.alias}
        required
      />
      <fieldset className="grid gap-3 rounded-xl border p-4">
        <legend className="px-1 text-sm font-medium">동의</legend>
        <CheckboxField id="signup-agreePrivacy" name="agreePrivacy" error={errors.agree}>
          <Link href="/privacy" target="_blank" className="underline underline-offset-4">
            개인정보 처리방침
          </Link>
          에 동의해요. (필수)
        </CheckboxField>
        <CheckboxField id="signup-agreeTerms" name="agreeTerms">
          <Link href="/terms" target="_blank" className="underline underline-offset-4">
            이용약관
          </Link>
          에 동의해요. (필수)
        </CheckboxField>
      </fieldset>
      <Turnstile siteKey={turnstileSiteKey} onToken={onToken} />
      <SubmitButton pending={pending} pendingLabel="가입하는 중…" className="w-full">
        가입하기
      </SubmitButton>
    </form>
  );
}
