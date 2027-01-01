/**
 * 승격 관문 — 올리려는 dev 커밋(SHA)의 CI(ci.yml)가 성공했는지 확인한다.
 * 성공이 확인될 때만 allow. 진행 중이면 wait(다음 정시에 다시), 나머지는 전부 막는다(fail-closed).
 * 의존성 설치 없이 node 기본 기능만 쓴다.
 */
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function decidePromotion(runs, sha) {
  const mine = (runs ?? [])
    .filter((r) => r.head_sha === sha && r.event === "push" && r.head_branch === "dev")
    .sort((a, b) => b.run_number - a.run_number);
  const run = mine[0];
  if (!run) return { verdict: "block", reason: "이 커밋의 CI 실행 기록이 없습니다" };
  if (run.status !== "completed") return { verdict: "wait", reason: `CI가 아직 끝나지 않았습니다(${run.status})` };
  if (run.conclusion !== "success") return { verdict: "block", reason: `CI 결과가 ${run.conclusion} 입니다` };
  return { verdict: "allow", reason: "CI 성공" };
}

async function main() {
  const { GITHUB_REPOSITORY: repo, GH_TOKEN: token, GITHUB_OUTPUT: output, DEV_SHA: sha } = process.env;
  if (!repo || !token || !sha) throw new Error("GITHUB_REPOSITORY, GH_TOKEN, DEV_SHA 가 필요합니다");
  const url = `https://api.github.com/repos/${repo}/actions/workflows/ci.yml/runs?head_sha=${sha}&per_page=50`;
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`CI 결과 조회 실패: HTTP ${res.status}`);
  const { verdict, reason } = decidePromotion((await res.json()).workflow_runs, sha);
  if (output) appendFileSync(output, `verdict=${verdict}\n`);
  if (verdict === "block") throw new Error(`승격 차단: ${reason} (${sha})`);
  console.log(`${verdict === "wait" ? "::notice title=승격 대기::" : ""}${reason} (${sha})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(`::error title=승격 관문::${e.message}`);
    process.exit(1);
  });
}
