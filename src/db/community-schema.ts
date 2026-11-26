// 지역 게시판(P1-B). docs/PRD.md 6.3절 F-20~F-25.
// - 게시 대상(지역·직위·학교급)은 '전체(all)'를 명시적으로 저장한다. 필터는 '그 값 또는 전체'를 찾는다.
// - 게시 대상은 작성자의 소속을 뜻하지 않는다. 작성자 소속·인증 정보·진입한 학교는 저장하지 않는다.
// - 글쓴이 표시는 별칭과 '인증 교원'뿐이다(직위를 드러내지 않음).
import { sql } from "drizzle-orm";
import { index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export const postTypeEnum = pgEnum("post_type", ["question", "info", "story"]);

export const regionTargetEnum = pgEnum("region_target", ["all", "gumi", "gimcheon", "gyeongsan", "chilgok"]);
export const positionTargetEnum = pgEnum("position_target", [
  "all",
  "teacher",
  "senior_teacher",
  "administrator",
  "supervisor",
]);
export const levelTargetEnum = pgEnum("level_target", ["all", "elementary", "middle", "high", "special", "other"]);

// published: 보임 / hidden: 운영자가 숨김(P1-C) / deleted: 작성자가 지움
export const contentStatusEnum = pgEnum("content_status", ["published", "hidden", "deleted"]);

export const posts = pgTable(
  "posts",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    // 탈퇴 처리(D9)가 정해지기 전까지 회원을 지우면 글은 남고 작성자는 비운다.
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    type: postTypeEnum("type").notNull(),
    targetRegion: regionTargetEnum("target_region").notNull(),
    targetPosition: positionTargetEnum("target_position").notNull(),
    targetLevel: levelTargetEnum("target_level").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: contentStatusEnum("status").notNull().default("published"),
    // 같은 글쓰기 요청이 두 번 와도 한 번만 등록한다(폼마다 새 값).
    clientToken: text("client_token").notNull(),
    commentCount: integer("comment_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("posts_list_idx").on(t.status, t.createdAt),
    index("posts_targets_idx").on(t.targetRegion, t.targetPosition, t.targetLevel),
    uniqueIndex("posts_client_token_uq").on(t.authorId, t.clientToken),
  ],
);

export const comments = pgTable(
  "comments",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    status: contentStatusEnum("status").notNull().default("published"),
    clientToken: text("client_token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("comments_post_idx").on(t.postId, t.createdAt),
    uniqueIndex("comments_client_token_uq").on(t.authorId, t.clientToken),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    recipientId: text("recipient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    commentId: integer("comment_id")
      .notNull()
      .references(() => comments.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("notifications_comment_recipient_uq").on(t.commentId, t.recipientId),
    index("notifications_unread_idx").on(t.recipientId, t.createdAt).where(sql`${t.readAt} is null`),
  ],
);

export type Post = typeof posts.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type PostType = (typeof postTypeEnum.enumValues)[number];
export type RegionTarget = (typeof regionTargetEnum.enumValues)[number];
export type PositionTarget = (typeof positionTargetEnum.enumValues)[number];
export type LevelTarget = (typeof levelTargetEnum.enumValues)[number];
