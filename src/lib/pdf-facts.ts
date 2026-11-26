// 재직증명서 PDF에서 글자와 메타데이터, 위조 의심 신호를 읽는다.
// 믿을 수 없는 파일이므로: 글자·메타데이터만 읽고(렌더링·스크립트 실행 없음), 최대 5쪽, 10초 제한.
// next.config.ts의 serverExternalPackages에 pdfjs-dist를 넣어 번들하지 않고 그대로 불러온다.
import path from "node:path";

export const MAX_PAGES = 5;
const TIMEOUT_MS = 10_000;

export type PdfFacts = {
  text: string; // 줄바꿈 유지, 연속 공백은 하나로
  pageCount: number;
  producer: string | null;
  creator: string | null;
  creationDate: string | null;
  modDate: string | null;
  // 파일 끝 표시(%%EOF) 수. 2 이상이면 저장 뒤 덧붙여 고친(증분 저장) 흔적.
  eofCount: number;
  // 전자서명(/ByteRange) 흔적
  hasSignature: boolean;
};

function countOccurrences(haystack: Buffer, needle: string): number {
  const n = Buffer.from(needle, "latin1");
  let count = 0;
  let i = haystack.indexOf(n);
  while (i !== -1) {
    count++;
    i = haystack.indexOf(n, i + n.length);
  }
  return count;
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("PDF를 읽는 데 시간이 너무 오래 걸렸습니다.")), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function extractPdfFacts(bytes: Uint8Array): Promise<PdfFacts> {
  const raw = Buffer.from(bytes);
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const root = path.join(/*turbopackIgnore: true*/ process.cwd(), "node_modules", "pdfjs-dist");
  const task = pdfjs.getDocument({
    // pdfjs가 버퍼를 넘겨받아 비우므로 복사본을 준다.
    data: new Uint8Array(raw),
    cMapUrl: `${root}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${root}/standard_fonts/`,
    // pdfjs 5에는 eval로 글꼴을 그리는 경로가 없다(CVE-2024-4367 수정 이후 제거). 별도 옵션 불필요.
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: false,
  });
  try {
    const pdf = await withTimeout(task.promise, TIMEOUT_MS);
    const pages = Math.min(pdf.numPages, MAX_PAGES);
    const parts: string[] = [];
    for (let i = 1; i <= pages; i++) {
      const page = await withTimeout(pdf.getPage(i), TIMEOUT_MS);
      const content = await withTimeout(page.getTextContent(), TIMEOUT_MS);
      for (const item of content.items) {
        if ("str" in item) parts.push(item.str + (item.hasEOL ? "\n" : " "));
      }
      parts.push("\n");
    }
    const meta = await withTimeout(pdf.getMetadata(), TIMEOUT_MS).catch(() => null);
    const info = (meta?.info ?? {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
    return {
      text: parts.join("").replace(/[ \t ]+/g, " ").replace(/ ?\n ?/g, "\n").trim(),
      pageCount: pdf.numPages,
      producer: str(info.Producer),
      creator: str(info.Creator),
      creationDate: str(info.CreationDate),
      modDate: str(info.ModDate),
      eofCount: countOccurrences(raw, "%%EOF"),
      hasSignature: raw.includes(Buffer.from("/ByteRange", "latin1")),
    };
  } finally {
    await task.destroy().catch(() => undefined);
  }
}
