// 나이스 키 없이 개발·테스트하기 위한 샘플 학교 30건을 넣는다.
// 실제 학교와 무관한 개발용 자료이며 출처를 '샘플 자료(개발용)'로 표시한다.
// 사용법: npm run schools:seed            (개발 DB)
//         npm run schools:seed -- --test  (테스트 DB)
import { SAMPLE_OFFICE_CODE, sampleSchools } from "../src/lib/sample-schools";
import { applySchoolImport } from "../src/lib/school-import";
import { openScriptDb } from "./lib/script-db";

async function main() {
  const { db, dbName, close } = openScriptDb();
  try {
    const result = await applySchoolImport(db, SAMPLE_OFFICE_CODE, sampleSchools());
    console.log(`[${dbName}] ${result.status}: ${result.message}`);
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
