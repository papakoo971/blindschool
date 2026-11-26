"use client";
import { FlagIcon } from "lucide-react";
import { useActionState, useId, useState } from "react";
import { Notice, SubmitButton } from "@/components/form-parts";
import { reportAction, type ReportState } from "@/app/community/report-actions";
import { DETAIL_MAX, REPORT_REASONS } from "@/lib/moderation-rules";

/** 글·댓글 신고. 누르면 사유를 고르는 작은 양식이 열린다. */
export function ReportButton({ targetType, targetId }: { targetType: "post" | "comment"; targetId: number }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ReportState, FormData>(reportAction, {});
  const id = useId();
  const what = targetType === "post" ? "글" : "댓글";

  if (state.done) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {state.message ?? "신고를 접수했어요. 운영자가 확인할게요."}
      </p>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        <FlagIcon aria-hidden="true" className="size-4" />
        {what} 신고
      </button>
    );
  }
  return (
    <form action={action} className="grid w-full gap-3 rounded-xl border p-4">
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="targetId" value={targetId} />
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-medium">{what}을(를) 신고하는 까닭</legend>
        {REPORT_REASONS.map((r) => (
          <label key={r.value} className="flex min-h-11 items-center gap-3">
            <input type="radio" name="reason" value={r.value} className="size-5 accent-primary" required />
            {r.label}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-2">
        <label htmlFor={`${id}-detail`} className="text-sm font-medium">
          덧붙일 말 (선택)
        </label>
        <textarea
          id={`${id}-detail`}
          name="detail"
          rows={2}
          maxLength={DETAIL_MAX}
          className="w-full rounded-lg border border-input bg-background p-3 text-base"
        />
      </div>
      {state.message && <Notice tone="error">{state.message}</Notice>}
      <p className="text-sm text-muted-foreground">신고한 사람은 글쓴이에게 알려지지 않아요.</p>
      <div className="flex gap-2">
        <SubmitButton pending={pending} pendingLabel="보내는 중…">
          신고하기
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
