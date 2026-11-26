import { MessageSquareIcon, PencilIcon } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { Notice } from "@/components/form-parts";
import { NativeSelect } from "@/components/native-select";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { requireVerifiedTeacher } from "@/lib/access";
import { listPosts } from "@/lib/community";
import {
  LEVEL_TARGETS,
  POSITION_TARGETS,
  POST_TYPES,
  REGION_TARGETS,
  hasPostFilters,
  labelOf,
  parsePostFilters,
  postFiltersHref,
} from "@/lib/community-rules";

export const metadata: Metadata = { title: "지역 게시판" };

export default function CommunityPage({ searchParams }: PageProps<"/community">) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <Suspense fallback={<p className="text-muted-foreground">게시판을 불러오는 중이에요…</p>}>
        <Board searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function formatDate(d: Date) {
  return new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" }).format(d);
}

async function Board({ searchParams }: { searchParams: PageProps<"/community">["searchParams"] }) {
  const params = await searchParams;
  const filters = parsePostFilters(params);
  await requireVerifiedTeacher(postFiltersHref(filters));
  const result = await listPosts(db, filters);
  const newHref = `/community/new?${new URLSearchParams({
    ...(filters.region !== "all" && { region: filters.region }),
    ...(filters.level !== "all" && { level: filters.level }),
  })}`;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold leading-tight md:text-[40px]">지역 게시판</h1>
          <p className="mt-2 text-muted-foreground">구미·김천·경산·칠곡 교원이 별칭으로 묻고 답해요.</p>
        </div>
        <Link
          href={newHref}
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 font-medium text-primary-foreground hover:bg-primary/90"
        >
          <PencilIcon aria-hidden="true" className="size-4" />
          글쓰기
        </Link>
      </div>

      {params.deleted === "1" && (
        <Notice tone="success" className="mt-6">
          글을 지웠어요.
        </Notice>
      )}

      <div className="mt-6 rounded-xl bg-muted p-4">
        <Form action="/community" aria-label="게시판 필터" key={postFiltersHref(filters)}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] lg:items-end">
            {(
              [
                ["region", "지역", REGION_TARGETS, filters.region],
                ["position", "직위", POSITION_TARGETS, filters.position],
                ["level", "학교급", LEVEL_TARGETS, filters.level],
                ["type", "글 종류", [{ value: "", label: "전체 종류" }, ...POST_TYPES], filters.type ?? ""],
              ] as const
            ).map(([name, label, options, value]) => (
              <div key={name} className="grid gap-2">
                <label htmlFor={`filter-${name}`} className="text-sm font-medium">
                  {label}
                </label>
                <NativeSelect id={`filter-${name}`} name={name} defaultValue={value}>
                  {options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            ))}
            <Button type="submit" className="h-11 px-5 text-base">
              보기
            </Button>
          </div>
        </Form>
        <p className="mt-3 text-sm text-muted-foreground">
          지역·직위·학교급을 고르면 그 대상 글과 ‘전체’ 대상 글을 함께 보여줘요.
        </p>
      </div>

      <section aria-labelledby="posts-heading" className="mt-8">
        <h2 id="posts-heading" className="text-lg font-semibold">
          {hasPostFilters(filters) ? "조건에 맞는 글" : "최근 글"}{" "}
          <span className="text-muted-foreground">{result.total.toLocaleString("ko-KR")}개</span>
        </h2>
        {result.total === 0 ? (
          <div className="mt-4 rounded-xl border p-6 text-center">
            <p className="font-semibold">아직 조건에 맞는 글이 없어요</p>
            <p className="mt-1 text-muted-foreground">첫 질문을 남기거나 필터를 바꿔 보세요.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {hasPostFilters(filters) && (
                <Link href="/community" className="inline-flex h-11 items-center rounded-lg border border-input px-4 font-medium hover:bg-accent">
                  필터 초기화
                </Link>
              )}
              <Link href={newHref} className="inline-flex h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground">
                질문하기
              </Link>
            </div>
          </div>
        ) : (
          <ul aria-label="글 목록" className="mt-4 divide-y border-y">
            {result.items.map((p) => (
              <li key={p.id}>
                <Link href={`/community/${p.id}`} className="grid gap-1 px-2 py-3 hover:bg-accent">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{labelOf(POST_TYPES, p.type)}</span>
                    <span className="font-medium">{p.title}</span>
                    {p.commentCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-sm text-primary">
                        <MessageSquareIcon aria-hidden="true" className="size-4" />
                        <span className="sr-only">댓글</span>
                        {p.commentCount}
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {labelOf(REGION_TARGETS, p.targetRegion)} · {labelOf(POSITION_TARGETS, p.targetPosition)} ·{" "}
                    {labelOf(LEVEL_TARGETS, p.targetLevel)} · {p.authorAlias} · {formatDate(p.createdAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pager
          label="게시판 쪽 이동"
          page={result.page}
          pageCount={result.pageCount}
          hrefFor={(page) => postFiltersHref({ ...filters, page })}
        />
      </section>
    </>
  );
}
