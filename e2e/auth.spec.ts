import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { BASE_URL } from "./constants";
import {
  PASSWORD,
  certificate,
  fixedTermPeriod,
  createMember,
  fakeIp,
  latestMailTo,
  linkIn,
  loginAs,
  sql,
  submitVerification,
  uniqueAlias,
  uniqueEmail,
  verificationFiles,
} from "./helpers";

test.describe("가입과 로그인", () => {
  test("A-1 가입 → 확인 메일 → 링크를 열면 로그인되어 교원 인증 화면으로 간다", async ({ page }) => {
    const email = uniqueEmail("signup");
    const alias = uniqueAlias("가입");
    await page.setExtraHTTPHeaders({ "cf-connecting-ip": fakeIp() });
    await page.goto("/signup");
    await page.getByLabel("이메일").fill(email);
    await page.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
    await page.getByLabel("비밀번호 확인").fill(PASSWORD);
    await page.getByLabel("별칭").fill(alias);
    await page.getByRole("button", { name: "가입하기" }).click();
    // 동의 없이 가입할 수 없다.
    await expect(page.getByText("두 가지 모두 동의해야 가입할 수 있어요.")).toBeVisible();
    await page.getByLabel(/개인정보 처리방침/).check();
    await page.getByLabel(/이용약관/).check();
    await page.getByRole("button", { name: "가입하기" }).click();
    await expect(page.getByText("확인 메일을 보냈어요")).toBeVisible();

    // 확인 전에는 로그인되지 않는다.
    await page.goto("/login");
    await page.getByLabel("이메일").fill(email);
    await page.getByLabel("비밀번호").fill(PASSWORD);
    await page.getByRole("button", { name: "로그인" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("이메일 확인을 아직 마치지 않았어요");

    const mail = await latestMailTo(email);
    expect(mail.subject).toContain("이메일 주소를 확인해 주세요");
    await page.goto(linkIn(mail.text));
    await expect(page).toHaveURL(/\/verify/);
    await expect(page.getByRole("heading", { name: "교원 인증", level: 1 })).toBeVisible();
    await expect(page.getByText("인증 전")).toBeVisible();
    await expect(page.getByRole("button", { name: "로그아웃" })).toBeVisible();
  });

  test("A-2 이미 쓰는 별칭이나 규칙에 맞지 않는 별칭은 별칭 칸에 오류가 나온다", async ({ page, request }) => {
    const taken = await createMember(request);
    await page.setExtraHTTPHeaders({ "cf-connecting-ip": fakeIp() });
    await page.goto("/signup");
    await page.getByLabel("이메일").fill(uniqueEmail("dup"));
    await page.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
    await page.getByLabel("비밀번호 확인").fill(PASSWORD);
    await page.getByLabel(/개인정보 처리방침/).check();
    await page.getByLabel(/이용약관/).check();

    await page.getByLabel("별칭").fill("구미 쌤");
    await page.getByRole("button", { name: "가입하기" }).click();
    await expect(page.getByLabel("별칭")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText(/한글, 영문, 숫자만/)).toBeVisible();

    await page.getByLabel("별칭").fill(taken.alias.toUpperCase());
    await page.getByRole("button", { name: "가입하기" }).click();
    await expect(page.getByText("이미 다른 분이 쓰는 별칭이에요.", { exact: false })).toBeVisible();
    await expect(page.getByLabel("별칭")).toBeFocused();
  });

  test("로그인이 필요한 화면은 로그인 뒤 원래 화면으로 돌아온다", async ({ page, request }) => {
    const m = await createMember(request);
    await page.setExtraHTTPHeaders({ "cf-connecting-ip": fakeIp() });
    await page.goto("/verify");
    await expect(page).toHaveURL(/\/login\?next=%2Fverify/);
    await page.getByLabel("이메일").fill(m.email);
    await page.getByLabel("비밀번호").fill(PASSWORD);
    await page.getByRole("button", { name: "로그인" }).click();
    await expect(page).toHaveURL(/\/verify$/);
  });

  test("외부 주소로 돌려보내는 next 값은 무시한다", async ({ page, request }) => {
    const m = await createMember(request);
    await page.setExtraHTTPHeaders({ "cf-connecting-ip": fakeIp() });
    await page.goto("/login?next=//evil.example/steal");
    await page.getByLabel("이메일").fill(m.email);
    await page.getByLabel("비밀번호").fill(PASSWORD);
    await page.getByRole("button", { name: "로그인" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/`);
  });

  test("비밀번호 재설정 메일로 새 비밀번호를 정하고 로그인한다", async ({ page, request }) => {
    const m = await createMember(request);
    await page.setExtraHTTPHeaders({ "cf-connecting-ip": fakeIp() });
    await page.goto("/forgot-password");
    await page.getByLabel("이메일").fill(m.email);
    await page.getByRole("button", { name: "주소 받기" }).click();
    await expect(page.getByText("메일을 확인해 주세요")).toBeVisible();
    const mail = await latestMailTo(m.email);
    await page.goto(linkIn(mail.text));
    await expect(page).toHaveURL(/\/reset-password\?token=/);
    await page.getByLabel("새 비밀번호", { exact: true }).fill("new-password-456");
    await page.getByLabel("새 비밀번호 확인").fill("new-password-456");
    await page.getByRole("button", { name: "비밀번호 바꾸기" }).click();
    await expect(page).toHaveURL(/\/login\?reset=1/);
    await expect(page.getByText("비밀번호를 바꿨어요.")).toBeVisible();
    await page.getByLabel("이메일").fill(m.email);
    await page.getByLabel("비밀번호", { exact: true }).fill("new-password-456");
    await page.getByRole("button", { name: "로그인" }).click();
    await expect(page.getByRole("button", { name: "로그아웃" })).toBeVisible();
  });

  test("A-10 로그인 실패를 짧은 시간에 반복하면 요청 한도 안내가 나온다", async ({ request }) => {
    const ip = fakeIp();
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      const res = await request.post(`${BASE_URL}/api/auth/sign-in/email`, {
        headers: { Origin: BASE_URL, "cf-connecting-ip": ip },
        data: { email: "nobody@e2e.test", password: "wrong-password" },
      });
      statuses.push(res.status());
    }
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });

  test("이용이 제한된 계정은 로그인할 수 없다", async ({ request }) => {
    const m = await createMember(request);
    await sql(`update "user" set account_status = 'suspended' where id = $1`, [m.id]);
    const res = await request.post(`${BASE_URL}/api/auth/sign-in/email`, {
      headers: { Origin: BASE_URL, "cf-connecting-ip": fakeIp() },
      data: { email: m.email, password: PASSWORD },
    });
    expect(res.status()).toBe(403);
    expect(await res.text()).toContain("ACCOUNT_SUSPENDED");
  });
});

test.describe("교원 인증 신청", () => {
  test("A-3·A-4·A-8 PDF가 아니면 거부, PDF를 내면 검토 중, 취소하면 파일이 지워진다", async ({ page, request }) => {
    const m = await createMember(request);
    await loginAs(page, m.email);

    // 동의 없이 제출 불가
    await page.goto("/verify");
    await page.getByLabel("직위").selectOption({ label: "교사" });
    await page.getByLabel(/재직증명서 \(PDF/).setInputFiles({
      name: "c.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });
    await page.getByRole("button", { name: "인증 신청하기" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("두 가지 확인에 모두 체크해 주세요.");

    // 확장자만 pdf인 다른 파일
    await submitVerification(page, "교사", Buffer.from("<html>not a pdf</html>"));
    await expect(page.locator("main").getByRole("alert")).toContainText("PDF 파일만 낼 수 있어요.");
    expect((await sql(`select 1 from teacher_verification_requests where user_id = $1`, [m.id])).length).toBe(0);

    const ft = fixedTermPeriod();
    await submitVerification(page, "기간제 교사", await certificate({ position: ft.position, period: ft.period }));
    await expect(page.getByText("운영자가 재직증명서를 확인하고 있어요")).toBeVisible();
    await expect(page.getByText("검토 중", { exact: true })).toBeVisible();
    const [pending] = await sql<{ file_key: string }>(
      `select file_key from teacher_verification_requests where user_id = $1 and status = 'pending'`,
      [m.id],
    );
    expect(verificationFiles()).toContain(pending.file_key);

    await page.getByRole("button", { name: "신청 취소하기" }).click();
    await page.getByRole("button", { name: "네, 취소할게요" }).click();
    await expect(page.getByText("인증 전", { exact: true })).toBeVisible();
    expect(verificationFiles()).not.toContain(pending.file_key);
  });
});

test("주민등록번호 뒷자리가 보이는 문서는 바로 반려 사유가 보이고 파일은 남지 않는다", async ({ page, request }) => {
  const m = await createMember(request);
  await loginAs(page, m.email);
  await submitVerification(page, "교사", await certificate({ rrn: "800101-1234567" }));
  await expect(page.getByText("신청이 반려되었어요")).toBeVisible();
  await expect(page.getByText(/사유: 주민등록번호 뒷자리가 보여요/)).toBeVisible();
  const [row] = await sql<{ file_key: string | null; status: string }>(
    `select file_key, status from teacher_verification_requests where user_id = $1`,
    [m.id],
  );
  expect(row).toEqual({ file_key: null, status: "rejected" });
});

test.describe("운영자 검토", () => {
  test("A-6 운영 화면은 운영자만 열 수 있다", async ({ page, request }) => {
    // 페이지 틀은 먼저 전송되므로 상태 코드 대신, 404 안내가 나오고 운영 내용이 없는지 본다.
    await page.goto("/admin/verifications");
    await expect(page.getByRole("heading", { name: "페이지를 찾을 수 없어요" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "교원 인증 검토" })).toHaveCount(0);
    const m = await createMember(request);
    await loginAs(page, m.email);
    await page.goto("/admin/verifications");
    await expect(page.getByRole("heading", { name: "페이지를 찾을 수 없어요" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "교원 인증 검토" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "운영" })).toHaveCount(0);
    const file = await page.request.get("/admin/verifications/1/file");
    expect(file.status()).toBe(404);
  });

  test("A-7 운영자가 파일을 열면 기록이 남고, 승인하면 파일이 지워지고 회원은 인증 완료가 된다", async ({
    browser,
    request,
  }) => {
    const member = await createMember(request);
    const admin = await createMember(request, { role: "admin" });

    const memberPage = await (await browser.newContext({ baseURL: BASE_URL })).newPage();
    await loginAs(memberPage, member.email);
    const ft = fixedTermPeriod();
    await submitVerification(memberPage, "기간제 교사", await certificate({ position: ft.position, period: ft.period }));
    await expect(memberPage.getByText("검토 중", { exact: true })).toBeVisible();
    const [req] = await sql<{ id: number; file_key: string }>(
      `select id, file_key from teacher_verification_requests where user_id = $1 and status = 'pending'`,
      [member.id],
    );

    const adminPage = await (await browser.newContext({ baseURL: BASE_URL })).newPage();
    await loginAs(adminPage, admin.email);
    await adminPage.goto("/admin/verifications");
    const list = adminPage.getByRole("list", { name: "검토 대기 목록" });
    await expect(list).toContainText(member.email);
    // 별칭은 어디에도 없다.
    await expect(adminPage.getByText(member.alias)).toHaveCount(0);

    await adminPage.goto(`/admin/verifications/${req.id}`);
    const fileRes = await adminPage.request.get(`/admin/verifications/${req.id}/file`);
    expect(fileRes.status()).toBe(200);
    expect(fileRes.headers()["content-type"]).toBe("application/pdf");
    expect(fileRes.headers()["cache-control"]).toContain("no-store");
    expect((await fileRes.body()).subarray(0, 5).toString()).toBe("%PDF-");
    const viewed = await sql(
      `select 1 from admin_audit_log where action = 'verification.file_viewed' and target_id = $1 and actor_id = $2`,
      [String(req.id), admin.id],
    );
    expect(viewed.length).toBe(1);

    // 자동 심사가 지역·기간제·종료일을 채워 둔다.
    await expect(adminPage.getByText("자동 심사 통과 — 발급처 진위확인만 하면 돼요")).toBeVisible();
    await expect(adminPage.getByLabel("소속 지역")).toHaveValue("gimcheon");
    await expect(adminPage.getByLabel("기간제 교원")).toBeChecked();
    await expect(adminPage.getByLabel("재직 기간 종료일")).toHaveValue(ft.end);
    // 진위확인 체크 없이 승인하면 막힌다.
    await adminPage.getByRole("button", { name: "승인하고 파일 지우기" }).click();
    await expect(adminPage.locator("main").getByRole("alert")).toContainText("발급처 진위확인을 마치고");
    await adminPage.getByLabel(/발급처에서 진위를 확인했고/).check();
    await adminPage.getByRole("button", { name: "승인하고 파일 지우기" }).click();
    await expect(adminPage).toHaveURL(/\/admin\/verifications$/);
    await expect(adminPage.getByRole("heading", { name: "교원 인증 검토" })).toBeVisible();
    await expect(
      adminPage.getByRole("list", { name: "검토 대기 목록" }).getByText(member.email),
    ).toHaveCount(0);

    expect(verificationFiles()).not.toContain(req.file_key);
    const [after] = await sql<{ file_key: string | null; status: string }>(
      `select file_key, status from teacher_verification_requests where id = $1`,
      [req.id],
    );
    expect(after).toEqual({ file_key: null, status: "approved" });
    // 결정 뒤에는 파일 주소도 닫힌다.
    expect((await adminPage.request.get(`/admin/verifications/${req.id}/file`)).status()).toBe(404);

    await memberPage.reload();
    await expect(memberPage.getByText("교원 인증을 마쳤어요")).toBeVisible();
    const [ey, em, ed] = ft.end.split("-").map(Number);
    await expect(memberPage.getByText(`교사 · 김천시 · ${ey}년 ${em}월 ${ed}일까지`)).toBeVisible();
    const approvedLog = await sql<{ reason: string }>(
      `select reason from admin_audit_log where action = 'verification.approved' and target_id = $1`,
      [String(req.id)],
    );
    expect(approvedLog[0].reason).toBe("진위확인: 정부24 문서확인번호 조회");
    await memberPage.close();
    await adminPage.close();
  });

  test("반려하면 회원이 사유를 보고 다시 신청할 수 있다", async ({ browser, request }) => {
    const member = await createMember(request);
    const admin = await createMember(request, { role: "admin" });
    const memberPage = await (await browser.newContext({ baseURL: BASE_URL })).newPage();
    await loginAs(memberPage, member.email);
    await submitVerification(memberPage, "교감", await certificate({ position: "교감" }));
    await expect(memberPage.getByText("검토 중", { exact: true })).toBeVisible();
    const [req] = await sql<{ id: number }>(
      `select id from teacher_verification_requests where user_id = $1 and status = 'pending'`,
      [member.id],
    );

    const adminPage = await (await browser.newContext({ baseURL: BASE_URL })).newPage();
    await loginAs(adminPage, admin.email);
    await adminPage.goto(`/admin/verifications/${req.id}`);
    await adminPage.getByLabel("반려 사유").selectOption({ label: "주민등록번호 뒷자리가 보여요" });
    await adminPage.getByRole("button", { name: "반려하고 파일 지우기" }).click();
    await expect(adminPage).toHaveURL(/\/admin\/verifications$/);

    await memberPage.reload();
    await expect(memberPage.getByText("신청이 반려되었어요")).toBeVisible();
    await expect(memberPage.getByText("사유: 주민등록번호 뒷자리가 보여요")).toBeVisible();
    await expect(memberPage.getByRole("button", { name: "인증 신청하기" })).toBeVisible();
    await memberPage.close();
    await adminPage.close();
  });

  test("A-9 승인을 취소하면 다음 요청부터 인증 완료가 아니다", async ({ page, request }) => {
    const m = await createMember(request);
    await sql(
      `insert into teacher_credentials (user_id, status, position_category, region, verified_at)
       values ($1, 'approved', 'teacher', 'gumi', now())`,
      [m.id],
    );
    await loginAs(page, m.email);
    await page.goto("/verify");
    await expect(page.getByText("교원 인증을 마쳤어요")).toBeVisible();
    await sql(`update teacher_credentials set status = 'revoked' where user_id = $1`, [m.id]);
    await page.reload();
    await expect(page.getByText("교원 인증이 취소되었어요")).toBeVisible();
  });
});

test.describe("A-12 접근성", () => {
  for (const path of ["/signup", "/login", "/forgot-password"]) {
    test(`axe 심각·중대 위반 0건: ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("main h1")).toBeVisible();
      const r = await new AxeBuilder({ page }).analyze();
      expect(r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => v.id)).toEqual([]);
    });
  }

  test("axe 심각·중대 위반 0건: /verify, 운영 검토 화면", async ({ browser, request }) => {
    const member = await createMember(request);
    const admin = await createMember(request, { role: "admin" });
    const page = await (await browser.newContext({ baseURL: BASE_URL })).newPage();
    await loginAs(page, member.email);
    await page.goto("/verify");
    let r = await new AxeBuilder({ page }).analyze();
    expect(r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => v.id)).toEqual([]);
    await submitVerification(page);
    await expect(page.getByText("검토 중", { exact: true })).toBeVisible();
    const [req] = await sql<{ id: number }>(
      `select id from teacher_verification_requests where user_id = $1 and status = 'pending'`,
      [member.id],
    );
    const adminPage = await (await browser.newContext({ baseURL: BASE_URL })).newPage();
    await loginAs(adminPage, admin.email);
    await adminPage.goto(`/admin/verifications/${req.id}`);
    r = await new AxeBuilder({ page: adminPage }).analyze();
    expect(r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => v.id)).toEqual([]);
    await page.close();
    await adminPage.close();
  });
});
