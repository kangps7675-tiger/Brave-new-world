import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // tsconfig는 next 용이라 jsx: "preserve" 다. 테스트에서도 .tsx 컴포넌트를 그려 볼 수 있게
  // JSX 변환을 켠다(내비 출구 링크처럼 실제 렌더 결과를 확인해야 하는 경우).
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    include: [
      "src/**/*.test.ts",
      "src/**/*.test.tsx",
      "workers/cron-ingest/**/*.test.ts",
      "workers/cron-ingest/**/*.test.tsx",
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
