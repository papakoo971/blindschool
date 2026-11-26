import path from "node:path";

/** 로컬 저장소 위치. 웹으로 직접 제공하지 않는 폴더여야 한다(public/ 금지). */
export function storageDir(): string {
  const dir = path.resolve(process.env.STORAGE_DIR || "./storage");
  const publicDir = path.resolve("./public");
  if (dir === publicDir || dir.startsWith(publicDir + path.sep)) {
    throw new Error("STORAGE_DIR을 public/ 아래에 둘 수 없습니다.");
  }
  return dir;
}
