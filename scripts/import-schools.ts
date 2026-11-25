// 나이스 학교기본정보에서 경상북도교육청 학교를 가져와 파일럿 4개 시군만 반영한다.
// 사용법: npm run schools:import            (개발 DB)
//         npm run schools:import -- --test  (테스트 DB)
//         npm run schools:import -- --dry-run (DB에 쓰지 않고 건수만 확인)
import {
  GYEONGBUK_OFFICE_CODE,
  NEIS_BASE_URL,
  mapNeisRow,
  parseNeisPage,
  type NeisSchoolRow,
} from "../src/lib/neis";
import { applySchoolImport, recordImportFailure } from "../src/lib/school-import";
import { openScriptDb } from "./lib/script-db";

const PAGE_SIZE = 1000;
const MAX_PAGES = 20;

async function fetchAllRows(apiKey: string): Promise<NeisSchoolRow[]> {
  const rows: NeisSchoolRow[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = new URL(NEIS_BASE_URL);
    url.search = new URLSearchParams({
      KEY: apiKey,
      Type: "json",
      pIndex: String(page),
      pSize: String(PAGE_SIZE),
      ATPT_OFCDC_SC_CODE: GYEONGBUK_OFFICE_CODE,
    }).toString();
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`나이스 요청 실패: HTTP ${res.status}`);
    const { total, rows: pageRows } = parseNeisPage(await res.json());
    rows.push(...pageRows);
    if (rows.length >= total || pageRows.length < PAGE_SIZE) return rows;
  }
  throw new Error(`쪽 수가 ${MAX_PAGES}를 넘었습니다. 응답을 확인하세요.`);
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  // openScriptDb가 .env.local을 읽으므로 키는 그 뒤에 꺼낸다.
  const { db, dbName, close } = openScriptDb();
  const apiKey = process.env.NEIS_API_KEY;
  const startedAt = new Date();
  try {
    if (!apiKey) throw new Error("NEIS_API_KEY가 없습니다. .env.local에 넣어 주세요.");
    const raw = await fetchAllRows(apiKey);
    const mapped = raw.map(mapNeisRow).filter((r) => r !== null);
    const officeCodes = new Set(raw.map((r) => r.ATPT_OFCDC_SC_CODE));
    console.log(
      `경북 학교 ${raw.length}건 중 파일럿 4개 시군 ${mapped.length}건 (교육청 코드: ${[...officeCodes].join(", ")})`,
    );
    if (dryRun) return;
    const result = await applySchoolImport(db, GYEONGBUK_OFFICE_CODE, mapped);
    console.log(`[${dbName}] ${result.status}: ${result.message}`);
    if (result.status === "held") process.exitCode = 2;
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    if (!dryRun) await recordImportFailure(db, GYEONGBUK_OFFICE_CODE, startedAt, err);
    process.exitCode = 1;
  } finally {
    await close();
  }
}

main();
