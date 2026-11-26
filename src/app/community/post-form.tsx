"use client";
import { useActionState } from "react";
import { Notice, SelectField, SubmitButton, TextField } from "@/components/form-parts";
import {
  BODY_MAX,
  LEVEL_TARGETS,
  POSITION_TARGETS,
  POST_TYPES,
  REGION_TARGETS,
  TITLE_MAX,
} from "@/lib/community-rules";
import type { PostFormState } from "./actions";

type Values = Partial<Record<"type" | "targetRegion" | "targetPosition" | "targetLevel" | "title" | "body", string>>;

export function PostForm({
  action,
  initial,
  hidden,
  submitLabel,
}: {
  action: (prev: PostFormState, fd: FormData) => Promise<PostFormState>;
  initial: Values;
  hidden: Record<string, string>;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState<PostFormState, FormData>(action, {});
  const v = { ...initial, ...state.values };
  const e = state.errors ?? {};
  return (
    <form action={formAction} className="grid gap-5" noValidate>
      {state.message && <Notice tone="error">{state.message}</Notice>}
      {Object.entries(hidden).map(([k, val]) => (
        <input key={k} type="hidden" name={k} value={val} />
      ))}
      <SelectField id="post-type" name="type" label="글 종류" defaultValue={v.type ?? "question"} error={e.type}>
        {POST_TYPES.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectField>
      <fieldset className="grid gap-3 rounded-xl border p-4">
        <legend className="px-1 text-sm font-medium">누구에게 묻나요?</legend>
        <p className="text-sm text-muted-foreground">
          게시 대상이에요. 내 소속을 뜻하지 않고, 글에 저장되지도 않아요.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField id="post-region" name="targetRegion" label="지역" defaultValue={v.targetRegion ?? "all"} error={e.targetRegion}>
            {REGION_TARGETS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="post-position"
            name="targetPosition"
            label="직위"
            defaultValue={v.targetPosition ?? "all"}
            error={e.targetPosition}
          >
            {POSITION_TARGETS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectField>
          <SelectField id="post-level" name="targetLevel" label="학교급" defaultValue={v.targetLevel ?? "all"} error={e.targetLevel}>
            {LEVEL_TARGETS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectField>
        </div>
      </fieldset>
      <TextField
        id="post-title"
        name="title"
        label="제목"
        maxLength={TITLE_MAX}
        defaultValue={v.title ?? ""}
        error={e.title}
        required
      />
      <div className="grid gap-2">
        <label htmlFor="post-body" className="text-sm font-medium">
          본문
        </label>
        <p id="post-body-hint" className="text-sm text-muted-foreground">
          학생·학부모·동료의 이름이나 알아볼 수 있는 정보는 쓰지 마세요.
        </p>
        <textarea
          id="post-body"
          name="body"
          rows={10}
          maxLength={BODY_MAX}
          defaultValue={v.body ?? ""}
          aria-invalid={e.body ? true : undefined}
          aria-describedby={["post-body-hint", e.body ? "post-body-error" : null].filter(Boolean).join(" ")}
          className="w-full rounded-lg border border-input bg-background p-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive"
        />
        {e.body && (
          <p id="post-body-error" className="text-sm text-destructive">
            {e.body}
          </p>
        )}
      </div>
      <SubmitButton pending={pending} pendingLabel="올리는 중…" className="w-full sm:w-auto sm:justify-self-start">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
