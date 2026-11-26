"use client";
import { BadgeCheckIcon } from "lucide-react";
import { useActionState, useState } from "react";
import { Notice, SubmitButton } from "@/components/form-parts";
import { COMMENT_MAX } from "@/lib/community-rules";
import {
  createCommentAction,
  deleteCommentAction,
  updateCommentAction,
  type CommentFormState,
} from "../actions";
import { ReportButton } from "@/components/report-button";
import { ConfirmButton } from "./confirm-button";

/** 글쓴이 표시: 별칭과 '인증 교원'만. 직위·소속은 보이지 않는다(PRD F-25). */
export function AuthorBadge({ alias }: { alias: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="font-medium text-foreground">{alias}</span>
      <BadgeCheckIcon aria-hidden="true" className="size-4 text-primary" />
      <span className="text-sm text-muted-foreground">인증 교원</span>
    </span>
  );
}

const textareaClass =
  "w-full rounded-lg border border-input bg-background p-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40";

export function CommentForm({ postId, clientToken }: { postId: number; clientToken: string }) {
  const [state, action, pending] = useActionState<CommentFormState, FormData>(createCommentAction, {});
  return (
    // 등록에 성공하면(nonce가 바뀌면) 폼을 새로 그려 입력을 비운다. 새 clientToken은 페이지가 다시 준다.
    <form key={state.nonce ?? 0} action={action} className="mt-6 grid gap-3">
      <label htmlFor="comment-body" className="text-sm font-medium">
        댓글 쓰기
      </label>
      {state.message && <Notice tone="error">{state.message}</Notice>}
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="clientToken" value={clientToken} />
      <textarea id="comment-body" name="body" rows={4} maxLength={COMMENT_MAX} className={textareaClass} required />
      <SubmitButton pending={pending} pendingLabel="올리는 중…" className="w-fit">
        댓글 올리기
      </SubmitButton>
    </form>
  );
}

export function CommentItem({
  comment,
  mine,
}: {
  comment: { id: number; body: string; authorAlias: string; createdAt: string };
  mine: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<CommentFormState, FormData>(async (prev, fd) => {
    const r = await updateCommentAction(prev, fd);
    if (r.ok) setEditing(false);
    return r;
  }, {});

  return (
    <li className="grid gap-2 px-2 py-4">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <AuthorBadge alias={comment.authorAlias} />
        <span>{comment.createdAt}</span>
      </p>
      {editing ? (
        <form action={action} className="grid gap-2">
          {state.message && <Notice tone="error">{state.message}</Notice>}
          <input type="hidden" name="commentId" value={comment.id} />
          <label htmlFor={`comment-edit-${comment.id}`} className="sr-only">
            댓글 고치기
          </label>
          <textarea
            id={`comment-edit-${comment.id}`}
            name="body"
            rows={3}
            maxLength={COMMENT_MAX}
            defaultValue={comment.body}
            className={textareaClass}
          />
          <div className="flex gap-2">
            <SubmitButton pending={pending} pendingLabel="저장하는 중…">
              저장
            </SubmitButton>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex h-11 items-center rounded-lg border border-input px-4 font-medium hover:bg-accent"
            >
              그만두기
            </button>
          </div>
        </form>
      ) : (
        <p className="whitespace-pre-wrap break-words leading-relaxed">{comment.body}</p>
      )}
      {!mine && <ReportButton targetType="comment" targetId={comment.id} />}
      {mine && !editing && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-11 items-center rounded-md px-2 text-sm underline underline-offset-4"
          >
            고치기
          </button>
          <ConfirmButton
            action={deleteCommentAction}
            fields={{ commentId: String(comment.id) }}
            label="지우기"
            confirmText="이 댓글을 지울까요?"
            small
          />
        </div>
      )}
    </li>
  );
}
