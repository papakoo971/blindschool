import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { BASE_URL, E2E_EMAIL_DOMAIN, E2E_STORAGE_DIR } from "./constants";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export const PASSWORD = "e2e-password-123";
export const PDF = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n", "latin1");

export function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${randomBytes(3).toString("hex")}@${E2E_EMAIL_DOMAIN}`;
}
export function uniqueAlias(prefix: string) {
  return `${prefix}${randomBytes(3).toString("hex")}`.slice(0, 12);
}

/** 테스트마다 다른 접속 IP로 보이게 해 요청 횟수 제한을 서로 나누지 않는다. */
export function fakeIp() {
  const b = randomBytes(3);
  return `10.${b[0]}.${b[1]}.${b[2]}`;
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

/** 개발 메일함에서 받는 사람의 가장 최근 메일을 기다려 읽는다. */
export async function latestMailTo(to: string, timeoutMs = 5000): Promise<{ subject: string; text: string }> {
  const dir = path.join(E2E_STORAGE_DIR, "dev-mail");
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (existsSync(dir)) {
      const mails = readdirSync(dir)
        .sort()
        .map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")) as { to: string; subject: string; text: string })
        .filter((m) => m.to === to);
      if (mails.length > 0) return mails.at(-1)!;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`메일이 오지 않았습니다: ${to}`);
}

export function linkIn(text: string): string {
  const m = text.match(/https?:\/\/\S+/);
  if (!m) throw new Error("메일에 주소가 없습니다.");
  // 메일 주소의 호스트(BETTER_AUTH_URL)를 테스트 서버로 맞춘다.
  const url = new URL(m[0]);
  return `${BASE_URL}${url.pathname}${url.search}`;
}

/** API로 가입하고 DB에서 이메일 확인을 끝낸 회원을 만든다. */
export async function createMember(
  request: APIRequestContext,
  opts: { email?: string; alias?: string; role?: "member" | "admin" } = {},
) {
  const email = opts.email ?? uniqueEmail("member");
  const alias = opts.alias ?? uniqueAlias("회원");
  const res = await request.post(`${BASE_URL}/api/auth/sign-up/email`, {
    headers: { Origin: BASE_URL, "cf-connecting-ip": fakeIp() },
    data: { email, password: PASSWORD, name: alias },
  });
  expect(res.ok(), await res.text()).toBe(true);
  await sql(`update "user" set email_verified = true, role = $2 where email = $1`, [email, opts.role ?? "member"]);
  const [{ id }] = await sql<{ id: string }>(`select id from "user" where email = $1`, [email]);
  return { id, email, alias };
}

/** 이 페이지(브라우저 컨텍스트)를 해당 회원으로 로그인시킨다. */
export async function loginAs(page: Page, email: string) {
  const res = await page.request.post(`${BASE_URL}/api/auth/sign-in/email`, {
    headers: { Origin: BASE_URL, "cf-connecting-ip": fakeIp() },
    data: { email, password: PASSWORD },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

/** /verify 화면에서 재직증명서를 낸다. */
export async function submitVerification(page: Page, position = "교사", file: Buffer = PDF) {
  await page.goto("/verify");
  await page.getByLabel("직위").selectOption({ label: position });
  await page.getByLabel(/재직증명서 \(PDF/).setInputFiles({ name: "certificate.pdf", mimeType: "application/pdf", buffer: file });
  await page.getByLabel(/재직증명서를 제출하고/).check();
  await page.getByLabel("주민등록번호 뒷자리를 가렸어요. (필수)").check();
  await page.getByRole("button", { name: "인증 신청하기" }).click();
}

export function verificationFiles(): string[] {
  const dir = path.join(E2E_STORAGE_DIR, "verification");
  return existsSync(dir) ? readdirSync(dir) : [];
}
