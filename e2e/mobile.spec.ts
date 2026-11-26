import { expect, test, type Page } from "@playwright/test";

// mobile 프로젝트(360px 폭)에서만 돈다. 가로 스크롤과 누르는 영역 크기를 본다.
async function hasHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
}

for (const path of ["/", "/schools", "/schools?q=%EC%97%86%EC%9D%8C", "/about", "/signup", "/login"]) {
  test(`AC-12 360px에서 가로 스크롤이 없다: ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);
  });
}

test("AC-12 360px 학교 프로필에서 가로 스크롤이 없다", async ({ page }) => {
  await page.goto("/schools?q=%ED%95%98%EB%8A%98");
  await page.getByRole("list", { name: "학교 목록" }).getByRole("link").first().click();
  await expect(page.locator("dl")).toBeVisible();
  expect(await hasHorizontalScroll(page)).toBe(false);
});

test("모바일에서 검색 폼은 세로로 쌓이고 검색 버튼은 가로 전체, 높이 44px 이상이다", async ({ page }) => {
  await page.goto("/");
  const input = await page.getByLabel("학교명").boundingBox();
  const region = await page.getByLabel("지역", { exact: true }).boundingBox();
  const button = await page.getByRole("button", { name: "학교 검색" }).boundingBox();
  expect(input && region && button).toBeTruthy();
  expect(region!.y).toBeGreaterThan(input!.y);
  expect(button!.y).toBeGreaterThan(region!.y);
  expect(button!.height).toBeGreaterThanOrEqual(44);
  expect(button!.width).toBeGreaterThan(300);
});

test("AC-12 360px 교원 인증 화면(로그인 상태)에서 가로 스크롤이 없다", async ({ page, request }) => {
  const { createMember, loginAs } = await import("./helpers");
  const m = await createMember(request);
  await loginAs(page, m.email);
  await page.goto("/verify");
  await expect(page.getByRole("button", { name: "인증 신청하기" })).toBeVisible();
  expect(await hasHorizontalScroll(page)).toBe(false);
});

test("AC-12 360px 게시판·글쓰기에서 가로 스크롤이 없다", async ({ page, request }) => {
  const { createVerifiedMember, loginAs } = await import("./helpers");
  const m = await createVerifiedMember(request);
  await loginAs(page, m.email);
  for (const path of ["/community", "/community/new"]) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);
  }
});
