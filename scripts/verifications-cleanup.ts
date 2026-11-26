// 매일 돌리는 정리 작업(서버에서는 systemd 타이머).
// 1) 30일 넘게 결정되지 않은 인증 신청 만료 + 파일 삭제
// 2) 종료일이 지난 기간제 자격 만료
// 3) 어떤 검토 중 신청도 가리키지 않는 파일 삭제(1시간 이상 지난 파일만)
// 4) 만료 14일 전 안내 메일(회원마다 한 번)
// 사용법: npm run verifications:cleanup [-- --test]
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { storageDir } from "../src/lib/storage";
import { expiryNoticeMail, sendMail } from "../src/lib/mail";
import { SITE_NAME } from "../src/lib/site";
import { expireStale, sendExpiryNotices, sweepOrphanFiles } from "../src/lib/teacher-verification";
import { openScriptDb } from "./lib/script-db";

const MIN_AGE_MS = 60 * 60 * 1000;

async function oldFiles(): Promise<string[]> {
  const dir = path.join(storageDir(), "verification");
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const now = Date.now();
  const result: string[] = [];
  for (const name of names) {
    if (!/^[a-f0-9]{32}\.bin$/.test(name)) continue;
    const s = await stat(path.join(dir, name));
    if (now - s.mtimeMs >= MIN_AGE_MS) result.push(name);
  }
  return result;
}

async function main() {
  const { db, dbName, close } = openScriptDb();
  try {
    const expired = await expireStale(db);
    const orphans = await sweepOrphanFiles(db, oldFiles);
    const notices = await sendExpiryNotices(db, (to, expiresOn) => sendMail(expiryNoticeMail(to, expiresOn, SITE_NAME)));
    console.log(
      `[${dbName}] 만료된 신청 ${expired.expiredRequests}건, 만료된 자격 ${expired.expiredCredentials}건, 남은 파일 삭제 ${orphans}건, 만료 안내 ${notices}건`,
    );
  } finally {
    await close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
