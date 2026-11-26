"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { cn } from "@/lib/utils";

function DangerSubmit({ children }: { children: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-11 items-center rounded-lg bg-destructive px-4 font-medium text-white disabled:opacity-60"
    >
      {pending ? "처리하는 중…" : children}
    </button>
  );
}

/** 지우기처럼 되돌리기 어려운 동작은 한 번 더 확인한다(브라우저 confirm 창은 쓰지 않는다). */
export function ConfirmButton({
  action,
  fields,
  label,
  confirmText,
  small,
}: {
  action: (fd: FormData) => Promise<void>;
  fields: Record<string, string>;
  label: string;
  confirmText: string;
  small?: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          small
            ? "inline-flex min-h-11 items-center rounded-md px-2 text-sm text-destructive underline underline-offset-4"
            : "inline-flex h-11 items-center rounded-lg border border-input px-4 font-medium text-destructive hover:bg-destructive-bg",
        )}
      >
        {label}
      </button>
    );
  }
  return (
    <form action={action} role="group" aria-label={`${label} 확인`} className="grid w-full gap-2 rounded-xl border p-3">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <p>{confirmText}</p>
      <div className="flex gap-2">
        <DangerSubmit>{`네, ${label.replace("글 ", "")}`}</DangerSubmit>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="inline-flex h-11 items-center rounded-lg border border-input px-4 font-medium hover:bg-accent"
        >
          아니요
        </button>
      </div>
    </form>
  );
}
