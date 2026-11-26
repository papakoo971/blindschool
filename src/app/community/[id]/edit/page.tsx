import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/db";
import { requireVerifiedTeacher } from "@/lib/access";
import { getPost } from "@/lib/community";
import { updatePostAction } from "../../actions";
import { PostForm } from "../../post-form";

export const metadata: Metadata = { title: "글 고치기" };

export default function EditPostPage({ params }: PageProps<"/community/[id]/edit">) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <div className="max-w-[44rem]">
        <h1 className="text-[30px] font-bold leading-tight md:text-[36px]">글 고치기</h1>
        <div className="mt-6">
          <Suspense fallback={<p className="text-muted-foreground">불러오는 중이에요…</p>}>
            <EditPost params={params} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

async function EditPost({ params }: { params: PageProps<"/community/[id]/edit">["params"] }) {
  const { id } = await params;
  const viewer = await requireVerifiedTeacher(`/community/${id}/edit`);
  const post = /^\d{1,9}$/.test(id) ? await getPost(db, Number(id)) : null;
  // 남의 글이나 없는 글은 같은 404로 응답한다.
  if (!post || post.authorId !== viewer.id) notFound();
  return (
    <>
      <PostForm
        action={updatePostAction}
        initial={post}
        hidden={{ postId: String(post.id) }}
        submitLabel="고친 내용 저장"
      />
      <Link href={`/community/${post.id}`} className="mt-4 inline-flex min-h-11 items-center text-sm underline underline-offset-4">
        고치지 않고 돌아가기
      </Link>
    </>
  );
}
