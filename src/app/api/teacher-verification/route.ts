// 재직증명서 업로드. 서버 액션 기본 크기 제한(1MB)을 전체에 올리지 않으려고 따로 둔다.
import { NextResponse } from "next/server";
import { db } from "@/db";
import { getViewer } from "@/lib/access";
import { isClaimedPosition } from "@/lib/teacher-verification-rules";
import { VerificationError, submitVerificationRequest } from "@/lib/teacher-verification";
import { MAX_FILE_BYTES } from "@/lib/verification-file";

// multipart 머리말 여유분을 더한 요청 한도.
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 64 * 1024;

function fail(status: number, message: string) {
  return NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? "NaN");
  if (!Number.isFinite(length) || length > MAX_REQUEST_BYTES) {
    return fail(413, "파일이 5MB보다 커요. 더 작은 PDF로 저장해 주세요.");
  }

  const viewer = await getViewer();
  if (!viewer) return fail(401, "로그인이 필요해요.");
  if (viewer.teacher.status === "approved") return fail(409, "이미 교원 인증을 마쳤어요.");
  if (viewer.teacher.status === "pending") return fail(409, "이미 검토 중인 신청이 있어요. 결과를 기다려 주세요.");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, "요청을 읽지 못했어요. 다시 시도해 주세요.");
  }
  const position = form.get("position");
  const file = form.get("file");
  if (!isClaimedPosition(position)) return fail(400, "직위를 골라 주세요.");
  if (!(file instanceof File)) return fail(400, "재직증명서 PDF를 골라 주세요.");
  if (form.get("agreeSubmit") !== "on" || form.get("agreeMasked") !== "on") {
    return fail(400, "두 가지 확인에 모두 체크해 주세요.");
  }
  if (file.size > MAX_FILE_BYTES) return fail(413, "파일이 5MB보다 커요. 더 작은 PDF로 저장해 주세요.");

  let result: Awaited<ReturnType<typeof submitVerificationRequest>>;
  try {
    result = await submitVerificationRequest(db, {
      userId: viewer.id,
      claimedPosition: position,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
  } catch (error) {
    if (error instanceof VerificationError) {
      return fail(error.code === "ALREADY_PENDING" ? 409 : 400, error.message);
    }
    console.error("재직증명서 저장 실패:", error instanceof Error ? error.message : error);
    return fail(500, "신청을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
  }
  return NextResponse.json(
    { ok: true, outcome: result.outcome, message: result.outcome === "auto_reject" ? result.rejectReason : undefined },
    { headers: { "Cache-Control": "no-store" } },
  );
}
