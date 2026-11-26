// 게시판 글·댓글·알림. DB 연결을 인자로 받아 테스트에서도 쓴다.
// 권한(인증 교원인지)은 호출하는 쪽(서버 액션·페이지)이 requireVerifiedTeacher로 먼저 확인한다.
// 여기서는 '작성자 본인인지'와 '보이는 글인지'를 확인한다.
import { and, count, desc, eq, gte, inArray, isNull, sql, type SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "@/db/tables";
import { comments, notifications, posts, user } from "@/db/tables";
import { POSTS_PAGE_SIZE, type PostFilters, type PostInput } from "@/lib/community-rules";

export type Db = NodePgDatabase<typeof schema>;

export const DELETED_AUTHOR = "탈퇴한 회원";

// 짧은 시간에 너무 많이 쓰지 못하게 한다(P1-A의 요청 제한과 별개로 글·댓글 수 기준).
export const POST_LIMIT = { windowMinutes: 10, max: 5 };
export const COMMENT_LIMIT = { windowMinutes: 10, max: 20 };

export class CommunityError extends Error {
  constructor(
    message: string,
    readonly code: "NOT_FOUND" | "FORBIDDEN" | "RATE_LIMITED" | "INVALID",
  ) {
    super(message);
  }
}

// ---------- 글 ----------

/** 필터: 고른 값이거나 '전체'를 대상으로 한 글. '전체'를 고르면 조건 없음. */
function targetConditions(f: PostFilters): SQL[] {
  const c: SQL[] = [eq(posts.status, "published")];
  if (f.region !== "all") c.push(inArray(posts.targetRegion, [f.region, "all"]));
  if (f.position !== "all") c.push(inArray(posts.targetPosition, [f.position, "all"]));
  if (f.level !== "all") c.push(inArray(posts.targetLevel, [f.level, "all"]));
  if (f.type) c.push(eq(posts.type, f.type));
  return c;
}

export async function listPosts(db: Db, f: PostFilters) {
  const where = and(...targetConditions(f));
  const [{ total }] = await db.select({ total: count() }).from(posts).where(where);
  const pageCount = Math.max(1, Math.ceil(total / POSTS_PAGE_SIZE));
  const page = Math.min(f.page, pageCount);
  const items = await db
    .select({
      id: posts.id,
      type: posts.type,
      title: posts.title,
      targetRegion: posts.targetRegion,
      targetPosition: posts.targetPosition,
      targetLevel: posts.targetLevel,
      commentCount: posts.commentCount,
      createdAt: posts.createdAt,
      authorAlias: user.name,
    })
    .from(posts)
    .leftJoin(user, eq(user.id, posts.authorId))
    .where(where)
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(POSTS_PAGE_SIZE)
    .offset((page - 1) * POSTS_PAGE_SIZE);
  return {
    items: items.map((i) => ({ ...i, authorAlias: i.authorAlias ?? DELETED_AUTHOR })),
    total,
    page,
    pageCount,
  };
}

/** 보이는 글만 돌려준다. 숨김·삭제·없는 글은 모두 null(본문을 드러내지 않는다). */
export async function getPost(db: Db, postId: number) {
  if (!Number.isSafeInteger(postId) || postId < 1 || postId > 2_147_483_647) return null;
  const [row] = await db
    .select({
      id: posts.id,
      authorId: posts.authorId,
      type: posts.type,
      title: posts.title,
      body: posts.body,
      targetRegion: posts.targetRegion,
      targetPosition: posts.targetPosition,
      targetLevel: posts.targetLevel,
      createdAt: posts.createdAt,
      updatedAt: posts.updatedAt,
      authorAlias: user.name,
    })
    .from(posts)
    .leftJoin(user, eq(user.id, posts.authorId))
    .where(and(eq(posts.id, postId), eq(posts.status, "published")))
    .limit(1);
  return row ? { ...row, authorAlias: row.authorAlias ?? DELETED_AUTHOR } : null;
}

async function recentCount(db: Db, table: typeof posts | typeof comments, authorId: string, minutes: number) {
  const since = new Date(Date.now() - minutes * 60_000);
  const [{ n }] = await db
    .select({ n: count() })
    .from(table)
    .where(and(eq(table.authorId, authorId), gte(table.createdAt, since)));
  return n;
}

/** 같은 clientToken으로 다시 오면 처음 만든 글 번호를 돌려준다(중복 등록 방지). */
export async function createPost(
  db: Db,
  input: { authorId: string; clientToken: string; post: PostInput },
): Promise<{ postId: number }> {
  const [existing] = await db
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.authorId, input.authorId), eq(posts.clientToken, input.clientToken)))
    .limit(1);
  if (existing) return { postId: existing.id };
  if ((await recentCount(db, posts, input.authorId, POST_LIMIT.windowMinutes)) >= POST_LIMIT.max) {
    throw new CommunityError("짧은 시간에 글을 너무 많이 썼어요. 잠시 후 다시 써 주세요.", "RATE_LIMITED");
  }
  const [row] = await db
    .insert(posts)
    .values({ authorId: input.authorId, clientToken: input.clientToken, ...input.post })
    .onConflictDoNothing()
    .returning({ id: posts.id });
  if (row) return { postId: row.id };
  // 동시에 같은 요청이 들어와 다른 쪽이 먼저 넣었다.
  const [again] = await db
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.authorId, input.authorId), eq(posts.clientToken, input.clientToken)))
    .limit(1);
  return { postId: again.id };
}

async function ownPublishedPost(db: Db, postId: number, authorId: string) {
  const [row] = await db
    .select({ authorId: posts.authorId })
    .from(posts)
    .where(and(eq(posts.id, postId), eq(posts.status, "published")))
    .limit(1);
  if (!row) throw new CommunityError("글을 찾을 수 없어요.", "NOT_FOUND");
  if (row.authorId !== authorId) throw new CommunityError("내가 쓴 글만 고칠 수 있어요.", "FORBIDDEN");
}

export async function updatePost(db: Db, input: { postId: number; authorId: string; post: PostInput }) {
  await ownPublishedPost(db, input.postId, input.authorId);
  await db
    .update(posts)
    .set({ ...input.post, updatedAt: new Date() })
    .where(and(eq(posts.id, input.postId), eq(posts.authorId, input.authorId)));
}

export async function deletePost(db: Db, input: { postId: number; authorId: string }) {
  await ownPublishedPost(db, input.postId, input.authorId);
  await db
    .update(posts)
    .set({ status: "deleted", updatedAt: new Date() })
    .where(and(eq(posts.id, input.postId), eq(posts.authorId, input.authorId)));
}

// ---------- 댓글 ----------

export async function listComments(db: Db, postId: number) {
  const rows = await db
    .select({
      id: comments.id,
      authorId: comments.authorId,
      body: comments.body,
      createdAt: comments.createdAt,
      updatedAt: comments.updatedAt,
      authorAlias: user.name,
    })
    .from(comments)
    .leftJoin(user, eq(user.id, comments.authorId))
    .where(and(eq(comments.postId, postId), eq(comments.status, "published")))
    .orderBy(comments.createdAt, comments.id);
  return rows.map((r) => ({ ...r, authorAlias: r.authorAlias ?? DELETED_AUTHOR }));
}

/**
 * 댓글을 달고, 글쓴이에게 알림을 만든다(한 트랜잭션).
 * - 자기 글에 단 댓글은 알림을 만들지 않는다.
 * - 같은 clientToken으로 다시 오면 아무것도 더 만들지 않는다.
 */
export async function createComment(
  db: Db,
  input: { postId: number; authorId: string; clientToken: string; body: string },
): Promise<{ commentId: number }> {
  if ((await recentCount(db, comments, input.authorId, COMMENT_LIMIT.windowMinutes)) >= COMMENT_LIMIT.max) {
    throw new CommunityError("짧은 시간에 댓글을 너무 많이 썼어요. 잠시 후 다시 써 주세요.", "RATE_LIMITED");
  }
  return db.transaction(async (tx) => {
    const locked = await tx.execute<{ author_id: string | null }>(
      sql`select author_id from posts where id = ${input.postId} and status = 'published' for update`,
    );
    const post = locked.rows[0];
    if (!post) throw new CommunityError("글을 찾을 수 없어요.", "NOT_FOUND");

    const [row] = await tx
      .insert(comments)
      .values({ postId: input.postId, authorId: input.authorId, clientToken: input.clientToken, body: input.body })
      .onConflictDoNothing()
      .returning({ id: comments.id });
    if (!row) {
      const [existing] = await tx
        .select({ id: comments.id })
        .from(comments)
        .where(and(eq(comments.authorId, input.authorId), eq(comments.clientToken, input.clientToken)))
        .limit(1);
      return { commentId: existing.id };
    }
    await tx
      .update(posts)
      .set({ commentCount: sql`${posts.commentCount} + 1` })
      .where(eq(posts.id, input.postId));
    if (post.author_id && post.author_id !== input.authorId) {
      await tx
        .insert(notifications)
        .values({ recipientId: post.author_id, postId: input.postId, commentId: row.id })
        .onConflictDoNothing();
    }
    return { commentId: row.id };
  });
}

async function ownComment(db: Db, commentId: number, authorId: string) {
  const [row] = await db
    .select({ authorId: comments.authorId, postId: comments.postId })
    .from(comments)
    .where(and(eq(comments.id, commentId), eq(comments.status, "published")))
    .limit(1);
  if (!row) throw new CommunityError("댓글을 찾을 수 없어요.", "NOT_FOUND");
  if (row.authorId !== authorId) throw new CommunityError("내가 쓴 댓글만 고칠 수 있어요.", "FORBIDDEN");
  return row;
}

export async function updateComment(db: Db, input: { commentId: number; authorId: string; body: string }) {
  await ownComment(db, input.commentId, input.authorId);
  await db
    .update(comments)
    .set({ body: input.body, updatedAt: new Date() })
    .where(eq(comments.id, input.commentId));
}

export async function deleteComment(db: Db, input: { commentId: number; authorId: string }) {
  const { postId } = await ownComment(db, input.commentId, input.authorId);
  await db.transaction(async (tx) => {
    await tx
      .update(comments)
      .set({ status: "deleted", updatedAt: new Date() })
      .where(eq(comments.id, input.commentId));
    await tx
      .update(posts)
      .set({ commentCount: sql`greatest(${posts.commentCount} - 1, 0)` })
      .where(eq(posts.id, postId));
  });
  return { postId };
}

// ---------- 알림 ----------

/**
 * 내 알림. 글이나 댓글이 숨김·삭제되었으면 제목·본문을 내보내지 않는다.
 */
export async function listNotifications(db: Db, recipientId: string, limit = 50) {
  const rows = await db
    .select({
      id: notifications.id,
      postId: notifications.postId,
      createdAt: notifications.createdAt,
      readAt: notifications.readAt,
      postStatus: posts.status,
      postTitle: posts.title,
      commentStatus: comments.status,
      commenterAlias: user.name,
    })
    .from(notifications)
    .innerJoin(posts, eq(posts.id, notifications.postId))
    .innerJoin(comments, eq(comments.id, notifications.commentId))
    .leftJoin(user, eq(user.id, comments.authorId))
    .where(eq(notifications.recipientId, recipientId))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit);
  return rows.map((r) => {
    const visible = r.postStatus === "published" && r.commentStatus === "published";
    return {
      id: r.id,
      postId: r.postId,
      createdAt: r.createdAt,
      readAt: r.readAt,
      visible,
      postTitle: visible ? r.postTitle : null,
      commenterAlias: visible ? (r.commenterAlias ?? DELETED_AUTHOR) : null,
    };
  });
}

export async function countUnread(db: Db, recipientId: string): Promise<number> {
  const [{ n }] = await db
    .select({ n: count() })
    .from(notifications)
    .innerJoin(posts, eq(posts.id, notifications.postId))
    .where(and(eq(notifications.recipientId, recipientId), isNull(notifications.readAt), eq(posts.status, "published")));
  return n;
}

/** 알림을 읽음으로. 남의 알림은 건드리지 않는다. postId를 주면 그 글의 알림만. */
export async function markRead(db: Db, recipientId: string, postId?: number) {
  const conditions = [eq(notifications.recipientId, recipientId), isNull(notifications.readAt)];
  if (postId) conditions.push(eq(notifications.postId, postId));
  await db.update(notifications).set({ readAt: new Date() }).where(and(...conditions));
}
