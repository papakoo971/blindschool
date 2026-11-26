// 빌드 전에 .next를 지운다.
// 이 저장소가 OneDrive 폴더 안에 있으면 OneDrive가 .next 안의 폴더를 읽기 전용 동기화 항목으로 바꿔,
// Next 빌드가 이전 결과를 지우지 못하고 EPERM으로 실패한다. Windows의 rmdir은 이런 항목도 지운다.
// 다른 운영체제(서버의 Ubuntu)에서는 아무것도 하지 않는다.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

if (process.platform === "win32" && existsSync(".next")) {
  execFileSync("cmd", ["/c", "attrib", "-R", "/S", "/D", ".next\\*"], { stdio: "ignore" });
  execFileSync("cmd", ["/c", "rmdir", "/S", "/Q", ".next"], { stdio: "inherit" });
}
