import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { todayInKorea } from "../src/lib/account-rules";
import { makeCertificatePdf, type CertificateFields } from "../src/lib/test-fixtures/certificate-pdf";
import { BASE_URL, E2E_EMAIL_DOMAIN, E2E_STORAGE_DIR } from "./constants";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export const PASSWORD = "e2e-password-123";
let certSeq = 0;
/**
 * 자동 심사를 통과하는 가짜 재직증명서. 신청마다 문서확인번호가 달라 '다른 계정이 쓴 문서'로 걸리지 않는다.
 * 테스트 DB의 샘플 학교 '다솜중학교'(김천시)를 소속으로 쓴다.
 */
export async function certificate(fields: CertificateFields = {}): Promise<Buffer> {
  certSeq++;
  const n = `${process.pid}${Date.now()}${certSeq}`.slice(-12);
  const [y, m, d] = todayInKorea().split("-").map(Number);
  return makeCertificatePdf({
    school: "다솜중학교",
    issuedOn: `${y}년 ${m}월 ${d}일`,
    confirmationNumber: `${n.slice(0, 4)}-${n.slice(4, 8)}-${n.slice(8, 12)}-0001`,
    ...fields,
  });
}

/** 기간제 재직 기간(다음 해 2월 말까지) */
export function fixedTermPeriod() {
  const y = Number(todayInKorea().slice(0, 4));
  return { position: "교사(기간제)", period: `${y}. 3. 1. ~ ${y + 1}. 2. 28.`, end: `${y + 1}-02-28` };
}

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
        .filter((f) => f.endsWith(".json"))
        .flatMap((f) => {
          // 서버가 아직 쓰는 중인 파일은 건너뛰고 다음에 다시 읽는다.
          try {
            return [JSON.parse(readFileSync(path.join(dir, f), "utf8")) as { to: string; subject: string; text: string }];
          } catch {
            return [];
          }
        })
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
export async function submitVerification(page: Page, position = "교사", file?: Buffer) {
  file ??= await certificate();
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

/** 교원 인증까지 마친 회원(게시판을 쓸 수 있음). */
export async function createVerifiedMember(request: APIRequestContext, region = "gumi") {
  const m = await createMember(request, { alias: uniqueAlias("교원") });
  await sql(
    `insert into teacher_credentials (user_id, status, position_category, region, verified_at)
     values ($1, 'approved', 'teacher', $2, now())`,
    [m.id, region],
  );
  return m;
}
