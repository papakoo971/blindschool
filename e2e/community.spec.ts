import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { BASE_URL } from "./constants";
import { PASSWORD, createMember, createVerifiedMember, fakeIp, loginAs, sql, uniqueAlias } from "./helpers";

async function newPageAs(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext({ baseURL: BASE_URL })).newPage();
  await loginAs(page, email);
  return page;
}

/** 샘플 학교 '다솜중학교'(김천시·중학교) 프로필 주소 */
async function dasomProfilePath() {
  const [row] = await sql<{ id: number }>(`select id from schools where name = '다솜중학교' and office_code = 'SAMPLE'`);
  return `/schools/${row.id}`;
}

async function writePost(page: Page, title: string, body = "학기 초 전입생 맞이 준비는 무엇부터 하나요?") {
  await page.getByLabel("제목").fill(title);
  await page.getByLabel("본문").fill(body);
  await page.getByRole("button", { name: "올리기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

function axeSerious(page: Page) {
  return new AxeBuilder({ page })
    .analyze()
    .then((r) => r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.help}`));
}

test("인증 전 회원은 게시판에서 교원 인증 화면으로 간다", async ({ page, request }) => {
  const m = await createMember(request);
  await loginAs(page, m.email);
  await page.goto("/community");
  await expect(page).toHaveURL(/\/verify\?next=%2Fcommunity/);
});

test("비회원이 학교 프로필에서 질문하기를 누르면 로그인 뒤 같은 글쓰기 화면(지역·학교급 채움)으로 돌아온다", async ({
  page,
  request,
}) => {
  const m = await createVerifiedMember(request);
  await page.setExtraHTTPHeaders({ "cf-connecting-ip": fakeIp() });
  await page.goto(await dasomProfilePath());
  await page.getByRole("link", { name: "이 지역 교원에게 질문하기" }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("이메일").fill(m.email);
  await page.getByLabel("비밀번호").fill(PASSWORD);
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/community\/new\?region=gimcheon&level=middle/);
  await expect(page.getByLabel("지역", { exact: true })).toHaveValue("gimcheon");
  await expect(page.getByLabel("학교급", { exact: true })).toHaveValue("middle");
});

test("F-20~F-24 질문 → 다른 교원의 답 → 알림 → 읽음", async ({ browser, request }) => {
  const asker = await createVerifiedMember(request, "gimcheon");
  const answerer = await createVerifiedMember(request, "gimcheon");
  const title = `전입생 맞이 ${Date.now()}`;

  const a = await newPageAs(browser, asker.email);
  await a.goto(await dasomProfilePath());
  await a.getByRole("link", { name: "이 지역 교원에게 질문하기" }).click();
  await expect(a.getByLabel("지역", { exact: true })).toHaveValue("gimcheon");
  // 입력 오류는 해당 칸에 표시되고 입력값은 남는다.
  await a.getByLabel("제목").fill(title);
  await a.getByRole("button", { name: "올리기" }).click();
  await expect(a.getByLabel("본문")).toHaveAttribute("aria-invalid", "true");
  await expect(a.getByLabel("제목")).toHaveValue(title);
  await writePost(a, title);
  await expect(a.getByText(`대상: 김천시 · 전체 직위 · 중학교`)).toBeVisible();
  await expect(a.locator("article").getByText(asker.alias)).toBeVisible();
  await expect(a.locator("article").getByText("인증 교원").first()).toBeVisible();
  // 글쓴이의 직위·지역은 드러나지 않는다(대상 표시와 별개).
  const postUrl = a.url();

  const b = await newPageAs(browser, answerer.email);
  await b.goto("/community?region=gimcheon");
  await b.getByRole("list", { name: "글 목록" }).getByRole("link", { name: new RegExp(title) }).click();
  await expect(b.getByRole("link", { name: "글 고치기" })).toHaveCount(0);
  await b.getByLabel("댓글 쓰기").fill("행정실에 전입학 서류부터 확인해 보세요.");
  await b.getByRole("button", { name: "댓글 올리기" }).click();
  await expect(b.getByRole("list", { name: "댓글 목록" })).toContainText("행정실에 전입학 서류부터");
  await expect(b.getByLabel("댓글 쓰기")).toHaveValue("");

  await a.goto("/");
  const bell = a.getByRole("link", { name: /알림/ });
  await expect(bell).toContainText("1");
  await bell.click();
  await expect(a.getByRole("list", { name: "알림 목록" })).toContainText(`${answerer.alias}님이 ‘${title}’에 댓글을 달았어요.`);
  await a.getByRole("list", { name: "알림 목록" }).getByRole("link").first().click();
  await expect(a).toHaveURL(postUrl);
  await expect(a.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await a.goto("/");
  await expect(a.getByRole("link", { name: "알림", exact: true })).toBeVisible();
});

test("필터는 고른 지역과 '전체 지역' 대상 글을 함께 보여준다", async ({ browser, request }) => {
  const w = await createVerifiedMember(request);
  const p = await newPageAs(browser, w.email);
  const tag = `필터${Date.now()}`;
  for (const [region, label] of [
    ["chilgok", "칠곡군"],
    ["all", "전체 지역"],
    ["gumi", "구미시"],
  ] as const) {
    await p.goto(`/community/new${region === "all" ? "" : `?region=${region}`}`);
    await writePost(p, `${tag} ${label}`);
  }
  await p.goto("/community");
  await p.getByLabel("지역", { exact: true }).selectOption({ label: "칠곡군" });
  await p.getByRole("button", { name: "보기" }).click();
  await expect(p).toHaveURL(/region=chilgok/);
  const list = p.getByRole("list", { name: "글 목록" });
  await expect(list.getByText(`${tag} 칠곡군`)).toBeVisible();
  await expect(list.getByText(`${tag} 전체 지역`)).toBeVisible();
  await expect(list.getByText(`${tag} 구미시`)).toHaveCount(0);
});

test("작성자만 고치고 지울 수 있고, 지운 글은 직접 주소와 알림에서 감춰진다", async ({ browser, request }) => {
  const owner = await createVerifiedMember(request);
  const other = await createVerifiedMember(request);
  const o = await newPageAs(browser, owner.email);
  await o.goto("/community/new");
  const title = `지울 글 ${Date.now()}`;
  await writePost(o, title);
  const postPath = new URL(o.url()).pathname;

  const x = await newPageAs(browser, other.email);
  await x.goto(postPath);
  await x.getByLabel("댓글 쓰기").fill("남긴 댓글");
  await x.getByRole("button", { name: "댓글 올리기" }).click();
  await expect(x.getByRole("list", { name: "댓글 목록" })).toContainText("남긴 댓글");
  await x.goto(`${postPath}/edit`);
  await expect(x.getByRole("heading", { name: "페이지를 찾을 수 없어요" })).toBeVisible();

  await o.goto(`${postPath}/edit`);
  await o.getByLabel("제목").fill(`${title} (고침)`);
  await o.getByRole("button", { name: "고친 내용 저장" }).click();
  await expect(o.getByRole("heading", { level: 1, name: `${title} (고침)` })).toBeVisible();

  await o.getByRole("button", { name: "글 지우기" }).click();
  await o.getByRole("button", { name: "네, 지우기" }).click();
  await expect(o).toHaveURL(/\/community\?deleted=1/);
  await expect(o.getByText("글을 지웠어요.")).toBeVisible();

  await x.goto(postPath);
  await expect(x.getByRole("heading", { name: "페이지를 찾을 수 없어요" })).toBeVisible();
  await expect(x.getByText("남긴 댓글")).toHaveCount(0);

  await o.goto("/notifications");
  await expect(o.getByRole("list", { name: "알림 목록" })).toContainText("지워지거나 숨겨진 글·댓글의 알림이에요.");
  await expect(o.getByRole("list", { name: "알림 목록" })).not.toContainText(title);
});

test("댓글은 작성자가 고치고 지울 수 있다", async ({ browser, request }) => {
  const w = await createVerifiedMember(request);
  const p = await newPageAs(browser, w.email);
  await p.goto("/community/new");
  await writePost(p, `댓글 고치기 ${Date.now()}`);
  await p.getByLabel("댓글 쓰기").fill("처음 댓글");
  await p.getByRole("button", { name: "댓글 올리기" }).click();
  const comments = p.getByRole("list", { name: "댓글 목록" });
  await expect(comments).toContainText("처음 댓글");
  await comments.getByRole("button", { name: "고치기" }).click();
  await p.getByLabel("댓글 고치기", { exact: true }).fill("고친 댓글");
  await p.getByRole("button", { name: "저장" }).click();
  await expect(comments).toContainText("고친 댓글");
  await comments.getByRole("button", { name: "지우기" }).click();
  await p.getByRole("button", { name: "네, 지우기" }).click();
  await expect(p.getByText("아직 댓글이 없어요.")).toBeVisible();
});

test("axe 심각·중대 위반 0건: 게시판·글쓰기·글·알림", async ({ browser, request }) => {
  const w = await createVerifiedMember(request);
  const p = await newPageAs(browser, w.email);
  await p.goto("/community");
  await expect(p.getByRole("heading", { name: "지역 게시판" })).toBeVisible();
  expect(await axeSerious(p)).toEqual([]);
  await p.goto("/community/new");
  await expect(p.getByLabel("제목")).toBeVisible();
  expect(await axeSerious(p)).toEqual([]);
  await writePost(p, `접근성 ${uniqueAlias("a")}`);
  expect(await axeSerious(p)).toEqual([]);
  await p.goto("/notifications");
  await expect(p.getByRole("heading", { name: "알림" })).toBeVisible();
  expect(await axeSerious(p)).toEqual([]);
});
