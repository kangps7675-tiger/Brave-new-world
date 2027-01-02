#!/usr/bin/env node
/**
 * Vercel 운영 배포를 1시간에 한 번 묶어서 할지 판정한다.
 *
 * ── 왜 ────────────────────────────────────────────────────────────
 * main 머지마다 운영 빌드가 한 번씩 돌았다. 빌드 한 번이 8코어 × 약 3분 반 ≈ 30 CPU분이다.
 * 머지가 몰린 2026-12-22(Vercel 청구일)에는 운영 빌드 96번, 2,984 CPU분이 나왔다.
 * 그래서 main 자동 배포를 끄고(vercel.json), .github/workflows/vercel-hourly-deploy.yml이
 * 1시간마다 이 스크립트로 "지난 배포 뒤로 앱 코드가 바뀌었나"를 보고 바뀌었을 때만 배포 훅을 부른다.
 * 2026-12-20~23 기록으로 치면 운영 빌드 193번이 53번이 된다.
 *
 * ── 기준 ──────────────────────────────────────────────────────────
 * 마지막으로 배포 훅을 부른 커밋은 태그 `deploy/vercel-production`에 남긴다.
 *  - 태그가 없으면(처음) 배포한다.
 *  - HEAD가 태그와 같으면 배포하지 않는다.
 *  - 태그 뒤로 바뀐 파일이 전부 문서·테스트(scripts/vercel-ignore-build.mjs의 SKIP_RULES)면
 *    배포하지 않고 태그만 HEAD로 옮긴다.
 *  - 변경 목록을 못 읽으면 배포한다. 모르면 배포하는 쪽이 안전하다.
 *  - 손으로 돌리며 force를 켜면 무조건 배포한다.
 *
 * 사용 (GitHub Actions가 부른다):
 *   node scripts/vercel-hourly-deploy-check.mjs [--base <커밋>] [--force true]
 *   결과는 GITHUB_OUTPUT에 deploy=true|false, advance=true|false, head=<sha>로 쓴다.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isNonRuntimeFile } from "./vercel-ignore-build.mjs";
import { buildDeployContext, recordDeployContext } from "./vercel-deploy-context.mjs";

/**
 * 배포할지 판정한다. 순수 함수 — git도 환경 변수도 읽지 않는다.
 *
 * @param {{ head: string; base?: string | null; files?: string[] | null; force?: boolean }} input
 *   head: 지금 main 커밋, base: 마지막으로 배포 훅을 부른 커밋(없으면 null)
 *   files: base 뒤로 바뀐 파일(못 읽었으면 null)
 * @returns {{ deploy: boolean; advance: boolean; reason: string }}
 *   advance: 태그를 head로 옮길지
 */
export function decideHourlyDeploy({ head, base = null, files = null, force = false }) {
  if (!head) return { deploy: false, advance: false, reason: "main 커밋을 읽지 못해 아무것도 하지 않는다" };
  if (force) return { deploy: true, advance: true, reason: "손으로 강제 배포를 골랐다" };
  if (!base) return { deploy: true, advance: true, reason: "마지막 배포 표시가 없어 배포한다" };
  if (base === head) return { deploy: false, advance: false, reason: "마지막 배포 뒤로 main이 그대로다" };
  if (!Array.isArray(files)) return { deploy: true, advance: true, reason: "변경 목록을 못 읽어 배포한다" };
  const list = files.filter(Boolean);
  const runtime = list.filter((file) => !isNonRuntimeFile(file));
  if (runtime.length === 0) {
    return {
      deploy: false,
      advance: true,
      reason: `마지막 배포 뒤로 문서·테스트만 바뀌었다(${list.length}건). 표시만 옮긴다`,
    };
  }
  const shown = runtime.slice(0, 5).join(", ");
  const more = runtime.length > 5 ? ` 외 ${runtime.length - 5}건` : "";
  return { deploy: true, advance: true, reason: `앱 코드가 바뀌었다: ${shown}${more}` };
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", timeout: 20_000, stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function argValue(argv, name) {
  const at = argv.indexOf(name);
  return at >= 0 ? argv[at + 1] : undefined;
}

function main() {
  const argv = process.argv.slice(2);
  const baseRef = argValue(argv, "--base");
  const force = argValue(argv, "--force") === "true";
  const head = git(["rev-parse", "HEAD"]);
  let base = null;
  if (baseRef) {
    try {
      base = git(["rev-parse", "--verify", "--quiet", `${baseRef}^{commit}`]) || null;
    } catch {
      base = null;
    }
  }
  let files = base && base === head ? [] : null;
  if (base && base !== head) {
    try {
      files = git(["diff", "--name-only", base, head]).split("\n").map((l) => l.trim()).filter(Boolean);
    } catch (error) {
      const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
      console.log(`[hourly-deploy] 변경 목록을 읽지 못했다(${message})`);
    }
  }
  const verdict = decideHourlyDeploy({ head, base, files, force });
  console.log(`[hourly-deploy] ${verdict.deploy ? "배포" : "배포 안 함"} — ${verdict.reason}`);
  const out = process.env.GITHUB_OUTPUT;
  if (out) {
    appendFileSync(out, `deploy=${verdict.deploy}\nadvance=${verdict.advance}\nhead=${head}\n`);
  }
  try {
    recordDeployContext(buildDeployContext({
      head, base, files, verdict, force,
      event: process.env.GITHUB_EVENT_NAME || "local",
    }));
  } catch (error) {
    console.warn("[hourly-deploy-context] 기록 실패:", error instanceof Error ? error.message : String(error));
  }
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) main();
