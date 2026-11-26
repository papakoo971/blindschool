import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireVerifiedTeacher } from "@/lib/access";
import { asLevelTarget, asPositionTarget, asPostType, asRegionTarget } from "@/lib/community-rules";
import { createPostAction } from "../actions";
import { PostForm } from "../post-form";

export const metadata: Metadata = { title: "글쓰기" };

export default function NewPostPage({ searchParams }: PageProps<"/community/new">) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <div className="max-w-[44rem]">
        <Link href="/community" className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground">
          ← 지역 게시판
        </Link>
        <h1 className="mt-2 text-[30px] font-bold leading-tight md:text-[36px]">글쓰기</h1>
        <div className="mt-6">
          <Suspense fallback={<p className="text-muted-foreground">불러오는 중이에요…</p>}>
            <NewPost searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

async function NewPost({ searchParams }: { searchParams: PageProps<"/community/new">["searchParams"] }) {
  const params = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  // 학교 프로필에서 들어오면 지역·학교급이 채워진다. 로그인·인증을 거쳐도 같은 값으로 돌아온다.
  const initial = {
    type: asPostType(first(params.type)) ?? "question",
    targetRegion: asRegionTarget(first(params.region)) ?? "all",
    targetPosition: asPositionTarget(first(params.position)) ?? "all",
    targetLevel: asLevelTarget(first(params.level)) ?? "all",
  };
  const back = new URLSearchParams();
  if (initial.targetRegion !== "all") back.set("region", initial.targetRegion);
  if (initial.targetLevel !== "all") back.set("level", initial.targetLevel);
  await requireVerifiedTeacher(back.size ? `/community/new?${back}` : "/community/new");
  await connection();
  return (
    <PostForm
      action={createPostAction}
      initial={initial}
      hidden={{ clientToken: randomUUID() }}
      submitLabel="올리기"
    />
  );
}
