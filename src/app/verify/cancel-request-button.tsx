"use client";
import { useState, useTransition } from "react";
import { cancelVerificationRequest } from "./actions";

export function CancelRequestButton() {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState("");

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex h-11 w-fit items-center rounded-lg border border-input px-4 font-medium hover:bg-accent"
      >
        신청 취소하기
      </button>
    );
  }
  return (
    <div className="grid gap-3 rounded-xl border p-4" role="group" aria-label="신청 취소 확인">
      <p>신청을 취소하면 제출한 파일을 바로 지워요. 취소할까요?</p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await cancelVerificationRequest();
              if (!r.ok) setMessage(r.message ?? "취소하지 못했어요.");
            })
          }
          className="inline-flex h-11 items-center rounded-lg bg-destructive px-4 font-medium text-white disabled:opacity-60"
        >
          {pending ? "취소하는 중…" : "네, 취소할게요"}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="inline-flex h-11 items-center rounded-lg border border-input px-4 font-medium hover:bg-accent"
        >
          아니요
        </button>
      </div>
      {message && <p className="text-sm text-destructive">{message}</p>}
    </div>
  );
}
