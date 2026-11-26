// 운영자 권한을 주거나 거둔다. 서버에서 직접 실행한다(웹 화면으로는 바꿀 수 없다).
// 사용법: npm run admin:grant -- 이메일            (권한 주기)
//         npm run admin:grant -- 이메일 --revoke   (권한 거두기)
//         뒤에 --test를 붙이면 테스트 DB
import { eq } from "drizzle-orm";
import { user } from "../src/db/tables";
import { recordAudit } from "../src/lib/teacher-verification";
import { openScriptDb } from "./lib/script-db";

async function main() {
  const email = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const revoke = process.argv.includes("--revoke");
  if (!email) {
    console.error("사용법: npm run admin:grant -- 이메일 [--revoke]");
    process.exitCode = 1;
    return;
  }
  const { db, dbName, close } = openScriptDb();
  try {
    const role = revoke ? "member" : "admin";
    const rows = await db
      .update(user)
      .set({ role })
      .where(eq(user.email, email.toLowerCase()))
      .returning({ id: user.id, emailVerified: user.emailVerified });
    if (rows.length === 0) {
      console.error(`[${dbName}] 가입된 이메일이 아닙니다: ${email}`);
      process.exitCode = 1;
      return;
    }
    await recordAudit(db, {
      actorId: null,
      action: revoke ? "admin.revoked" : "admin.granted",
      targetType: "user",
      targetId: rows[0].id,
      reason: "서버 스크립트",
    });
    console.log(`[${dbName}] ${email} → ${role}`);
    if (!rows[0].emailVerified) console.warn("이메일 확인을 아직 마치지 않은 계정이라 로그인할 수 없어요.");
  } finally {
    await close();
  }
}

main();
