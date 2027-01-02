
import { appendFileSync } from "node:fs";
import { isNonRuntimeFile } from "./vercel-ignore-build.mjs";

export function buildDeployContext({ head, base, files, verdict, force = false, event = "local", now = new Date() }) {
  const changes = Array.isArray(files)
    ? { total: 0, api: 0, frontend: 0, workers: 0, nonRuntime: 0, other: 0 }
    : null;
  if (changes) {
    for (const file of files.filter(Boolean)) {
      changes.total++;
      if (isNonRuntimeFile(file)) changes.nonRuntime++;
      else if (file.startsWith("src/app/api/")) changes.api++;
      else if (file.startsWith("src/") || file.startsWith("public/")) changes.frontend++;
      else if (file.startsWith("workers/")) changes.workers++;
      else changes.other++;
    }
  }
  return {
    checkedAt: now.toISOString(),
    event,
    head,
    previousDeploymentMarker: base || null,
    forced: Boolean(force),
    deployRequested: verdict.deploy,
    advanceMarkerRequested: verdict.advance,
    reason: verdict.reason,
    changes,
    vercelUsage: null,
  };
}

function cell(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\|/g, "&#124;").replace(/[\r\n]+/g, " ");
}

export function recordDeployContext(context, env = process.env) {
  try {
    console.log("[hourly-deploy-context] " + JSON.stringify(context));
    if (!env.GITHUB_STEP_SUMMARY) return;
    const c = context.changes;
    const lines = [
      "### Vercel 배포 판단 기록",
      "",
      "| 항목 | 값 |",
      "| --- | --- |",
      "| 확인 시각 | " + new Date(context.checkedAt).toLocaleString("sv-SE", { timeZone: "Asia/Seoul" }) + " KST |",
      "| 실행 | " + cell(context.event) + " |",
      "| 현재 커밋 | " + cell(context.head) + " |",
      "| 이전 배포 표시 | " + cell(context.previousDeploymentMarker || "없음") + " |",
      "| 배포 여부 | " + (context.deployRequested ? "배포 요청" : "배포 안 함") + (context.forced ? " (강제)" : "") + " |",
      "| 판단 이유 | " + cell(context.reason) + " |",
      "| 변경 파일 | " + (c ? "전체 " + c.total + ", API " + c.api + ", 기타 앱 " + c.frontend + ", 워커 " + c.workers + ", 문서·테스트 등 " + c.nonRuntime + ", 그 밖 " + c.other : "확인 불가") + " |",
      "| Vercel 사용량 | 이 작업에서는 수집하지 않음. Vercel Usage에서 확인 |",
      "",
      "배포 전 판단 기록이며 배포 완료 여부는 나타내지 않습니다.",
      "",
    ];
    appendFileSync(env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
  } catch (error) {
    console.warn("[hourly-deploy-context] 기록 실패: " + (error instanceof Error ? error.message : String(error)));
  }
}
