import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { db } from "@/db";
import { requireVerifiedTeacher } from "@/lib/access";
import { getPost, listComments, markRead } from "@/lib/community";
import { LEVEL_TARGETS, POSITION_TARGETS, POST_TYPES, REGION_TARGETS, labelOf } from "@/lib/community-rules";
import { ReportButton } from "@/components/report-button";
import { deletePostAction } from "../actions";
import { AuthorBadge, CommentForm, CommentItem } from "./comments";
import { ConfirmButton } from "./confirm-button";

export const metadata: Metadata = { title: "글" };

export default function PostPage({ params }: PageProps<"/community/[id]">) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <div className="max-w-[48rem]">
        <Link href="/community" className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground">
          ← 지역 게시판
        </Link>
        <Suspense fallback={<p className="mt-4 text-muted-foreground">글을 불러오는 중이에요…</p>}>
          <PostBody params={params} />
        </Suspense>
      </div>
    </div>
  );
}

function formatDateTime(d: Date) {
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }).format(d);
}

async function PostBody({ params }: { params: PageProps<"/community/[id]">["params"] }) {
  const { id } = await params;
  const viewer = await requireVerifiedTeacher(`/community/${id}`);
  const post = /^\d{1,9}$/.test(id) ? await getPost(db, Number(id)) : null;
  if (!post) notFound();
  const comments = await listComments(db, post.id);
  // 이 글을 열면 이 글의 댓글 알림은 읽은 것으로 본다.
  await markRead(db, viewer.id, post.id);
  await connection();
  const mine = post.authorId === viewer.id;

  return (
    <article aria-labelledby="post-title" className="mt-4">
      <p className="flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-muted px-2 py-0.5">{labelOf(POST_TYPES, post.type)}</span>
        <span className="text-muted-foreground">
          대상: {labelOf(REGION_TARGETS, post.targetRegion)} · {labelOf(POSITION_TARGETS, post.targetPosition)} ·{" "}
          {labelOf(LEVEL_TARGETS, post.targetLevel)}
        </span>
      </p>
      <h1 id="post-title" className="mt-3 text-[26px] font-bold leading-snug md:text-[32px]">
        {post.title}
      </h1>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <AuthorBadge alias={post.authorAlias} />
        <span>
          {formatDateTime(post.createdAt)}
          {post.updatedAt.getTime() - post.createdAt.getTime() > 60_000 && " · 고쳐짐"}
        </span>
      </p>
      <div className="mt-6 whitespace-pre-wrap break-words border-y py-6 leading-relaxed">{post.body}</div>

      {!mine && (
        <div className="mt-2">
          <ReportButton targetType="post" targetId={post.id} />
        </div>
      )}
      {mine && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href={`/community/${post.id}/edit`}
            className="inline-flex h-11 items-center rounded-lg border border-input px-4 font-medium hover:bg-accent"
          >
            글 고치기
          </Link>
          <ConfirmButton
            action={deletePostAction}
            fields={{ postId: String(post.id) }}
            label="글 지우기"
            confirmText="이 글을 지울까요? 댓글도 함께 보이지 않게 돼요."
          />
        </div>
      )}

      <section aria-labelledby="comments-heading" className="mt-10">
        <h2 id="comments-heading" className="text-lg font-semibold">
          댓글 <span className="text-muted-foreground">{comments.length}</span>
        </h2>
        {comments.length === 0 ? (
          <p className="mt-3 text-muted-foreground">아직 댓글이 없어요. 경험을 나눠 주세요.</p>
        ) : (
          <ul aria-label="댓글 목록" className="mt-3 divide-y border-y">
            {comments.map((c) => (
              <CommentItem
                key={c.id}
                comment={{ ...c, createdAt: formatDateTime(c.createdAt) }}
                mine={c.authorId === viewer.id}
              />
            ))}
          </ul>
        )}
        <CommentForm postId={post.id} clientToken={randomUUID()} />
      </section>
    </article>
  );
}
