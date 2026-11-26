import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/tables";
import { notifications, posts, user } from "@/db/tables";
import {
  COMMENT_LIMIT,
  CommunityError,
  POST_LIMIT,
  countUnread,
  createComment,
  createPost,
  deleteComment,
  deletePost,
  getPost,
  listComments,
  listNotifications,
  listPosts,
  markRead,
  updatePost,
} from "./community";
import { parsePostFilters, postFiltersHref, validateComment, validatePost, type PostInput } from "./community-rules";

describe("입력 규칙", () => {
  const ok = { type: "question", targetRegion: "gumi", targetPosition: "all", targetLevel: "middle", title: " 전입생 준비 ", body: "무엇부터 하나요?" };
  it("올바른 글은 다듬어 통과", () => {
    expect(validatePost(ok)).toEqual({ ok: true, value: { ...ok, title: "전입생 준비" } });
  });
  it("빈 제목, 짧은 본문, 잘못된 대상은 항목별 오류", () => {
    const r = validatePost({ ...ok, title: " ", body: "짧", targetRegion: "seoul" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["body", "targetRegion", "title"]);
  });
  it("댓글 길이", () => {
    expect(validateComment("  ")).toMatchObject({ ok: false });
    expect(validateComment("가".repeat(2001))).toMatchObject({ ok: false });
    expect(validateComment(" 감사합니다 ")).toEqual({ ok: true, value: "감사합니다" });
  });
  it("필터는 잘못된 값을 전체로", () => {
    expect(parsePostFilters({ region: "seoul", position: "teacher", page: "0" })).toEqual({
      region: "all",
      position: "teacher",
      level: "all",
      type: null,
      page: 1,
    });
    expect(postFiltersHref({ region: "gumi", position: "all", level: "all", type: "question", page: 2 })).toBe(
      "/community?region=gumi&type=question&page=2",
    );
  });
});

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("게시판 (테스트 DB)", () => {
  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool, schema });
  const created: string[] = [];
  const tag = randomUUID().slice(0, 8);

  async function makeUser() {
    const id = randomUUID();
    await db.insert(user).values({ id, name: `c${id.slice(0, 8)}`, email: `${id}@community.test`, emailVerified: true });
    created.push(id);
    return id;
  }
  const input = (over: Partial<PostInput> = {}): PostInput => ({
    type: "question",
    targetRegion: "gumi",
    targetPosition: "teacher",
    targetLevel: "middle",
    title: `테스트 ${tag}`,
    body: "본문입니다. 질문이 있어요.",
    ...over,
  });
  const token = () => randomUUID();

  let a: string;
  let b: string;
  beforeAll(async () => {
    a = await makeUser();
    b = await makeUser();
  });
  afterAll(async () => {
    await db.delete(posts).where(inArray(posts.authorId, created));
    await db.delete(user).where(inArray(user.id, created));
    await pool.end();
  });

  const mine = (items: { title: string }[]) => items.filter((i) => i.title.includes(tag));

  it("같은 요청을 두 번 보내도 글은 하나만 생긴다", async () => {
    const t = token();
    const first = await createPost(db, { authorId: a, clientToken: t, post: input() });
    const again = await createPost(db, { authorId: a, clientToken: t, post: input() });
    expect(again.postId).toBe(first.postId);
  });

  it("필터는 고른 값과 '전체' 대상 글을 함께 찾는다", async () => {
    const t2 = `${tag}-f`;
    await createPost(db, { authorId: b, clientToken: token(), post: input({ title: `${t2} 구미 교사`, targetRegion: "gumi" }) });
    await createPost(db, { authorId: b, clientToken: token(), post: input({ title: `${t2} 전체 지역`, targetRegion: "all" }) });
    await createPost(db, {
      authorId: b,
      clientToken: token(),
      post: input({ title: `${t2} 경산`, targetRegion: "gyeongsan", targetPosition: "all" }),
    });
    const gumi = await listPosts(db, { region: "gumi", position: "teacher", level: "all", type: null, page: 1 });
    const titles = gumi.items.map((i) => i.title).filter((t) => t.startsWith(t2));
    expect(titles.sort()).toEqual([`${t2} 구미 교사`, `${t2} 전체 지역`].sort());
    const admins = await listPosts(db, { region: "gyeongsan", position: "administrator", level: "all", type: null, page: 1 });
    expect(admins.items.map((i) => i.title).filter((t) => t.startsWith(t2))).toEqual([`${t2} 경산`]);
  });

  it("작성자만 고치고 지울 수 있고, 지운 글은 목록·상세에서 사라진다", async () => {
    const w = await makeUser();
    const { postId } = await createPost(db, { authorId: w, clientToken: token(), post: input() });
    await expect(updatePost(db, { postId, authorId: b, post: input({ title: "남의 글" }) })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await updatePost(db, { postId, authorId: w, post: input({ title: `고친 제목 ${tag}` }) });
    expect((await getPost(db, postId))?.title).toBe(`고친 제목 ${tag}`);
    await expect(deletePost(db, { postId, authorId: b })).rejects.toBeInstanceOf(CommunityError);
    await deletePost(db, { postId, authorId: w });
    expect(await getPost(db, postId)).toBeNull();
    const list = await listPosts(db, { region: "all", position: "all", level: "all", type: null, page: 1 });
    expect(list.items.some((i) => i.id === postId)).toBe(false);
  });

  it("댓글을 달면 글쓴이에게 알림이 생기고, 자기 댓글에는 생기지 않는다", async () => {
    const w = await makeUser();
    const { postId } = await createPost(db, { authorId: w, clientToken: token(), post: input() });
    const before = await countUnread(db, w);
    await createComment(db, { postId, authorId: w, clientToken: token(), body: "제가 덧붙여요" });
    expect(await countUnread(db, w)).toBe(before);
    const t = token();
    await createComment(db, { postId, authorId: b, clientToken: t, body: "이렇게 하세요" });
    await createComment(db, { postId, authorId: b, clientToken: t, body: "이렇게 하세요" }); // 다시 보냄
    expect(await countUnread(db, w)).toBe(before + 1);
    expect((await listComments(db, postId)).length).toBe(2);
    expect((await getPost(db, postId)) && (await db.select().from(posts).where(eq(posts.id, postId)))[0].commentCount).toBe(2);

    const list = await listNotifications(db, w);
    const n = list.find((x) => x.postId === postId)!;
    expect(n).toMatchObject({ visible: true, postTitle: `테스트 ${tag}` });
    await markRead(db, w, postId);
    expect(await countUnread(db, w)).toBe(before);
  });

  it("글이 지워지면 알림에서 제목과 댓글쓴이를 감춘다", async () => {
    const w = await makeUser();
    const { postId } = await createPost(db, { authorId: w, clientToken: token(), post: input() });
    await createComment(db, { postId, authorId: b, clientToken: token(), body: "답변" });
    await deletePost(db, { postId, authorId: w });
    const n = (await listNotifications(db, w)).find((x) => x.postId === postId)!;
    expect(n).toMatchObject({ visible: false, postTitle: null, commenterAlias: null });
  });

  it("지워진 글에는 댓글을 달 수 없다", async () => {
    const w = await makeUser();
    const { postId } = await createPost(db, { authorId: w, clientToken: token(), post: input() });
    await deletePost(db, { postId, authorId: w });
    await expect(createComment(db, { postId, authorId: b, clientToken: token(), body: "늦은 답" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("댓글은 작성자만 지우고, 지우면 댓글 수가 준다", async () => {
    const w = await makeUser();
    const { postId } = await createPost(db, { authorId: w, clientToken: token(), post: input() });
    const { commentId } = await createComment(db, { postId, authorId: b, clientToken: token(), body: "답" });
    await expect(deleteComment(db, { commentId, authorId: w })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await deleteComment(db, { commentId, authorId: b });
    expect(await listComments(db, postId)).toEqual([]);
    expect((await db.select().from(posts).where(eq(posts.id, postId)))[0].commentCount).toBe(0);
  });

  it("남의 알림은 읽음 처리되지 않는다", async () => {
    const w = await makeUser();
    const { postId } = await createPost(db, { authorId: w, clientToken: token(), post: input() });
    await createComment(db, { postId, authorId: b, clientToken: token(), body: "답" });
    await markRead(db, b, postId);
    const [row] = await db.select().from(notifications).where(eq(notifications.postId, postId));
    expect(row.readAt).toBeNull();
  });

  it("짧은 시간에 글을 너무 많이 쓰면 막힌다", async () => {
    const c = await makeUser();
    for (let i = 0; i < POST_LIMIT.max; i++) {
      await createPost(db, { authorId: c, clientToken: token(), post: input({ title: `연속 ${i} ${tag}` }) });
    }
    await expect(createPost(db, { authorId: c, clientToken: token(), post: input() })).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
    expect(COMMENT_LIMIT.max).toBeGreaterThan(POST_LIMIT.max);
  });

  it("목록에는 별칭만 있고 작성자 정보는 없다", async () => {
    const list = await listPosts(db, { region: "all", position: "all", level: "all", type: null, page: 1 });
    const item = mine(list.items)[0] as Record<string, unknown>;
    expect(Object.keys(item)).not.toContain("authorId");
    expect(Object.keys(item)).not.toContain("email");
  });
});
