import "server-only";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { captcha } from "better-auth/plugins";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/tables";
import { checkAlias, PASSWORD_MAX, PASSWORD_MIN } from "@/lib/account-rules";
import { resetPasswordMail, sendMail, verificationMail } from "@/lib/mail";
import { SITE_NAME } from "@/lib/site";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name}이 설정되지 않았습니다. .env.local을 확인하세요.`);
  return value;
}

const isProduction = process.env.NODE_ENV === "production";
const isBuild = process.env.NEXT_PHASE === "phase-production-build";
const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;
// 운영 서버에서 자동 가입 방지를 빠뜨리지 않도록 막는다(빌드 단계는 제외).
// 로컬 E2E처럼 운영 빌드를 시험할 때만 ALLOW_NO_CAPTCHA=1로 끈다.
if (isProduction && !isBuild && !turnstileSecret && process.env.ALLOW_NO_CAPTCHA !== "1") {
  throw new Error("운영 환경에는 TURNSTILE_SECRET_KEY가 필요합니다.");
}

/** 별칭을 쓰는 다른 회원이 있는지(대소문자 무시). */
async function aliasTaken(alias: string, exceptUserId?: string): Promise<boolean> {
  const rows = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(sql`lower(${schema.user.name}) = lower(${alias})`)
    .limit(2);
  return rows.some((r) => r.id !== exceptUserId);
}

function badRequest(message: string, code: string): never {
  throw new APIError("BAD_REQUEST", { message, code });
}

const plugins: BetterAuthPlugin[] = [];
if (turnstileSecret) {
  plugins.push(
    captcha({
      provider: "cloudflare-turnstile",
      secretKey: turnstileSecret,
      endpoints: ["/sign-up/email", "/sign-in/email", "/request-password-reset", "/send-verification-email"],
    }),
  );
}
// nextCookies는 마지막이어야 한다.
plugins.push(nextCookies());

export const auth = betterAuth({
  appName: SITE_NAME,
  baseURL: requireEnv("BETTER_AUTH_URL"),
  secret: requireEnv("BETTER_AUTH_SECRET"),
  database: drizzleAdapter(db, { provider: "pg", schema }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      // 응답 시간으로 가입 여부를 짐작하지 못하게 기다리지 않는다.
      void sendMail(resetPasswordMail(user.email, url, SITE_NAME)).catch((e) =>
        console.error("비밀번호 재설정 메일 실패:", e instanceof Error ? e.message : e),
      );
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      void sendMail(verificationMail(user.email, url, SITE_NAME)).catch((e) =>
        console.error("확인 메일 실패:", e instanceof Error ? e.message : e),
      );
    },
  },

  user: {
    additionalFields: {
      role: { type: ["member", "admin"], required: false, defaultValue: "member", input: false },
      accountStatus: {
        type: ["active", "suspended"],
        required: false,
        defaultValue: "active",
        input: false,
      },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 14, // 14일
    updateAge: 60 * 60 * 24, // 하루에 한 번 연장
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60 * 10, max: 5 },
      "/request-password-reset": { window: 60 * 10, max: 3 },
      "/send-verification-email": { window: 60 * 10, max: 3 },
      "/reset-password": { window: 60 * 10, max: 5 },
    },
  },

  advanced: {
    // Cloudflare Tunnel 뒤에서는 실제 접속 IP가 이 헤더로 온다.
    ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] },
    useSecureCookies: isProduction && requireEnv("BETTER_AUTH_URL").startsWith("https://"),
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email") {
        const check = checkAlias(ctx.body?.name);
        if (!check.ok) badRequest(check.message, "INVALID_ALIAS");
        if (await aliasTaken(check.alias)) {
          badRequest("이미 다른 분이 쓰는 별칭이에요. 다른 별칭을 정해 주세요.", "ALIAS_TAKEN");
        }
        // 다듬은 별칭으로 저장한다.
        ctx.body.name = check.alias;
        return;
      }
      if (ctx.path === "/verify-email" && ctx.query) {
        // 이메일 확인을 마치면 다음 할 일인 교원 인증 화면으로 보낸다.
        // (확인 전 로그인 시도로 다시 보낸 메일은 이동 주소가 기본값 "/"다.)
        const target = ctx.query.callbackURL;
        if (!target || target === "/") ctx.query.callbackURL = "/verify";
        return;
      }
      if (ctx.path === "/update-user") {
        // 별칭 바꾸기는 P1에서 열지 않는다(작성 글의 일관성, 신원 추정 방지).
        if (ctx.body && "name" in ctx.body) badRequest("별칭은 바꿀 수 없어요.", "ALIAS_LOCKED");
        if (ctx.body && "image" in ctx.body) badRequest("프로필 사진은 쓰지 않아요.", "IMAGE_DISABLED");
      }
    }),
  },

  databaseHooks: {
    session: {
      create: {
        // 이용이 제한된 계정은 로그인 세션을 만들지 않는다.
        async before(session) {
          const [row] = await db
            .select({ status: schema.user.accountStatus })
            .from(schema.user)
            .where(eq(schema.user.id, session.userId))
            .limit(1);
          if (row?.status === "suspended") {
            throw new APIError("FORBIDDEN", {
              message: "이용이 제한된 계정이에요. 문의 페이지로 연락해 주세요.",
              code: "ACCOUNT_SUSPENDED",
            });
          }
        },
      },
    },
  },

  plugins,
});

export type Session = typeof auth.$Infer.Session;
