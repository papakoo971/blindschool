import type { Metadata } from "next";
import Form from "next/form";
import { Suspense } from "react";
import { db } from "@/db";
import { requireAdmin } from "@/lib/access";
import { findMemberByEmail } from "@/lib/moderation";
import { regionLabel } from "@/lib/school-codes";
import { SuspendForm } from "../admin-forms";
import { AdminNav } from "../admin-nav";

export const metadata: Metadata = { title: "회원", robots: { index: false } };

export default function MembersPage({ searchParams }: PageProps<"/admin/members">) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <Suspense fallback={<p className="text-muted-foreground">불러오는 중…</p>}>
        <Members searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const CRED = { approved: "인증 완료", revoked: "인증 취소", expired: "인증 만료" } as const;

async function Members({ searchParams }: { searchParams: PageProps<"/admin/members">["searchParams"] }) {
  await requireAdmin();
  const { email } = await searchParams;
  const q = typeof email === "string" ? email.trim() : "";
  const member = q ? await findMemberByEmail(db, q) : null;
  return (
    <>
      <AdminNav current="/admin/members" />
      <h1 className="text-[30px] font-bold leading-tight">회원</h1>
      <Form action="/admin/members" className="mt-6 flex max-w-[36rem] flex-wrap items-end gap-2" aria-label="회원 찾기">
        <div className="grid flex-1 gap-2">
          <label htmlFor="member-email" className="text-sm font-medium">
            가입 이메일
          </label>
          <input
            id="member-email"
            name="email"
            type="email"
            defaultValue={q}
            className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base"
          />
        </div>
        <button type="submit" className="inline-flex h-11 items-center rounded-lg bg-primary px-5 font-medium text-primary-foreground">
          찾기
        </button>
      </Form>
      {q && !member && <p className="mt-6 text-muted-foreground">그 이메일로 가입한 회원이 없어요.</p>}
      {member && (
        <div className="mt-6 grid max-w-[36rem] gap-4">
          <dl className="divide-y border-y">
            {[
              ["별칭", member.alias],
              ["권한", member.role === "admin" ? "운영자" : "회원"],
              ["이용 상태", member.accountStatus === "active" ? "정상" : "이용 제한"],
              [
                "교원 인증",
                member.credential
                  ? `${CRED[member.credential.status]} · ${regionLabel(member.credential.region)}${member.credential.expiresOn ? ` · ${member.credential.expiresOn}까지` : ""}`
                  : "없음",
              ],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2 px-2 py-3">
                <dt className="text-sm text-muted-foreground">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {member.role !== "admin" && <SuspendForm userId={member.id} suspended={member.accountStatus === "suspended"} />}
        </div>
      )}
    </>
  );
}
