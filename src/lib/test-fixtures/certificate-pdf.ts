// 테스트용 가짜 재직증명서 PDF를 만든다(개발 의존성만 쓴다. 운영 코드에서 import 금지).
// 한글은 나눔고딕(OFL, 한글 글자만 담긴 파일), 숫자·기호는 PDF 기본 글꼴로 나눠 그린다.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

export type CertificateFields = {
  name?: string;
  rrn?: string; // 주민등록번호 표시 그대로(예: 800101-*******)
  school?: string;
  position?: string;
  period?: string;
  confirmationNumber?: string;
  issuedOn?: string; // 예: 2026년 11월 20일
  issuer?: string;
  extraLines?: string[];
};

export type FixtureOptions = {
  producer?: string;
  creator?: string;
  // 발급 뒤 고친 것처럼 증분 저장을 한 번 더 붙인다.
  incrementalEdit?: boolean;
  // 글자 없이 빈 페이지만(스캔 이미지 PDF 흉내)
  noText?: boolean;
};

const HANGUL = /[ㄱ-ㆎ가-힣]/;

// 글꼴을 한 번만 해석해 재사용한다. fontkit이 읽은 글자 모양을 기억해 문서마다 다시 읽지 않는다(약 6배 빠름).
const KOREAN_FONT_PATH = resolveKoreanFont();

// 실행한 폴더, 그다음 실행 중인 스크립트(또는 테스트 도구)의 위치에서 글꼴 패키지를 찾는다.
// 그래서 프로젝트 밖 폴더에서 스크립트를 실행해도 찾는다. Playwright가 이 파일을 CommonJS로 바꾸므로 import.meta는 쓰지 않는다.
function resolveKoreanFont(): string {
  const spec = "@fontsource/nanum-gothic/files/nanum-gothic-korean-400-normal.woff";
  const bases = [path.join(process.cwd(), "_"), process.argv[1]].filter((b): b is string => !!b);
  for (const base of bases) {
    try {
      return createRequire(path.resolve(base)).resolve(spec);
    } catch {
      // 다음 위치에서 찾는다.
    }
  }
  throw new Error("나눔고딕 글꼴(@fontsource/nanum-gothic)을 찾지 못했어요. npm install을 확인하세요.");
}
let koreanFontBytes: Buffer | null = null;
let parsedKoreanFont: ReturnType<typeof fontkit.create> | null = null;
const cachedFontkit = {
  create(data: Uint8Array) {
    if (koreanFontBytes && Buffer.from(data).equals(koreanFontBytes)) {
      parsedKoreanFont ??= fontkit.create(data);
      return parsedKoreanFont;
    }
    return fontkit.create(data);
  },
};

function drawMixed(page: PDFPage, text: string, x: number, y: number, ko: PDFFont, latin: PDFFont, size = 13) {
  let cx = x;
  // 한글/그 밖의 글자 덩어리로 나눠 각각의 글꼴로 그린다.
  for (const run of text.match(/[ㄱ-ㆎ가-힣]+|[^ㄱ-ㆎ가-힣]+/g) ?? []) {
    const font = HANGUL.test(run) ? ko : latin;
    page.drawText(run, { x: cx, y, size, font });
    cx += font.widthOfTextAtSize(run, size);
  }
}

export async function makeCertificatePdf(fields: CertificateFields = {}, opts: FixtureOptions = {}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(cachedFontkit as unknown as typeof fontkit);
  doc.setProducer(opts.producer ?? "NEIS Report Server");
  doc.setCreator(opts.creator ?? "NEIS");
  const page = doc.addPage([595, 842]);
  if (!opts.noText) {
    koreanFontBytes ??= readFileSync(KOREAN_FONT_PATH);
    const ko = await doc.embedFont(koreanFontBytes, { subset: true });
    const latin = await doc.embedFont(StandardFonts.Helvetica);
    const lines = [
      "재 직 증 명 서",
      `성명: ${fields.name ?? "홍길동"}`,
      `주민등록번호: ${fields.rrn ?? "800101-*******"}`,
      `소속: ${fields.school ?? "한빛초등학교"}`,
      `직위: ${fields.position ?? "교사"}`,
      `재직기간: ${fields.period ?? "2020. 3. 1. ~ 현재"}`,
      ...(fields.extraLines ?? []),
      "위와 같이 재직하고 있음을 증명합니다.",
      `발급일: ${fields.issuedOn ?? "2026년 11월 20일"}`,
      `문서확인번호: ${fields.confirmationNumber ?? "1234-5678-9012-3456"}`,
      fields.issuer ?? "경상북도교육감",
    ];
    lines.forEach((t, i) => drawMixed(page, t, 60, 760 - i * 32, ko, latin));
  }
  // 증분 저장을 흉내 내려면 고전 xref 표와 trailer가 있어야 하므로 객체 스트림을 끈다.
  const bytes = Buffer.from(await doc.save({ useObjectStreams: false }));
  if (!opts.incrementalEdit) return bytes;
  return appendIncrementalUpdate(bytes);
}

/**
 * 편집기의 '빠른 저장'처럼 원본 뒤에 새 객체·xref·trailer·%%EOF를 덧붙인다.
 * 규칙에 맞게 /Prev로 이전 xref를 가리켜 pdfjs가 정상적으로 연다.
 */
function appendIncrementalUpdate(orig: Buffer): Buffer {
  const src = orig.toString("latin1");
  const prevXref = Number([...src.matchAll(/startxref\s+(\d+)/g)].at(-1)?.[1]);
  const size = Number(src.match(/\/Size\s+(\d+)/)?.[1]);
  const root = src.match(/\/Root\s+(\d+\s+\d+\s+R)/)?.[1];
  if (!Number.isFinite(prevXref) || !Number.isFinite(size) || !root) throw new Error("trailer를 찾지 못했습니다.");
  const objOffset = orig.length + 1;
  const body = `\n${size} 0 obj\n<< /Producer (Edited) >>\nendobj\n`;
  const xrefOffset = orig.length + body.length;
  const xref =
    `xref\n${size} 1\n${String(objOffset).padStart(10, "0")} 00000 n \n` +
    `trailer\n<< /Size ${size + 1} /Root ${root} /Prev ${prevXref} >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.concat([orig, Buffer.from(body + xref, "latin1")]);
}
