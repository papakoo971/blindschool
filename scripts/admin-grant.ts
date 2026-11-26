// 운영자 권한을 주거나 거둔다. 서버에서 직접 실행한다(웹 화면으로는 바꿀 수 없다).
// 운영자는 1명만 둔다(2026-11-26 결정). 이미 운영자가 있으면 --replace로만 바꿀 수 있다.
// 사용법: npm run admin:grant -- 이메일              (운영자 지정)
//         npm run admin:grant -- 이메일 --replace    (기존 운영자를 일반 회원으로 내리고 교체)
//         npm run admin:grant -- 이메일 --revoke     (권한 거두기)
//         뒤에 --test를 붙이면 테스트 DB
import { and, eq, ne } from "drizzle-orm";
import { user } from "../src/db/tables";
import { recordAudit } from "../src/lib/teacher-verification";
import { openScriptDb } from "./lib/script-db";

async function main() {
  const email = process.argv.slice(2).find((a) => !a.startsWith("--"))?.toLowerCase();
  const revoke = process.argv.includes("--revoke");
  const replace = process.argv.includes("--replace");
  if (!email) {
    console.error("사용법: npm run admin:grant -- 이메일 [--replace | --revoke]");
    process.exitCode = 1;
    return;
  }
  const { db, dbName, close } = openScriptDb();
  try {
    const [target] = await db
      .select({ id: user.id, emailVerified: user.emailVerified })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);
    if (!target) {
      console.error(`[${dbName}] 가입된 이메일이 아닙니다: ${email}`);
      process.exitCode = 1;
      return;
    }

    if (revoke) {
      await db.update(user).set({ role: "member" }).where(eq(user.id, target.id));
      await recordAudit(db, { actorId: null, action: "admin.revoked", targetType: "user", targetId: target.id, reason: "서버 스크립트" });
      console.log(`[${dbName}] ${email} → member`);
      return;
    }

    const others = await db
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(and(eq(user.role, "admin"), ne(user.id, target.id)));
    if (others.length > 0 && !replace) {
      console.error(
        `[${dbName}] 운영자는 1명만 둘 수 있어요. 지금 운영자: ${others.map((o) => o.email).join(", ")}\n` +
          "교체하려면 --replace를 붙여 다시 실행하세요.",
      );
      process.exitCode = 1;
      return;
    }

    await db.transaction(async (tx) => {
      for (const o of others) {
        await tx.update(user).set({ role: "member" }).where(eq(user.id, o.id));
        await recordAudit(tx, { actorId: null, action: "admin.revoked", targetType: "user", targetId: o.id, reason: "운영자 교체" });
      }
      await tx.update(user).set({ role: "admin" }).where(eq(user.id, target.id));
      await recordAudit(tx, { actorId: null, action: "admin.granted", targetType: "user", targetId: target.id, reason: "서버 스크립트" });
    });
    if (others.length > 0) console.log(`[${dbName}] 기존 운영자 ${others.map((o) => o.email).join(", ")} → member`);
    console.log(`[${dbName}] ${email} → admin`);
    if (!target.emailVerified) console.warn("이메일 확인을 아직 마치지 않은 계정이라 로그인할 수 없어요.");
  } finally {
    await close();
  }
}

main();
