// 운영자만 재직증명서를 연다. 열 때마다 기록을 남긴다.
import { db } from "@/db";
import { getViewer } from "@/lib/access";
import { getRequestForReview, recordAudit } from "@/lib/teacher-verification";
import { readVerificationFile } from "@/lib/verification-file";

const SAFE_HEADERS = {
  "Cache-Control": "no-store, private",
  "X-Content-Type-Options": "nosniff",
  // CSP sandbox를 걸면 크롬 PDF 뷰어가 문서를 보여주지 않아 쓰지 않는다.
  // 형식을 application/pdf로 못 박아(nosniff) 브라우저가 HTML로 해석하지 못하게 한다.
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
};

function notFound() {
  return new Response("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

export async function GET(_request: Request, ctx: RouteContext<"/admin/verifications/[id]/file">) {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "admin") return notFound();
  const { id } = await ctx.params;
  if (!/^\d{1,9}$/.test(id)) return notFound();
  const request = await getRequestForReview(db, Number(id));
  if (!request || request.status !== "pending" || !request.fileKey) return notFound();

  let bytes: Buffer;
  try {
    bytes = await readVerificationFile(request.fileKey);
  } catch (error) {
    console.error("재직증명서 읽기 실패:", error instanceof Error ? error.message : error);
    return new Response("파일을 열 수 없어요.", { status: 500, headers: { "Cache-Control": "no-store" } });
  }
  await recordAudit(db, {
    actorId: viewer.id,
    action: "verification.file_viewed",
    targetType: "verification_request",
    targetId: String(request.id),
  });
  return new Response(new Uint8Array(bytes), {
    headers: {
      ...SAFE_HEADERS,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="verification-${request.id}.pdf"`,
      "Content-Length": String(bytes.length),
    },
  });
}
