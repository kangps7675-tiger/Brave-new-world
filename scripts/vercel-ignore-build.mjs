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
 *  - 프로덕션 환경(`VERCEL_ENV=production`)과 `main` 브랜치는 두 경우에만 건너뛴다.
 *    1) README 자동 갱신 커밋(readme-sync.yml이 만든 커밋, README.md 한 파일만 바꿈).
 *       이 커밋의 부모는 main에 머지된 바로 그 커밋이고, 그 커밋은 이미 자기 배포를
 *       받는다. 결과물이 같은 빌드를 한 번 더 돌릴 이유가 없다.
 *    2) 마지막으로 성공한 프로덕션 배포(`VERCEL_GIT_PREVIOUS_SHA`) 뒤로 바뀐 파일이
 *       전부 SKIP_RULES에 걸릴 때. 비교 기준을 HEAD^가 아니라 마지막 성공 배포로
 *       잡으므로, 그 사이 배포되지 못한 코드 커밋이 있으면 빌드한다.
 *    그 밖의 프로덕션 배포는 지금까지처럼 항상 빌드한다.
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

/** readme-sync.yml이 커밋할 때 쓰는 작성자 메일(github-actions[bot]) */
export const README_SYNC_AUTHOR_EMAIL = "41898282+github-actions[bot]@users.noreply.github.com";

/**
 * HEAD가 README 자동 갱신 커밋인지. 순수 함수.
 * 작성자가 github-actions[bot]이고, 부모가 하나이고, 그 부모와 비교해 README.md 한 파일만 바뀌어야 한다.
 *
 * @param {{ authorEmail?: string; parentCount?: number; files?: string[] } | null | undefined} head
 */
export function isReadmeSyncCommit(head) {
  if (!head) return false;
  if (String(head.authorEmail ?? "").trim().toLowerCase() !== README_SYNC_AUTHOR_EMAIL) return false;
  if (head.parentCount !== 1) return false;
  const files = Array.isArray(head.files) ? head.files.filter(Boolean) : [];
  return files.length === 1 && files[0] === "README.md";
}

/**
 * 이 배포를 건너뛸지 판정한다. 순수 함수 — git도 환경 변수도 읽지 않는다.
 *
 * @param {{
 *   env?: string;
 *   ref?: string;
 *   files: string[];
 *   filesSincePreviousDeploy?: boolean;
 *   head?: { authorEmail?: string; parentCount?: number; files?: string[] } | null;
 * }} input
 *   env: VERCEL_ENV(production·preview·development), ref: VERCEL_GIT_COMMIT_REF
 *   files: 바뀐 파일 목록. filesSincePreviousDeploy가 true면 마지막 성공 배포(VERCEL_GIT_PREVIOUS_SHA)
 *     뒤로 바뀐 것, 아니면 HEAD^ 뒤로 바뀐 것이다.
 *   head: HEAD 커밋 하나의 작성자 메일·부모 수·HEAD^ 대비 바뀐 파일
 * @returns {{ skip: boolean; reason: string; runtimeFiles: string[] }}
 */
export function shouldSkipBuild({ env, ref, files, filesSincePreviousDeploy = false, head = null }) {
  const list = Array.isArray(files) ? files.filter(Boolean) : [];
  if (env === "production" || ref === "main") {
    if (isReadmeSyncCommit(head)) {
      return {
        skip: true,
        reason: "README 자동 갱신 커밋이다. 바로 앞 머지 커밋이 같은 코드로 따로 배포된다",
        runtimeFiles: [],
      };
    }
    if (filesSincePreviousDeploy && list.length > 0 && list.every(isNonRuntimeFile)) {
      return {
        skip: true,
        reason: `마지막 성공 배포 뒤로 문서·테스트만 바뀌었다(${list.length}건)`,
        runtimeFiles: [],
      };
    }
    return { skip: false, reason: "프로덕션(main) 배포는 앱 코드가 바뀌었거나 판단할 수 없어 빌드한다", runtimeFiles: [] };
  }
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

function git(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    timeout: 20_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function splitLines(out) {
  return out
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Vercel의 얕은 클론(depth 10)에서 이번 배포의 변경 목록을 읽는다.
 * VERCEL_GIT_PREVIOUS_SHA(이 브랜치의 마지막 성공 배포)가 있으면 그 뒤로, 없으면 HEAD^ 뒤로 비교한다.
 *
 * @returns {{ files: string[]; sincePreviousDeploy: boolean }}
 */
export function changedFilesFromGit(env = process.env) {
  const previous = env.VERCEL_GIT_PREVIOUS_SHA?.trim();
  const base = previous ? previous : "HEAD^";
  return { files: splitLines(git(["diff", "--name-only", base, "HEAD"])), sincePreviousDeploy: Boolean(previous) };
}

/** HEAD 커밋 하나의 작성자 메일·부모 수·HEAD^ 대비 바뀐 파일. 못 읽으면 null */
export function headCommitFromGit() {
  try {
    const [authorEmail = "", parents = ""] = git(["log", "-1", "--format=%ae%n%P", "HEAD"]).split("\n");
    const parentCount = parents.trim() ? parents.trim().split(/\s+/).length : 0;
    const files = parentCount === 1 ? splitLines(git(["diff", "--name-only", "HEAD^", "HEAD"])) : [];
    return { authorEmail: authorEmail.trim(), parentCount, files };
  } catch {
    return null;
  }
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
  let filesSincePreviousDeploy = false;
  let head = null;
  if (explicit) {
    files = explicit;
  } else {
    try {
      const changed = changedFilesFromGit();
      files = changed.files;
      filesSincePreviousDeploy = changed.sincePreviousDeploy;
    } catch (error) {
      // 마지막 성공 배포 커밋이 얕은 클론 밖이면 여기로 온다. README 자동 갱신 커밋인지만 더 본다.
      const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
      console.log(`[vercel-ignore] 변경 목록을 읽지 못했다(${message})`);
      files = [];
    }
    head = headCommitFromGit();
  }

  const verdict = shouldSkipBuild({
    env: process.env.VERCEL_ENV,
    ref: process.env.VERCEL_GIT_COMMIT_REF,
    files,
    filesSincePreviousDeploy,
    head,
  });
  console.log(`[vercel-ignore] ${verdict.skip ? "빌드 건너뜀" : "빌드 실행"} — ${verdict.reason}`);
  process.exit(verdict.skip ? 0 : 1);
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) main();
