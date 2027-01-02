#!/usr/bin/env node
import { pathToFileURL } from "node:url";

const sleepDefault = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function deployAndConfirm({
  head,
  repository,
  token,
  hook,
  fetchImpl = fetch,
  sleep = sleepDefault,
  now = Date.now,
  timeoutMs = 20 * 60_000,
  intervalMs = 15_000,
  maxReadErrors = 3,
  log = console.log,
}) {
  if (!head || !/^[a-f0-9]{40}$/i.test(head)) throw new Error("배포할 커밋 SHA가 올바르지 않습니다");
  if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error("GitHub 저장소 정보가 없습니다");
  if (!token) throw new Error("GitHub 배포 상태를 읽을 토큰이 없습니다");
  if (!hook) throw new Error("VERCEL_PRODUCTION_DEPLOY_HOOK이 없습니다");

  async function github(path) {
    const res = await fetchImpl("https://api.github.com/repos/" + repository + path, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: "Bearer " + token,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error("GitHub 배포 상태 조회 실패: HTTP " + res.status);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error("GitHub 배포 상태 응답이 올바르지 않습니다");
    return data;
  }

  const query = "/deployments?" + new URLSearchParams({ sha: head, environment: "Production", per_page: "100" });
  const isMatch = (d) =>
    d && d.sha === head && String(d.environment || "").toLowerCase() === "production" &&
    d.creator?.login === "vercel[bot]";

  // 기존 성공 배포를 이번 배포로 착각하지 않도록 훅 호출 전에 기록한다.
  const before = new Set((await github(query)).filter(isMatch).map((d) => d.id));

  // 응답을 받지 못했더라도 배포가 시작됐을 수 있으므로 훅은 다시 호출하지 않는다.
  let response;
  try {
    response = await fetchImpl(hook, { method: "POST", signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new Error("Vercel 배포 훅 호출 실패 또는 응답 시간 초과");
  }
  if (!response.ok) throw new Error("Vercel 배포 훅 호출 실패: HTTP " + response.status);
  log("Vercel 배포 요청을 접수했습니다. 운영 배포 완료를 기다립니다.");

  const deadline = now() + timeoutMs;
  let readErrors = 0;
  let tracked = null;
  while (now() < deadline) {
    try {
      const deployments = (await github(query)).filter((d) => isMatch(d) && !before.has(d.id));
      if (tracked == null && deployments.length) {
        const ordered = [...deployments].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id);
        tracked = ordered[0].id;
      }
      if (tracked != null) {
        const statuses = await github("/deployments/" + tracked + "/statuses?per_page=100");
        const latest = [...statuses].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id)[0];
        if (latest?.state === "success") {
          log("Vercel 운영 배포 성공: " + head + " (GitHub deployment " + tracked + ")");
          return { deploymentId: tracked, head };
        }
        if (latest && ["failure", "error", "inactive"].includes(latest.state)) {
          const error = new Error("Vercel 운영 배포가 성공하지 않았습니다: " + latest.state);
          error.terminal = true;
          throw error;
        }
      }
      readErrors = 0;
    } catch (error) {
      if (error?.terminal) throw error;
      readErrors++;
      if (readErrors >= maxReadErrors) throw error;
      log("배포 상태 조회를 다시 시도합니다 (" + readErrors + "/" + maxReadErrors + ")");
    }
    const remaining = deadline - now();
    if (remaining > 0) await sleep(Math.min(intervalMs, remaining));
  }
  throw new Error("Vercel 운영 배포 완료를 제한 시간 안에 확인하지 못했습니다. 배포 표시는 옮기지 않습니다.");
}

async function main() {
  await deployAndConfirm({
    head: process.env.HEAD_SHA,
    repository: process.env.GITHUB_REPOSITORY,
    token: process.env.GH_TOKEN,
    hook: process.env.DEPLOY_HOOK,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error("::error title=Vercel 운영 배포 확인 실패::" + (error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
  });
}
