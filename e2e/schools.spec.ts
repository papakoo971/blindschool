import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { BROKEN_DB_BASE_URL } from "./constants";

// 샘플 자료(src/lib/sample-schools.ts) 기준. 운영 중 29곳, 김천시 중학교 3곳.
const ACTIVE_SAMPLE_COUNT = 29;

function resultLinks(page: Page) {
  return page.getByRole("list", { name: "학교 목록" }).getByRole("link");
}

test.describe("홈 검색", () => {
  test("AC-1 학교명 일부로 검색하면 결과 화면으로 가고 일치하는 학교가 나온다", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("학교명").fill("한빛");
    await page.getByRole("button", { name: "학교 검색" }).click();
    await expect(page).toHaveURL(/\/schools\?/);
    expect(new URL(page.url()).searchParams.get("q")).toBe("한빛");
    await expect(resultLinks(page)).toHaveCount(2);
    await expect(resultLinks(page).first()).toContainText("한빛초등학교");
  });

  test("AC-2 지역·학교급만 골라 검색하면 그 조건의 학교만 나온다", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("지역", { exact: true }).selectOption({ label: "김천시" });
    await page.getByLabel("학교급", { exact: true }).selectOption({ label: "중학교" });
    await page.getByRole("button", { name: "학교 검색" }).click();
    await expect(page.getByRole("heading", { name: /검색 결과/ })).toContainText("3곳");
    const texts = await resultLinks(page).allInnerTexts();
    expect(texts).toHaveLength(3);
    for (const t of texts) expect(t).toContain("김천시 · 중학교");
  });

  test("AC-3 전체 학교 보기는 필터 없이 목록을 열고 20건씩 쪽을 나눈다", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "전체 학교 보기" }).click();
    await expect(page).toHaveURL(/\/schools$/);
    await expect(page.getByRole("heading", { name: /전체 학교/ })).toContainText(
      `${ACTIVE_SAMPLE_COUNT}곳`,
    );
    await expect(resultLinks(page)).toHaveCount(20);
    await page.getByRole("link", { name: /^2\s?쪽$/ }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(resultLinks(page)).toHaveCount(ACTIVE_SAMPLE_COUNT - 20);
  });
});

test.describe("검색 결과", () => {
  test("AC-4 프로필에 갔다가 뒤로 가면 검색어·필터·쪽이 그대로다", async ({ page }) => {
    await page.goto("/schools?region=gumi&page=1");
    await page.goto("/schools?q=%EC%A4%91&region=gyeongsan");
    await expect(page.getByLabel("학교명")).toHaveValue("중");
    await resultLinks(page).first().click();
    await expect(page).toHaveURL(/\/schools\/\d+$/);
    await expect(page.locator("dl")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/q=%EC%A4%91/);
    await expect(page.getByLabel("학교명")).toHaveValue("중");
    await expect(page.getByLabel("지역", { exact: true })).toHaveValue("gyeongsan");
  });

  test("AC-4 결과 주소를 새로 열어도 같은 조건이 채워진다", async ({ page }) => {
    await page.goto("/schools?q=%EB%88%84%EB%A6%AC&level=high&page=1");
    await expect(page.getByLabel("학교명")).toHaveValue("누리");
    await expect(page.getByLabel("학교급", { exact: true })).toHaveValue("high");
    await expect(resultLinks(page)).toHaveCount(1);
    await expect(resultLinks(page).first()).toContainText("누리고등학교");
  });

  test("AC-5 같은 이름의 학교를 지역과 학교급으로 구분할 수 있다", async ({ page }) => {
    await page.goto("/schools?q=%ED%95%9C%EB%B9%9B%EC%B4%88");
    await expect(resultLinks(page)).toHaveCount(2);
    const texts = await resultLinks(page).allInnerTexts();
    expect(texts).toHaveLength(2);
    expect(texts.some((t) => t.includes("구미시"))).toBe(true);
    expect(texts.some((t) => t.includes("경산시"))).toBe(true);
  });

  test("AC-6 일치하는 학교가 없으면 안내와 필터 초기화가 보인다", async ({ page }) => {
    await page.goto("/schools?q=%EC%97%86%EB%8A%94%ED%95%99%EA%B5%90&region=chilgok");
    await expect(page.getByRole("heading", { name: "일치하는 학교가 없어요" })).toBeVisible();
    await page.getByRole("link", { name: "필터 초기화" }).click();
    await expect(page).toHaveURL(/\/schools$/);
    await expect(resultLinks(page)).toHaveCount(20);
  });

  test("잘못된 필터 값은 전체로 처리한다", async ({ page }) => {
    await page.goto("/schools?region=seoul&level=xx&page=-3");
    await expect(page.getByRole("heading", { name: /전체 학교/ })).toContainText(
      `${ACTIVE_SAMPLE_COUNT}곳`,
    );
  });

  test("% 같은 특수문자도 글자 그대로 찾는다", async ({ page }) => {
    await page.goto("/schools?q=%25");
    await expect(page.getByRole("heading", { name: "일치하는 학교가 없어요" })).toBeVisible();
  });

  test("운영하지 않는 학교는 검색 결과에 나오지 않는다", async ({ page }) => {
    await page.goto("/schools?q=%EC%98%9B%EC%86%94");
    await expect(page.getByRole("heading", { name: "일치하는 학교가 없어요" })).toBeVisible();
  });
});

test("AC-7 DB에 닿지 않으면 실패 안내와 다시 시도가 보이고 입력값이 남는다", async ({ page }) => {
  await page.goto(`${BROKEN_DB_BASE_URL}/schools?q=%ED%95%9C%EB%B9%9B&region=gumi`);
  const alert = page.locator("main").getByRole("alert");
  await expect(alert).toContainText("학교 정보를 불러오지 못했어요");
  await expect(alert.getByRole("link", { name: "다시 시도" })).toHaveAttribute(
    "href",
    "/schools?q=%ED%95%9C%EB%B9%9B&region=gumi",
  );
  await expect(page.getByLabel("학교명")).toHaveValue("한빛");
  await expect(page.getByLabel("지역", { exact: true })).toHaveValue("gumi");
});

test.describe("학교 프로필", () => {
  test("AC-8 정보표에 학교 정보와 출처·기준일이 나오고, 홈페이지가 없어도 깨지지 않는다", async ({ page }) => {
    await page.goto("/schools?q=%EC%86%94%EB%B9%9B");
    await resultLinks(page).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "솔빛초등학교" })).toBeVisible();
    const table = page.locator("dl");
    for (const label of ["학교명", "지역", "학교급", "주소", "홈페이지"]) {
      await expect(table.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(table).toContainText("경상북도 구미시");
    await expect(table).toContainText("등록된 홈페이지 없음");
    await expect(page.getByText(/자료 출처: 샘플 자료\(개발용\) · 기준일 2026년 11월 1일/)).toBeVisible();
  });

  test("AC-8 홈페이지가 있으면 새 창 링크로 보인다", async ({ page }) => {
    await page.goto("/schools?q=%EB%88%84%EB%A6%AC%EC%B4%88");
    await resultLinks(page).first().click();
    const link = page.locator("dl").getByRole("link");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  });

  test("AC-9 없는 학교 주소는 찾을 수 없다는 안내가 나온다", async ({ page }) => {
    for (const path of ["/schools/999999", "/schools/abc", "/schools/99999999999"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "학교를 찾을 수 없어요" })).toBeVisible();
    }
  });

  test("AC-9 운영하지 않는 학교는 상태를 안내한다", async ({ page, request }) => {
    // 비활성 학교는 검색에 나오지 않으므로 ID를 순서대로 찾아본다(샘플 30건).
    let found = false;
    for (let id = 1; id <= 200 && !found; id++) {
      const res = await request.get(`/schools/${id}`);
      if (res.ok() && (await res.text()).includes("옛솔중학교")) {
        await page.goto(`/schools/${id}`);
        found = true;
      }
    }
    expect(found).toBe(true);
    await expect(page.locator("main").getByRole("status")).toContainText("더 이상 운영하지 않는 학교예요");
  });
});

test("AC-11 모든 공개 화면 하단에 안내 링크 4개가 있고 열린다", async ({ page }) => {
  const footerLinks = ["서비스 소개", "개인정보 처리방침", "이용약관", "문의"];
  for (const path of ["/", "/schools", "/about"]) {
    await page.goto(path);
    const footer = page.getByRole("navigation", { name: "하단 안내" });
    for (const name of footerLinks) {
      await expect(footer.getByRole("link", { name })).toBeVisible();
    }
  }
  for (const name of footerLinks) {
    await page.goto("/");
    await page.getByRole("navigation", { name: "하단 안내" }).getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  }
});

test.describe("AC-12 접근성", () => {
  for (const path of ["/", "/schools", "/schools?q=%EC%97%86%EC%9D%8C", "/about", "/privacy"]) {
    test(`axe 심각·중대 위반 0건: ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      const serious = results.violations.filter((v) =>
        ["serious", "critical"].includes(v.impact ?? ""),
      );
      expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }

  test("axe 심각·중대 위반 0건: 학교 프로필", async ({ page }) => {
    await page.goto("/schools?q=%EA%B0%80%EB%9E%8C");
    await resultLinks(page).first().click();
    await expect(page.locator("dl")).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));
    expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test("키보드 Tab만으로 검색하고 결과에서 프로필로 간다", async ({ page }) => {
    await page.goto("/");
    // 첫 Tab은 본문 건너뛰기. 그 링크로 메뉴를 건너뛰면 다음 Tab이 학교명 입력이다.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "본문으로 건너뛰기" })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("학교명")).toBeFocused();
    await page.keyboard.type("다솜");
    await page.keyboard.press("Enter");
    await expect(resultLinks(page)).toHaveCount(1);
    await resultLinks(page).first().focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "다솜중학교" })).toBeVisible();
  });
});
