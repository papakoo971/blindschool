"use client";
import { createAuthClient } from "better-auth/react";

// 같은 주소에서 동작하므로 baseURL을 주지 않는다(/api/auth).
export const authClient = createAuthClient();

/** Better Auth 오류를 사용자에게 보여줄 한국어 문장으로 바꾼다. */
export function authErrorMessage(error: { code?: string; message?: string; status?: number } | null): string {
  if (!error) return "";
  if (error.status === 429) return "요청이 너무 많아요. 잠시 후 다시 시도해 주세요.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "이메일 또는 비밀번호가 맞지 않아요.";
    case "EMAIL_NOT_VERIFIED":
      return "이메일 확인을 아직 마치지 않았어요. 받은 메일의 주소를 열어 주세요. 확인 메일을 다시 보냈어요.";
    case "PASSWORD_TOO_SHORT":
      return "비밀번호가 너무 짧아요.";
    case "PASSWORD_TOO_LONG":
      return "비밀번호가 너무 길어요.";
    case "INVALID_EMAIL":
      return "이메일 주소 형식을 확인해 주세요.";
    case "INVALID_TOKEN":
      return "주소가 만료되었거나 이미 사용되었어요. 다시 요청해 주세요.";
    case "ACCOUNT_SUSPENDED":
    case "INVALID_ALIAS":
    case "ALIAS_TAKEN":
      return error.message ?? "요청을 처리하지 못했어요.";
    case "MISSING_RESPONSE":
    case "VERIFICATION_FAILED":
      return "자동 가입 방지 확인을 마쳐 주세요.";
    default:
      return "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
}
