import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // tsconfig는 next 용이라 jsx: "preserve" 다. 테스트에서도 .tsx 컴포넌트를 그려 볼 수 있게
  // JSX 변환을 켠다(내비 출구 링크처럼 실제 렌더 결과를 확인해야 하는 경우).
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    // 워커 쪽에서는 메일 신청·확인 즉시 발송 DB 테스트만 돌린다(나머지 워커 테스트는 아직 이 설정에 올리지 않았다)
    include: [
      "src/**/*.test.ts",
      "src/**/*.test.tsx",
      "workers/cron-ingest/src/adsb.test.ts",
      "workers/cron-ingest/src/convergenceRecorder.test.ts",
      "workers/cron-ingest/src/adsbDiagnostics.test.ts",
      "workers/cron-ingest/src/adsbMilRapid.test.ts",
      "workers/cron-ingest/src/ais.hubs.test.ts",
      "workers/cron-ingest/src/aisAreas.test.ts",
      "workers/cron-ingest/src/openwatersAis.test.ts",
      "workers/cron-ingest/src/emailDeepReportDb.test.ts",
      "workers/cron-ingest/src/emailDeepReportWeekly.test.ts",
      "workers/cron-ingest/src/emailConfirmWelcome.test.ts",
      "workers/cron-ingest/src/emailEarlyBird.test.ts",
      "workers/cron-ingest/src/issueCollect.test.ts",
      "workers/cron-ingest/src/newsWarm.test.ts",
      "workers/cron-ingest/src/fcm.test.ts",
      "workers/cron-ingest/src/conditionalAlerts.test.ts",
      "workers/cron-ingest/src/starAlerts.test.ts",
      "workers/cron-ingest/src/retroactiveFollowups.test.ts",
      "workers/cron-ingest/src/leadTimeRecord.test.ts",
      "workers/cron-ingest/src/baselineRollup.test.ts",
      "workers/cron-ingest/src/telegramChannels.test.ts",
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
