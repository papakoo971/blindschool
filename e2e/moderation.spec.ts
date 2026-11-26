import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { todayInKorea } from "../src/lib/account-rules";
import { BASE_URL } from "./constants";
import { PASSWORD, createMember, createVerifiedMember, fakeIp, loginAs, sql } from "./helpers";

async function pageAs(browser: Browser, email: string): Promise<Page> {
  const p = await (await browser.newContext({ baseURL: BASE_URL })).newPage();
  await loginAs(p, email);
  return p;
}

async function writePost(page: Page, title: string) {
  await page.goto("/community/new");
  await page.getByLabel("제목").fill(title);
  await page.getByLabel("본문").fill("신고 테스트용 본문입니다.");
  await page.getByRole("button", { name: "올리기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  return new URL(page.url()).pathname;
}

async function axeSerious(page: Page) {
  const r = await new AxeBuilder({ page }).analyze();
  return r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.help}`);
}

test("F-30 신고는 한 번만, 내 글에는 신고 버튼이 없다", async ({ browser, request }) => {
  const author = await createVerifiedMember(request);
  const reporter = await createVerifiedMember(request);
  const a = await pageAs(browser, author.email);
  const path = await writePost(a, `신고 대상 ${Date.now()}`);
  await expect(a.getByRole("button", { name: "글 신고" })).toHaveCount(0);

  const r = await pageAs(browser, reporter.email);
  await r.goto(path);
  await r.getByRole("button", { name: "글 신고" }).click();
  await r.getByRole("button", { name: "신고하기" }).click();
  // 사유를 고르지 않으면 브라우저가 막는다(required) → 사유를 고른다.
  await r.getByLabel("같은 글이 반복되거나 광고예요").check();
  await r.getByRole("button", { name: "신고하기" }).click();
  await expect(r.getByText("신고를 접수했어요. 운영자가 확인할게요.")).toBeVisible();

  await r.reload();
  await r.getByRole("button", { name: "글 신고" }).click();
  await r.getByLabel("특정인을 공격하거나 모욕해요").check();
  await r.getByRole("button", { name: "신고하기" }).click();
  await expect(r.getByText("이미 신고한 글이에요.", { exact: false })).toBeVisible();
});

test("F-31·F-32 운영자가 신고된 글을 숨기면 회원에게 사라지고, 다시 보이게 할 수 있다", async ({ browser, request }) => {
  const author = await createVerifiedMember(request);
  const reporter = await createVerifiedMember(request);
  const admin = await createMember(request, { role: "admin" });
  const title = `숨길 글 ${Date.now()}`;
  const a = await pageAs(browser, author.email);
  const path = await writePost(a, title);
  const postId = Number(path.split("/").pop());
  const r = await pageAs(browser, reporter.email);
  await r.goto(path);
  await r.getByRole("button", { name: "글 신고" }).click();
  await r.getByLabel("학생·학부모·동료를 알아볼 수 있는 정보가 있어요").check();
  await r.getByLabel("덧붙일 말 (선택)").fill("학생 이름이 나와요");
  await r.getByRole("button", { name: "신고하기" }).click();
  await expect(r.getByText("신고를 접수했어요.", { exact: false })).toBeVisible();

  const m = await pageAs(browser, admin.email);
  await m.goto("/admin");
  await expect(m.getByRole("link", { name: /신고 접수된 글·댓글/ })).not.toContainText(/^0/);
  await m.goto("/admin/reports");
  await m.getByRole("list", { name: "신고 목록" }).getByRole("link", { name: new RegExp(title) }).click();
  await expect(m.getByText("“학생 이름이 나와요”")).toBeVisible();
  const mod = m.getByRole("form", { name: "신고 조치" });
  // 사유 없이 조치할 수 없다.
  await mod.getByRole("button", { name: "숨기고 신고 닫기" }).click();
  await expect(mod.getByLabel("조치 사유")).toBeFocused();
  await mod.getByLabel("조치 사유").fill("학생 이름 포함");
  await mod.getByRole("button", { name: "숨기고 신고 닫기" }).click();
  await expect(m).toHaveURL(/\/admin\/reports$/);

  await a.goto(path);
  await expect(a.getByRole("heading", { name: "페이지를 찾을 수 없어요" })).toBeVisible();
  const [log] = await sql<{ reason: string }>(
    `select reason from admin_audit_log where action = 'content.hidden' and target_id = $1`,
    [String(postId)],
  );
  expect(log.reason).toBe("학생 이름 포함");

  await m.goto(`/admin/reports/post/${postId}`);
  const mod2 = m.getByRole("form", { name: "신고 조치" });
  await mod2.getByLabel("조치 사유").fill("이름을 지운 것 확인");
  await mod2.getByRole("button", { name: "다시 보이게 하기" }).click();
  await expect(m.getByText("다시 보이게 했어요.")).toBeVisible();
  await a.goto(path);
  await expect(a.getByRole("heading", { level: 1, name: title })).toBeVisible();
});

test("F-32 이용을 제한하면 그 회원은 바로 로그아웃되고 다시 로그인할 수 없다", async ({ browser, request }) => {
  const target = await createVerifiedMember(request);
  const admin = await createMember(request, { role: "admin" });
  const t = await pageAs(browser, target.email);
  await t.goto("/community");
  await expect(t.getByRole("button", { name: "로그아웃" })).toBeVisible();

  const m = await pageAs(browser, admin.email);
  await m.goto(`/admin/members?email=${encodeURIComponent(target.email)}`);
  await expect(m.getByText(target.alias)).toBeVisible();
  await m.getByLabel("조치 사유").fill("반복된 개인 공격");
  await m.getByRole("button", { name: "이 회원 이용 제한" }).click();
  await expect(m.getByText("이용을 제한했어요.", { exact: false })).toBeVisible();

  await t.goto("/community");
  await expect(t).toHaveURL(/\/login/);
  const res = await t.request.post(`${BASE_URL}/api/auth/sign-in/email`, {
    headers: { Origin: BASE_URL, "cf-connecting-ip": fakeIp() },
    data: { email: target.email, password: PASSWORD },
  });
  expect(res.status()).toBe(403);

  await m.getByLabel("조치 사유").fill("소명 확인");
  await m.getByRole("button", { name: "이용 제한 풀기" }).click();
  await expect(m.getByText("이용 제한을 풀었어요.")).toBeVisible();
});

test("F-05 학교 정보 오류 제보: 비회원은 로그인 안내, 회원은 제보, 운영자가 처리", async ({ browser, page, request }) => {
  const [school] = await sql<{ id: number }>(`select id from schools where name = '누리고등학교' and office_code = 'SAMPLE'`);
  await page.goto(`/schools/${school.id}`);
  await expect(page.getByRole("link", { name: "정보가 틀렸나요? 로그인하고 오류 제보하기" })).toBeVisible();

  const member = await createMember(request);
  const p = await pageAs(browser, member.email);
  await p.goto(`/schools/${school.id}`);
  await p.getByRole("button", { name: "정보가 틀렸나요? 오류 제보하기" }).click();
  await p.getByLabel("틀린 정보").selectOption({ label: "홈페이지" });
  const msg = `홈페이지가 바뀌었어요 ${Date.now()}`;
  await p.getByLabel("무엇이 어떻게 다른가요?").fill(msg);
  await p.getByRole("button", { name: "제보하기" }).click();
  await expect(p.getByText("제보를 받았어요.", { exact: false })).toBeVisible();

  const admin = await createMember(request, { role: "admin" });
  const m = await pageAs(browser, admin.email);
  await m.goto("/admin/school-reports");
  const item = m.getByRole("listitem").filter({ hasText: msg });
  await expect(item).toContainText("누리고등학교");
  await item.getByLabel("처리 내용").fill("나이스 담당에 정정 요청");
  await item.getByRole("button", { name: "반영함" }).click();
  // 처리하면 목록에서 빠진다.
  await expect(m.getByRole("listitem").filter({ hasText: msg })).toHaveCount(0);
  const [row] = await sql<{ status: string; resolution_note: string }>(
    `select status, resolution_note from school_error_reports where message = $1`,
    [msg],
  );
  expect(row).toEqual({ status: "resolved", resolution_note: "나이스 담당에 정정 요청" });
});

test("일반 회원은 운영 화면을 열 수 없다", async ({ browser, request }) => {
  const member = await createVerifiedMember(request);
  const p = await pageAs(browser, member.email);
  for (const path of ["/admin", "/admin/reports", "/admin/members", "/admin/school-reports"]) {
    await p.goto(path);
    await expect(p.getByRole("heading", { name: "페이지를 찾을 수 없어요" })).toBeVisible();
  }
});

test("F-13 기간제 만료가 14일 안이면 인증·알림 화면에 안내가 뜬다", async ({ browser, request }) => {
  const m = await createMember(request);
  const t = new Date(Date.parse(`${todayInKorea()}T00:00:00Z`) + 5 * 86_400_000).toISOString().slice(0, 10);
  await sql(
    `insert into teacher_credentials (user_id, status, position_category, is_fixed_term, region, expires_on, verified_at)
     values ($1, 'approved', 'teacher', true, 'gumi', $2, now())`,
    [m.id, t],
  );
  const p = await pageAs(browser, m.email);
  await p.goto("/verify");
  await expect(p.getByText("교원 인증이 5일 뒤에 끝나요")).toBeVisible();
  await expect(p.getByRole("button", { name: "인증 신청하기" })).toBeVisible();
  await p.goto("/notifications");
  await expect(p.getByText("교원 인증이 5일 뒤에 끝나요")).toBeVisible();
});

test("axe 심각·중대 위반 0건: 운영 화면과 신고 양식", async ({ browser, request }) => {
  const admin = await createMember(request, { role: "admin" });
  const m = await pageAs(browser, admin.email);
  for (const path of ["/admin", "/admin/reports", "/admin/school-reports", "/admin/members"]) {
    await m.goto(path);
    await expect(m.locator("main h1")).toBeVisible();
    expect(await axeSerious(m), path).toEqual([]);
  }
  const author = await createVerifiedMember(request);
  const reporter = await createVerifiedMember(request);
  const a = await pageAs(browser, author.email);
  const path = await writePost(a, `접근성 신고 ${Date.now()}`);
  const r = await pageAs(browser, reporter.email);
  await r.goto(path);
  await r.getByRole("button", { name: "글 신고" }).click();
  expect(await axeSerious(r)).toEqual([]);
});
