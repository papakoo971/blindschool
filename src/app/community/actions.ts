"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { requireVerifiedTeacher } from "@/lib/access";
import {
  CommunityError,
  createComment,
  createPost,
  deleteComment,
  deletePost,
  markRead,
  updateComment,
  updatePost,
} from "@/lib/community";
import { validateComment, validatePost, type FieldErrors } from "@/lib/community-rules";

export type PostFormState = { message?: string; errors?: FieldErrors; values?: Record<string, string> };
export type CommentFormState = { message?: string; ok?: boolean; nonce?: number };

function formValues(fd: FormData) {
  const keys = ["type", "targetRegion", "targetPosition", "targetLevel", "title", "body"] as const;
  return Object.fromEntries(keys.map((k) => [k, String(fd.get(k) ?? "")]));
}

function readId(v: FormDataEntryValue | null): number | null {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function errorMessage(e: unknown): string {
  if (e instanceof CommunityError) return e.message;
  throw e;
}

export async function createPostAction(_prev: PostFormState, fd: FormData): Promise<PostFormState> {
  const viewer = await requireVerifiedTeacher("/community/new");
  const values = formValues(fd);
  const checked = validatePost(values);
  if (!checked.ok) return { errors: checked.errors, values };
  const clientToken = String(fd.get("clientToken") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(clientToken)) return { message: "화면을 새로 고친 뒤 다시 써 주세요.", values };
  let postId: number;
  try {
    ({ postId } = await createPost(db, { authorId: viewer.id, clientToken, post: checked.value }));
  } catch (e) {
    return { message: errorMessage(e), values };
  }
  redirect(`/community/${postId}`);
}

export async function updatePostAction(_prev: PostFormState, fd: FormData): Promise<PostFormState> {
  const postId = readId(fd.get("postId"));
  const viewer = await requireVerifiedTeacher(postId ? `/community/${postId}/edit` : "/community");
  const values = formValues(fd);
  if (!postId) return { message: "잘못된 요청이에요.", values };
  const checked = validatePost(values);
  if (!checked.ok) return { errors: checked.errors, values };
  try {
    await updatePost(db, { postId, authorId: viewer.id, post: checked.value });
  } catch (e) {
    return { message: errorMessage(e), values };
  }
  redirect(`/community/${postId}`);
}

export async function deletePostAction(fd: FormData): Promise<void> {
  const postId = readId(fd.get("postId"));
  const viewer = await requireVerifiedTeacher("/community");
  if (!postId) redirect("/community");
  try {
    await deletePost(db, { postId, authorId: viewer.id });
  } catch (e) {
    if (!(e instanceof CommunityError)) throw e;
  }
  redirect("/community?deleted=1");
}

export async function createCommentAction(_prev: CommentFormState, fd: FormData): Promise<CommentFormState> {
  const postId = readId(fd.get("postId"));
  const viewer = await requireVerifiedTeacher(postId ? `/community/${postId}` : "/community");
  if (!postId) return { message: "잘못된 요청이에요." };
  const checked = validateComment(fd.get("body"));
  if (!checked.ok) return { message: checked.message };
  const clientToken = String(fd.get("clientToken") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(clientToken)) return { message: "화면을 새로 고친 뒤 다시 써 주세요." };
  try {
    await createComment(db, { postId, authorId: viewer.id, clientToken, body: checked.value });
  } catch (e) {
    return { message: errorMessage(e) };
  }
  refresh();
  return { ok: true, nonce: Date.now() };
}

export async function updateCommentAction(_prev: CommentFormState, fd: FormData): Promise<CommentFormState> {
  const commentId = readId(fd.get("commentId"));
  const viewer = await requireVerifiedTeacher("/community");
  if (!commentId) return { message: "잘못된 요청이에요." };
  const checked = validateComment(fd.get("body"));
  if (!checked.ok) return { message: checked.message };
  try {
    await updateComment(db, { commentId, authorId: viewer.id, body: checked.value });
  } catch (e) {
    return { message: errorMessage(e) };
  }
  refresh();
  return { ok: true, nonce: Date.now() };
}

export async function deleteCommentAction(fd: FormData): Promise<void> {
  const commentId = readId(fd.get("commentId"));
  const viewer = await requireVerifiedTeacher("/community");
  if (!commentId) return;
  try {
    await deleteComment(db, { commentId, authorId: viewer.id });
  } catch (e) {
    if (!(e instanceof CommunityError)) throw e;
  }
  refresh();
}

export async function markAllReadAction(): Promise<void> {
  const viewer = await requireVerifiedTeacher("/notifications");
  await markRead(db, viewer.id);
  refresh();
}
