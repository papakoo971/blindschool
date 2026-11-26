// 연습용 가짜 재직증명서 PDF를 만든다. 자동 심사를 통과하는 형식이라, 연습 사이트에서
// 신청 → 운영자 진위확인 → 승인·반려 흐름을 끝까지 시험할 수 있다.
// 실제 문서가 아니므로 운영 사이트에서는 쓰지 않는다(정부24 진위확인에서 걸린다).
//
// 사용법: npm run sample:certificate                          (교사, 다솜중학교 → sample-certificate.pdf)
//         npm run sample:certificate -- --position 교감 --school 한빛초등학교 --out 교감.pdf
//         npm run sample:certificate -- --fixed-term           (기간제, 다음 해 2월 말까지)
//         npm run sample:certificate -- --show-rrn             (주민번호 뒷자리 노출 → 자동 반려 확인용)
import { writeFileSync } from "node:fs";
import path from "node:path";
import { todayInKorea } from "../src/lib/account-rules";
import { makeCertificatePdf } from "../src/lib/test-fixtures/certificate-pdf";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const today = todayInKorea();
  const [y, m, d] = today.split("-").map(Number);
  const fixedTerm = process.argv.includes("--fixed-term");
  const rand = String(Date.now()).slice(-8);
  const bytes = await makeCertificatePdf({
    name: "연습용",
    school: arg("school") ?? "다솜중학교",
    position: fixedTerm ? "교사(기간제)" : (arg("position") ?? "교사"),
    period: fixedTerm ? `${y}. 3. 1. ~ ${y + 1}. 2. 28.` : "2020. 3. 1. ~ 현재",
    rrn: process.argv.includes("--show-rrn") ? "800101-1234567" : "800101-*******",
    issuedOn: `${y}년 ${m}월 ${d}일`,
    confirmationNumber: `0000-${rand.slice(0, 4)}-${rand.slice(4, 8)}-0000`,
    extraLines: ["[연습용] 가짜 문서입니다. 실제 재직증명서가 아닙니다."],
  });
  const out = path.resolve(arg("out") ?? "sample-certificate.pdf");
  writeFileSync(out, bytes);
  console.log(`연습용 재직증명서를 만들었어요: ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
