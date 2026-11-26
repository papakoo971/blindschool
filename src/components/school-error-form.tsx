"use client";
import { useActionState, useState } from "react";
import { Notice, SelectField, SubmitButton } from "@/components/form-parts";
import { schoolErrorAction, type ReportState } from "@/app/community/report-actions";
import { DETAIL_MAX, SCHOOL_ERROR_FIELDS } from "@/lib/moderation-rules";

export function SchoolErrorForm({ schoolId }: { schoolId: number }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ReportState, FormData>(schoolErrorAction, {});
  if (state.done) {
    return (
      <p role="status" className="text-muted-foreground">
        제보를 받았어요. 출처 자료를 확인해 고칠게요. 고맙습니다.
      </p>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
      >
        정보가 틀렸나요? 오류 제보하기
      </button>
    );
  }
  return (
    <form action={action} className="grid gap-4 rounded-xl border p-4" aria-label="학교 정보 오류 제보">
      <input type="hidden" name="schoolId" value={schoolId} />
      <SelectField id="school-error-field" name="field" label="틀린 정보" defaultValue="">
        <option value="" disabled>
          골라 주세요
        </option>
        {SCHOOL_ERROR_FIELDS.map((f) => (
          <option key={f.value} value={f.value}>
            {f.label}
          </option>
        ))}
      </SelectField>
      <div className="grid gap-2">
        <label htmlFor="school-error-message" className="text-sm font-medium">
          무엇이 어떻게 다른가요?
        </label>
        <textarea
          id="school-error-message"
          name="message"
          rows={3}
          maxLength={DETAIL_MAX}
          className="w-full rounded-lg border border-input bg-background p-3 text-base"
        />
      </div>
      {state.message && <Notice tone="error">{state.message}</Notice>}
      <div className="flex gap-2">
        <SubmitButton pending={pending} pendingLabel="보내는 중…">
          제보하기
        </SubmitButton>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="inline-flex h-11 items-center rounded-lg border border-input px-4 font-medium hover:bg-accent"
        >
          그만두기
        </button>
      </div>
    </form>
  );
}
