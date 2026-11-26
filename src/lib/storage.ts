import path from "node:path";

/** 로컬 저장소 위치. 웹으로 직접 제공하지 않는 폴더여야 한다(public/ 금지). */
export function storageDir(): string {
  // 실행할 때 정해지는 경로라 빌드 추적에서 뺀다(빼지 않으면 프로젝트 전체가 배포물에 들어간다).
  const dir = path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || "./storage");
  const publicDir = path.resolve(/*turbopackIgnore: true*/ "./public");
  if (dir === publicDir || dir.startsWith(publicDir + path.sep)) {
    throw new Error("STORAGE_DIR을 public/ 아래에 둘 수 없습니다.");
  }
  return dir;
}
