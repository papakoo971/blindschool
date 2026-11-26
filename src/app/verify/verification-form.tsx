"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CheckboxField, Notice, SelectField, SubmitButton } from "@/components/form-parts";
import { CLAIMED_POSITION_OPTIONS } from "@/lib/teacher-verification-rules";

const MAX_MB = 5;

export function VerificationForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [fileError, setFileError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get("file");
    setError("");
    setFileError("");
    if (!fd.get("position")) {
      setError("직위를 골라 주세요.");
      document.getElementById("verify-position")?.focus();
      return;
    }
    if (!(file instanceof File) || file.size === 0) {
      setFileError("재직증명서 PDF를 골라 주세요.");
      document.getElementById("verify-file")?.focus();
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setFileError(`파일이 ${MAX_MB}MB보다 커요. 더 작은 PDF로 저장해 주세요.`);
      return;
    }
    if (!fd.get("agreeSubmit") || !fd.get("agreeMasked")) {
      setError("두 가지 확인에 모두 체크해 주세요.");
      return;
    }
    setPending(true);
    try {
      const res = await fetch("/api/teacher-verification", { method: "POST", body: fd });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        setError(body?.message ?? "신청을 보내지 못했어요. 잠시 후 다시 시도해 주세요.");
        setPending(false);
        return;
      }
    } catch {
      setError("인터넷 연결을 확인하고 다시 시도해 주세요.");
      setPending(false);
      return;
    }
    form.reset();
    setPending(false);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5 rounded-xl border p-4 md:p-6" aria-labelledby="form-heading">
      <h2 id="form-heading" className="text-lg font-semibold">
        인증 신청
      </h2>
      {error && <Notice tone="error">{error}</Notice>}
      <SelectField id="verify-position" name="position" label="직위" defaultValue="" required>
        <option value="" disabled>
          골라 주세요
        </option>
        {CLAIMED_POSITION_OPTIONS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </SelectField>
      <div className="grid gap-2">
        <label htmlFor="verify-file" className="text-sm font-medium">
          재직증명서 (PDF, {MAX_MB}MB 이하)
        </label>
        <input
          id="verify-file"
          name="file"
          type="file"
          accept="application/pdf,.pdf"
          aria-invalid={fileError ? true : undefined}
          aria-describedby={fileError ? "verify-file-error" : undefined}
          className="block w-full text-base file:mr-3 file:h-11 file:rounded-lg file:border file:border-input file:bg-background file:px-4 file:font-medium"
        />
        {fileError && (
          <p id="verify-file-error" className="text-sm text-destructive">
            {fileError}
          </p>
        )}
      </div>
      <fieldset className="grid gap-3">
        <legend className="sr-only">제출 전 확인</legend>
        <CheckboxField id="verify-agreeSubmit" name="agreeSubmit">
          교원 확인을 위해 재직증명서를 제출하고, 운영자가 그 내용을 보는 것에 동의해요. 결정이 나면 파일은 바로
          지워져요. (필수)
        </CheckboxField>
        <CheckboxField id="verify-agreeMasked" name="agreeMasked">
          주민등록번호 뒷자리를 가렸어요. (필수)
        </CheckboxField>
      </fieldset>
      <SubmitButton pending={pending} pendingLabel="보내는 중…" className="w-full md:w-auto md:justify-self-start">
        인증 신청하기
      </SubmitButton>
    </form>
  );
}
