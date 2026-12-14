#!/usr/bin/env node
/**
 * Vercel 무시 빌드(Ignored Build Step) 판정.
 *
 * ── 왜 ────────────────────────────────────────────────────────────
 * Vercel 빌드 CPU는 프리뷰 배포에서도 그대로 청구된다. 그런데 이 저장소는
 * docs·테스트·워크플로만 바뀌는 커밋도 많은데, 그런 커밋의 프리뷰는
 * 화면이 하나도 달라지지 않는다. 그 빌드를 건너뛰어 CPU를 아낀다.
 *
 * ── 계약 ──────────────────────────────────────────────────────────
 * Vercel 규칙: exit 0 = 빌드 건너뜀, exit 1 = 빌드 실행.
 * (https://vercel.com/docs/project-configuration/vercel-json#ignorecommand)
 *
 * ── 안전 규칙 ─────────────────────────────────────────────────────
 *  - 프로덕션 환경(`VERCEL_ENV=production`)과 `main` 브랜치는 **항상 빌드**한다.
 *    문서만 바뀌어도 프로덕션 배포는 지금까지처럼 새로 만든다.
 *  - 변경 목록을 못 읽으면(얕은 클론·git 없음·HEAD^ 없음) **빌드**한다.
 *    모르면 빌드하는 쪽이 안전하다.
 *  - 건너뛰는 것은 아래 SKIP_RULES에 걸리는 파일뿐이다. 빌드 산출물에 닿을 수
 *    있는 경로(src·public·package.json·next.config.* 등)는 규칙에 없다.
 *
 * 사용:
 *   node scripts/vercel-ignore-build.mjs        (Vercel이 부른다)
 *   node scripts/vercel-ignore-build.mjs --files docs/a.md README.md  (확인용)
 */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/**
 * 빌드 결과에 영향이 없는 파일만 건너뛴다. 하나라도 이 목록에 걸리지 않으면 빌드한다.
 * 정규식은 저장소 루트 기준 상대 경로에 그대로 대 본다.
 */
export const SKIP_RULES = [
  { id: "docs", re: /^docs\//, why: "문서 디렉터리" },
  { id: "markdown", re: /\.mdx?$/i, why: "마크다운" },
  { id: "github", re: /^\.github\//, why: "CI·이슈 템플릿" },
  { id: "agents", re: /^\.agents\//, why: "에이전트 스킬 문서" },
  { id: "cursor", re: /^\.cursor\//, why: "에디터 규칙" },
  { id: "vscode", re: /^\.vscode\//, why: "에디터 설정" },
  { id: "e2e", re: /^e2e\//, why: "플레이라이트 시나리오" },
  {
    id: "unit-test",
    re: /\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)$/,
    why: "단위 테스트",
  },
];

/** 파일 하나가 빌드를 건너뛰어도 되는 종류인지 */
export function isNonRuntimeFile(file) {
  const path = String(file ?? "").replace(/^\.\//, "").trim();
  if (!path) return false;
  return SKIP_RULES.some((rule) => rule.re.test(path));
}

/**
 * 이 배포를 건너뛸지 판정한다. 순수 함수 — git도 환경 변수도 읽지 않는다.
 *
 * @param {{ env?: string; ref?: string; files: string[] }} input
 *   env: VERCEL_ENV(production·preview·development), ref: VERCEL_GIT_COMMIT_REF
 * @returns {{ skip: boolean; reason: string; runtimeFiles: string[] }}
 */
export function shouldSkipBuild({ env, ref, files }) {
  if (env === "production" || ref === "main") {
    return { skip: false, reason: "프로덕션(main) 배포는 항상 빌드한다", runtimeFiles: [] };
  }
  const list = Array.isArray(files) ? files.filter(Boolean) : [];
  if (list.length === 0) {
    return { skip: false, reason: "변경 파일을 알 수 없어 빌드한다", runtimeFiles: [] };
  }
  const runtimeFiles = list.filter((file) => !isNonRuntimeFile(file));
  if (runtimeFiles.length > 0) {
    const shown = runtimeFiles.slice(0, 5).join(", ");
    const more = runtimeFiles.length > 5 ? ` 외 ${runtimeFiles.length - 5}건` : "";
    return { skip: false, reason: `앱 코드가 바뀌었다: ${shown}${more}`, runtimeFiles };
  }
  return {
    skip: true,
    reason: `문서·테스트만 바뀌었다(${list.length}건) — 빌드를 건너뛴다`,
    runtimeFiles: [],
  };
}

/** Vercel의 얕은 클론(depth 10)에서 이번 커밋의 변경 목록을 읽는다 */
export function changedFilesFromGit(env = process.env) {
  const previous = env.VERCEL_GIT_PREVIOUS_SHA?.trim();
  const base = previous ? previous : "HEAD^";
  const out = execFileSync("git", ["diff", "--name-only", base, "HEAD"], {
    encoding: "utf8",
    timeout: 20_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return out
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function filesFromArgv(argv) {
  const at = argv.indexOf("--files");
  if (at < 0) return null;
  return argv.slice(at + 1);
}

function main() {
  const argv = process.argv.slice(2);
  const explicit = filesFromArgv(argv);
  let files;
  if (explicit) {
    files = explicit;
  } else {
    try {
      files = changedFilesFromGit();
    } catch (error) {
      const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
      console.log(`[vercel-ignore] 변경 목록을 읽지 못했다(${message}) — 빌드한다`);
      process.exit(1);
    }
  }

  const verdict = shouldSkipBuild({
    env: process.env.VERCEL_ENV,
    ref: process.env.VERCEL_GIT_COMMIT_REF,
    files,
  });
  console.log(`[vercel-ignore] ${verdict.skip ? "빌드 건너뜀" : "빌드 실행"} — ${verdict.reason}`);
  process.exit(verdict.skip ? 0 : 1);
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) main();
