#!/usr/bin/env node
/**
 * 운영 가드 회귀 검사 — `npm run verify:ops-guards` (CI quality 잡)
 *
 * 비개발자 창업자가 바이브 코딩으로 운영하는 제품에서, 한 번 손대면 조용히 풀리는
 * 두 가지 잠금을 고정한다.
 *
 *  1. 봇 차단 스위치 `BOT_GUARD` 가 기본으로 꺼진 채 커밋되지 않는다.
 *     - `src/lib/botBlockGuard.ts` 의 `isBotGuardOff()` 는 `BOT_GUARD` 가 정확히 `off` 일 때만 true.
 *     - 기본값을 `off`로 두는 코드(`process.env.BOT_GUARD ?? "off"`) 나
 *       `.env*`·`wrangler*`·`vercel.json`·워크플로에 `BOT_GUARD=off` 를 커밋하면 실패.
 *     - 단위 테스트 파일(`*.test.*`, `*.spec.*`, `e2e/`)은 검사하지 않는다 — 거기서는 일부러 켠다.
 *
 *  2. 상업 이용이 금지·미확인인 원천(GFW · GTA)의 비상업 표시와 유료 티어 차단이 사라지지 않는다.
 *     - `src/data/sourceCatalog.ts` 의 `gfw-dark-fleet` · `gta-interventions` 는 `commercialUse: "license-required"` 와 사유.
 *     - `src/lib/globalFishingWatch.ts` 는 `CC BY-NC 4.0` 표시와 `GFW_COMMERCIAL_USE = "license-required"`.
 *     - `src/app/api/dark-fleet/route.ts` 는 유료 티어에서 `reason: "license_required"` 로 막는다.
 *     - `src/lib/gta.ts` 는 `CC BY 4.0` 귀속 표시.
 *
 * 의도된 예외는 해당 줄에 `ops-guard-ignore` 주석을 남긴다.
 * 사용: node scripts/check-ops-guards.mjs
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.join(HERE, "..");

const SOURCE_DIRS = ["src", "workers", "scripts"];
const SOURCE_EXT = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".jsx"]);
const SKIP_DIRS = new Set(["node_modules", ".next", ".open-next", ".git", ".wrangler"]);
const SELF = "scripts/check-ops-guards.mjs";

const IGNORE_MARK = "ops-guard-ignore";

/** 단위 테스트·E2E 는 일부러 `BOT_GUARD=off` 를 쓴다 */
export function isTestPath(relPath) {
  const p = String(relPath ?? "").replace(/\\/g, "/");
  if (/(^|\/)e2e\//.test(p)) return true;
  return /\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)$/i.test(p);
}

function isCommentLine(trimmed) {
  return (
    trimmed.startsWith("//") ||
    trimmed.startsWith("*") ||
    trimmed.startsWith("/*") ||
    trimmed.startsWith("#")
  );
}

const DEFAULT_OFF_SOURCE_RES = [
  // process.env.BOT_GUARD ?? "off"  /  process.env.BOT_GUARD || 'off'
  /process\.env\.BOT_GUARD\s*(?:\?\?|\|\|)\s*["'`](?:off|false|0)["'`]/i,
  // process.env["BOT_GUARD"] ?? "off"
  /process\.env\[\s*["'`]BOT_GUARD["'`]\s*\]\s*(?:\?\?|\|\|)\s*["'`](?:off|false|0)["'`]/i,
];

const LITERAL_OFF_SOURCE_RE =
  /(?<![A-Za-z0-9_])BOT_GUARD["']?\s*[:=]\s*["'](?:off|false|0)["']/i;

/**
 * 소스 한 파일에서 `BOT_GUARD` 기본 꺼짐 패턴을 찾는다.
 * @returns {{ rule: string; path: string; line: number; text: string; message: string }[]}
 */
export function scanBotGuardSource(relPath, content) {
  if (isTestPath(relPath)) return [];
  const out = [];
  const lines = String(content ?? "").replace(/\r\n/g, "\n").split("\n");
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (isCommentLine(trimmed)) return;
    if (line.includes(IGNORE_MARK)) return;
    if (!line.includes("BOT_GUARD")) return;

    if (DEFAULT_OFF_SOURCE_RES.some((re) => re.test(line))) {
      out.push({
        rule: "bot-guard-default-off",
        path: relPath,
        line: i + 1,
        text: trimmed.slice(0, 120),
        message:
          "BOT_GUARD 기본값이 꺼짐(off)입니다. 기본은 막는 쪽이어야 하고, `off` 는 환경변수로만 켜야 합니다.",
      });
      return;
    }
    if (LITERAL_OFF_SOURCE_RE.test(line)) {
      out.push({
        rule: "bot-guard-literal-off",
        path: relPath,
        line: i + 1,
        text: trimmed.slice(0, 120),
        message:
          "소스에 BOT_GUARD 를 off/false 로 박아 두었습니다. 값은 process.env.BOT_GUARD 에서만 읽으세요.",
      });
    }
  });
  return out;
}

const CONFIG_ENV_NAME_RE = /^\.env(?:\..+)?$/;
const CONFIG_DEV_VARS_RE = /^\.dev\.vars(?:\..+)?$/;
const CONFIG_OTHER_RE = /^(?:wrangler[^/]*\.(?:toml|jsonc?)|vercel\.json)$/i;
const CONFIG_FLAG_RE = /BOT_GUARD["']?\s*[:=]\s*["']?(off|false|0)(?![A-Za-z0-9_])/i;

/** 설정 파일(.env* · .dev.vars* · wrangler* · vercel.json · 워크플로)에 꺼둔 BOT_GUARD 가 커밋됐는가 */
export function scanBotGuardConfig(relPath, content) {
  const p = String(relPath ?? "").replace(/\\/g, "/");
  const base = path.posix.basename(p);
  const isEnvFile = CONFIG_ENV_NAME_RE.test(base) || CONFIG_DEV_VARS_RE.test(base);
  const isWorkflow = /^\.github\/workflows\/.+\.ya?ml$/i.test(p);
  const isOtherConfig = CONFIG_OTHER_RE.test(base) || isWorkflow;
  if (!isEnvFile && !isOtherConfig) return [];

  const out = [];
  const lines = String(content ?? "").replace(/\r\n/g, "\n").split("\n");
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed || isCommentLine(trimmed)) return;
    if (line.includes(IGNORE_MARK)) return;
    if (!/BOT_GUARD/i.test(line)) return;

    let hit = false;
    if (isEnvFile) {
      const m = /^(?:export\s+)?BOT_GUARD\s*=\s*(.*?)\s*$/i.exec(trimmed);
      if (m) {
        const value = m[1].replace(/^["']|["']$/g, "").trim().toLowerCase();
        hit = value === "off" || value === "false" || value === "0";
      }
    } else {
      hit = CONFIG_FLAG_RE.test(trimmed);
    }
    if (hit) {
      out.push({
        rule: "bot-guard-config-off",
        path: relPath,
        line: i + 1,
        text: trimmed.slice(0, 120),
        message:
          "설정 파일에 BOT_GUARD 를 꺼 둔 값이 커밋됐습니다. 점검이 끝나면 지우고, 켜 둔 값은 환경변수로만 넣으세요.",
      });
    }
  });
  return out;
}

/** sourceCatalog.ts 에서 layerId 별 항목 덩어리를 뽑는다 (verify-commercial-licensing.js 와 같은 파싱) */
export function parseCatalogChunks(catalogSrc) {
  const src = String(catalogSrc ?? "").replace(/\r\n/g, "\n");
  const chunks = src.split(/\n  \{\n/).slice(1);
  const byId = new Map();
  for (const chunk of chunks) {
    const layerId = /layerId: "([a-z0-9-]+)"/.exec(chunk)?.[1];
    if (layerId) byId.set(layerId, chunk);
  }
  return byId;
}

/**
 * 약관 가드 — 상업 이용 금지·미확인 원천의 표시와 차단이 남아 있는가.
 * @param {{ catalog?: string; gfwLib?: string; darkFleetRoute?: string; gtaLib?: string }} sources
 */
export function checkCommercialGuards(sources) {
  const out = [];
  const push = (rule, relPath, message, text = "") => out.push({ rule, path: relPath, line: 0, text, message });

  const catalogPath = "src/data/sourceCatalog.ts";
  const catalog = sources?.catalog ?? "";
  if (!catalog.trim()) {
    push("commercial-source-missing", catalogPath, "출처 카탈로그를 읽지 못했습니다.");
  } else {
    const byId = parseCatalogChunks(catalog);
    const requiredLayers = [
      { layerId: "gfw-dark-fleet", licenseRe: /CC BY-NC 4\.0/ },
      { layerId: "gta-interventions", licenseRe: /CC BY 4\.0/ },
    ];
    for (const { layerId, licenseRe } of requiredLayers) {
      const chunk = byId.get(layerId);
      if (!chunk) {
        push("commercial-layer-missing", catalogPath, `${layerId} 항목이 sourceCatalog.ts 에서 사라졌습니다.`);
        continue;
      }
      if (!/commercialUse:\s*"license-required"/.test(chunk)) {
        push(
          "commercial-use-downgraded",
          catalogPath,
          `${layerId} 의 commercialUse 가 "license-required" 가 아닙니다 — 상업 이용이 금지·미확인인 원천입니다.`,
          layerId,
        );
      }
      if (!/commercialNote:/.test(chunk)) {
        push("commercial-note-missing", catalogPath, `${layerId} 의 commercialNote(사유)가 사라졌습니다.`, layerId);
      }
      if (!licenseRe.test(chunk)) {
        push(
          "commercial-license-marker-missing",
          catalogPath,
          `${layerId} 항목에 라이선스 표시(${licenseRe.source})가 없습니다.`,
          layerId,
        );
      }
    }
  }

  const gfwPath = "src/lib/globalFishingWatch.ts";
  const gfwLib = sources?.gfwLib ?? "";
  if (!gfwLib.trim()) {
    push("commercial-source-missing", gfwPath, "globalFishingWatch.ts 를 읽지 못했습니다.");
  } else {
    if (!/GFW_COMMERCIAL_USE\s*=\s*["']license-required["']/.test(gfwLib)) {
      push(
        "gfw-commercial-marker-missing",
        gfwPath,
        'GFW_COMMERCIAL_USE = "license-required" 표시가 사라졌습니다. GFW 는 비상업(CC BY-NC 4.0) 전용입니다.',
      );
    }
    if (!/GFW_LICENSE\s*=\s*["'][^"']*CC BY-NC 4\.0/.test(gfwLib)) {
      push("gfw-license-marker-missing", gfwPath, "GFW_LICENSE 에 CC BY-NC 4.0 표시가 없습니다.");
    }
    if (!/GFW_LICENSE_NOTE\s*=/.test(gfwLib)) {
      push("gfw-license-note-missing", gfwPath, "GFW_LICENSE_NOTE(약관 안내)가 사라졌습니다.");
    }
  }

  const routePath = "src/app/api/dark-fleet/route.ts";
  const route = sources?.darkFleetRoute ?? "";
  if (!route.trim()) {
    push("commercial-source-missing", routePath, "dark-fleet 라우트를 읽지 못했습니다.");
  } else {
    if (!/currentProductTier\(\)\s*===\s*["']paid["']/.test(route)) {
      push(
        "gfw-paid-tier-gate-missing",
        routePath,
        "유료 티어 확인(currentProductTier() === \"paid\")이 사라졌습니다. 유료 티어에서 GFW 는 막혀야 합니다.",
      );
    }
    if (!/reason:\s*["']license_required["']/.test(route)) {
      push("gfw-license-required-missing", routePath, 'reason: "license_required" 응답이 사라졌습니다.');
    }
  }

  const gtaPath = "src/lib/gta.ts";
  const gtaLib = sources?.gtaLib ?? "";
  if (!gtaLib.trim()) {
    push("commercial-source-missing", gtaPath, "gta.ts 를 읽지 못했습니다.");
  } else if (!/GTA_ATTRIBUTION\s*=\s*["'][^"']*CC BY 4\.0/.test(gtaLib)) {
    push("gta-attribution-missing", gtaPath, "GTA_ATTRIBUTION 의 CC BY 4.0 귀속 표시가 사라졌습니다.");
  }

  // GTA 상업 티어 런타임 게이트 (2026-12-29) — 수집 · 서빙 두 겹
  const gtaGatePath = "src/lib/commercial/gtaGate.ts";
  const gtaGate = sources?.gtaGate ?? "";
  if (!gtaGate.trim()) {
    push("gta-gate-missing", gtaGatePath, "GTA 상업 게이트(gtaGate.ts)를 읽지 못했습니다.");
  } else if (!/GTA_COMMERCIAL_LICENSE_OK/.test(gtaGate) || !/export function isGtaCommercialPermitted/.test(gtaGate)) {
    push(
      "gta-gate-broken",
      gtaGatePath,
      "GTA 상업 허가 스위치(GTA_COMMERCIAL_LICENSE_OK) 또는 isGtaCommercialPermitted 가 사라졌습니다.",
    );
  }

  const gtaRoutePath = "src/app/api/layers/gta-interventions/route.ts";
  const gtaRoute = sources?.gtaRoute ?? "";
  if (!gtaRoute.trim()) {
    push("commercial-source-missing", gtaRoutePath, "GTA 라우트를 읽지 못했습니다.");
  } else if (!/isGtaCommercialPermitted\(\)/.test(gtaRoute) || !/license_required/.test(gtaRoute)) {
    push(
      "gta-paid-tier-gate-missing",
      gtaRoutePath,
      "GTA 라우트의 상업 티어 차단(isGtaCommercialPermitted · license_required)이 사라졌습니다.",
    );
  }

  const gtaFetchPath = "scripts/fetch-gta-interventions.js";
  const gtaFetch = sources?.gtaFetch ?? "";
  if (!gtaFetch.trim()) {
    push("commercial-source-missing", gtaFetchPath, "GTA 수집 스크립트를 읽지 못했습니다.");
  } else if (!/GTA_COMMERCIAL_LICENSE_OK/.test(gtaFetch) || !/COMMERCIAL_TIER_ON/.test(gtaFetch)) {
    push(
      "gta-fetch-commercial-gate-missing",
      gtaFetchPath,
      "GTA 수집 스크립트의 상업 티어 건너뛰기 가드가 사라졌습니다.",
    );
  }

  return out;
}

function* walkSourceFiles(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith(".") && entry.name !== ".github") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      yield* walkSourceFiles(full);
    } else if (entry.isFile() && SOURCE_EXT.has(path.extname(entry.name))) {
      yield full;
    }
  }
}

function readIfExists(rootDir, relPath) {
  const full = path.join(rootDir, relPath);
  try {
    if (!existsSync(full) || !statSync(full).isFile()) return "";
    return readFileSync(full, "utf8");
  } catch {
    return "";
  }
}

/** 저장소 전체 검사 — 위반 목록을 돌려준다 (테스트가 직접 부른다) */
export function checkOpsGuards(rootDir = DEFAULT_ROOT) {
  const root = path.resolve(rootDir);
  const violations = [];

  // 1) 소스 코드 — BOT_GUARD 기본 꺼짐·리터럴
  for (const dir of SOURCE_DIRS) {
    for (const full of walkSourceFiles(path.join(root, dir))) {
      const rel = path.relative(root, full).replace(/\\/g, "/");
      if (rel === SELF) continue;
      if (isTestPath(rel)) continue;
      const content = readIfExists(root, rel);
      violations.push(...scanBotGuardSource(rel, content));
    }
  }

  // 2) 설정 파일 — 커밋된 BOT_GUARD=off
  let rootEntries = [];
  try {
    rootEntries = readdirSync(root);
  } catch {
    rootEntries = [];
  }
  for (const name of rootEntries) {
    const full = path.join(root, name);
    let isFile = false;
    try {
      isFile = statSync(full).isFile();
    } catch {
      isFile = false;
    }
    if (!isFile) continue;
    if (CONFIG_ENV_NAME_RE.test(name) || CONFIG_DEV_VARS_RE.test(name) || CONFIG_OTHER_RE.test(name)) {
      violations.push(...scanBotGuardConfig(name, readIfExists(root, name)));
    }
  }
  const workflowsDir = path.join(root, ".github", "workflows");
  try {
    for (const name of readdirSync(workflowsDir)) {
      if (!/\.ya?ml$/i.test(name)) continue;
      const rel = `.github/workflows/${name}`;
      violations.push(...scanBotGuardConfig(rel, readIfExists(root, rel)));
    }
  } catch {
    // 워크플로 디렉터리가 없어도 검사는 계속
  }

  // 3) 봇 차단 스위치 본체 — 기본은 막는 쪽이어야 한다
  const guardPath = "src/lib/botBlockGuard.ts";
  const guardSrc = readIfExists(root, guardPath);
  if (!guardSrc.trim()) {
    violations.push({
      rule: "bot-guard-missing",
      path: guardPath,
      line: 0,
      text: "",
      message: "봇 차단 스위치 파일(src/lib/botBlockGuard.ts)을 읽지 못했습니다.",
    });
  } else {
    if (!/export function isBotGuardOff\s*\(/.test(guardSrc)) {
      violations.push({
        rule: "bot-guard-switch-missing",
        path: guardPath,
        line: 0,
        text: "",
        message: "isBotGuardOff() 스위치가 사라졌습니다.",
      });
    }
    if (!/process\.env\.BOT_GUARD[^\n]*===\s*["']off["']/.test(guardSrc)) {
      violations.push({
        rule: "bot-guard-switch-changed",
        path: guardPath,
        line: 0,
        text: "",
        message: 'isBotGuardOff() 가 `BOT_GUARD === "off"` 일 때만 true 인지 확인할 수 없습니다.',
      });
    }
    if (!/if\s*\(\s*isBotGuardOff\(\)\s*\)\s*return\s+null\s*;/.test(guardSrc)) {
      violations.push({
        rule: "bot-guard-wire-changed",
        path: guardPath,
        line: 0,
        text: "",
        message: "rejectBlockedBot() 이 isBotGuardOff() 를 존중하지 않습니다.",
      });
    }
  }

  // 4) 약관 가드 — GFW · GTA
  violations.push(
    ...checkCommercialGuards({
      catalog: readIfExists(root, "src/data/sourceCatalog.ts"),
      gfwLib: readIfExists(root, "src/lib/globalFishingWatch.ts"),
      darkFleetRoute: readIfExists(root, "src/app/api/dark-fleet/route.ts"),
      gtaLib: readIfExists(root, "src/lib/gta.ts"),
      gtaGate: readIfExists(root, "src/lib/commercial/gtaGate.ts"),
      gtaRoute: readIfExists(root, "src/app/api/layers/gta-interventions/route.ts"),
      gtaFetch: readIfExists(root, "scripts/fetch-gta-interventions.js"),
    }),
  );

  return violations;
}

export function formatViolations(violations) {
  const lines = [];
  for (const v of violations) {
    const where = v.line ? `${v.path}:${v.line}` : v.path;
    lines.push(`  [${v.rule}] ${where}  ${v.text ?? ""}`.trimEnd());
    lines.push(`        ${v.message}`);
  }
  return lines.join("\n");
}

function main() {
  const violations = checkOpsGuards(DEFAULT_ROOT);
  if (violations.length === 0) {
    console.log("✓ ops guard: 위반 없음 (BOT_GUARD 기본 켜짐 · GFW/GTA 약관 가드)");
    process.exit(0);
  }
  console.error(`\n✗ ops guard: ${violations.length}건 위반\n`);
  console.error(formatViolations(violations));
  console.error("\n의도된 예외라면 해당 줄에 `ops-guard-ignore` 주석을 남기세요.\n");
  process.exit(1);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) main();
