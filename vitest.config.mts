import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    environment: "node",
    // DB 통합 테스트가 같은 테스트 DB를 쓰므로 파일을 차례로 돈다.
    fileParallelism: false,
    // PDF 생성·읽기 테스트가 몇 초 걸린다.
    testTimeout: 20_000,
  },
});
