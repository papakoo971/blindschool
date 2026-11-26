"use client";
import { useActionState, useId } from "react";
import { Notice, SubmitButton } from "@/components/form-parts";
import { NOTE_MAX } from "@/lib/moderation-rules";
import {
  closeSchoolErrorAction,
  moderateAction,
  suspendAction,
  type AdminActionState,
} from "./actions";

function NoteField({ id, label = "조치 사유" }: { id: string; label?: string }) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        기록에 남아요. 신고자·작성자의 실명은 쓰지 마세요.
      </p>
      <input
        id={id}
        name="note"
        maxLength={NOTE_MAX}
        aria-describedby={`${id}-hint`}
        className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base"
        required
      />
    </div>
  );
}

function Result({ state }: { state: AdminActionState }) {
  if (state.message) return <Notice tone="error">{state.message}</Notice>;
  if (state.done) return <Notice tone="success">{state.done}</Notice>;
  return null;
}

/** 신고 대상 조치: 숨김 / 기각 / (숨긴 것) 되살리기 */
export function ModerateForm({
  targetType,
  targetId,
  status,
}: {
  targetType: "post" | "comment";
  targetId: number;
  status: "published" | "hidden" | "deleted";
}) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(moderateAction, {});
  const id = useId();
  return (
    <form action={action} className="grid gap-4 rounded-xl border p-4" aria-label="신고 조치">
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="targetId" value={targetId} />
      <Result state={state} />
      <NoteField id={`${id}-note`} />
      <div className="flex flex-wrap gap-2">
        {status === "published" && (
          <>
            <SubmitButton name="action" value="hide" pending={pending} className="bg-destructive hover:bg-destructive/90">
              숨기고 신고 닫기
            </SubmitButton>
            <SubmitButton
              name="action"
              value="dismiss"
              pending={pending}
              className="border border-input bg-background text-foreground hover:bg-accent"
            >
              문제없음(신고 기각)
            </SubmitButton>
          </>
        )}
        {status === "hidden" && (
          <SubmitButton name="action" value="restore" pending={pending}>
            다시 보이게 하기
          </SubmitButton>
        )}
        {status === "deleted" && (
          <SubmitButton
            name="action"
            value="dismiss"
            pending={pending}
            className="border border-input bg-background text-foreground hover:bg-accent"
          >
            작성자가 지운 글 — 신고 닫기
          </SubmitButton>
        )}
      </div>
    </form>
  );
}

export function SuspendForm({ userId, suspended }: { userId: string; suspended: boolean }) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(suspendAction, {});
  const id = useId();
  return (
    <form action={action} className="grid gap-4 rounded-xl border p-4" aria-label={suspended ? "이용 제한 풀기" : "이용 제한"}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="suspended" value={suspended ? "false" : "true"} />
      <Result state={state} />
      <NoteField id={`${id}-note`} />
      <SubmitButton pending={pending} className={suspended ? undefined : "bg-destructive hover:bg-destructive/90"}>
        {suspended ? "이용 제한 풀기" : "이 회원 이용 제한"}
      </SubmitButton>
    </form>
  );
}

export function SchoolErrorCloseForm({ id }: { id: number }) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(closeSchoolErrorAction, {});
  const uid = useId();
  if (state.done) return <Notice tone="success">{state.done}</Notice>;
  return (
    <form action={action} className="grid gap-3" aria-label={`제보 ${id} 처리`}>
      <input type="hidden" name="id" value={id} />
      <Result state={state} />
      <NoteField id={`${uid}-note`} label="처리 내용" />
      <div className="flex flex-wrap gap-2">
        <SubmitButton name="status" value="resolved" pending={pending}>
          반영함
        </SubmitButton>
        <SubmitButton
          name="status"
          value="dismissed"
          pending={pending}
          className="border border-input bg-background text-foreground hover:bg-accent"
        >
          반영 안 함
        </SubmitButton>
      </div>
    </form>
  );
}
