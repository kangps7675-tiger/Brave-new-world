#!/usr/bin/env node
/**
 * README의 자동 칸을 지금 코드에서 다시 만든다.
 *
 * README 안 `<!-- AUTO:이름:start -->` 와 `<!-- AUTO:이름:end -->` 사이만 바꾼다. 그 밖의 글은 손대지 않는다.
 *
 *   node scripts/readme-sync.mjs          README를 고쳐 쓴다
 *   node scripts/readme-sync.mjs --check  고칠 게 있으면 실패한다(파일은 안 바꾼다)
 *
 * 자동 칸이 읽는 곳
 *   pages        src/app/**\/page.tsx (admin·internal·email 제외). 제목은 metadata의 문자열 title만 읽는다
 *   api          src/app/api/ 아래 폴더 이름
 *   deep-report  src/lib/deepReportCategories.ts 의 DEEP_REPORT_CATEGORIES
 *   think-tanks  src/lib/deepReport/sources.ts 의 label (같은 이름은 한 번)
 *   env          .env.example · .env.local.example · .dev.vars.example 의 변수 이름 (값은 읽지 않는다)
 *
 * main 머지 때 `.github/workflows/readme-sync.yml`이 이 스크립트를 돌리고 바뀐 게 있으면 커밋한다.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const README = path.join(root, "README.md");

const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(root, rel));

/* ── 페이지 ─────────────────────────────────────────── */

const HIDDEN_ROUTE = /^\/(admin|internal|email)(\/|$)/;

function walkPages(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "api") continue;
      walkPages(full, out);
    } else if (ent.name === "page.tsx") {
      out.push(full);
    }
  }
  return out;
}

function routeOf(file) {
  const rel = path.relative(path.join(root, "src/app"), path.dirname(file)).split(path.sep).join("/");
  // (group) 폴더는 주소에 안 들어간다
  const parts = rel.split("/").filter((p) => p && !/^\(.*\)$/.test(p));
  return "/" + parts.join("/");
}

/** 서비스 이름 자리(`${BRAND_NAME.ko}`, `${brandName("en")}` 등)는 brand.ts의 이름으로 채운다 */
function brandName() {
  const m = read("src/lib/brand.ts").match(/BRAND_NAME\s*=\s*\{\s*ko:\s*"([^"]+)"/);
  return m ? m[1] : "";
}

function titleOf(src) {
  const quoted = src.match(/\btitle:\s*"([^"]+)"/) ?? src.match(/\bconst TITLE\s*=\s*"([^"]+)"/);
  if (quoted) return quoted[1];
  const tpl = src.match(/\btitle:\s*`([^`]+)`/);
  if (!tpl) return "";
  const filled = tpl[1].replace(/\$\{\s*(BRAND_NAME\.(ko|en)|brandName\([^)]*\))\s*\}/g, brandName());
  // 다른 값이 끼어 있는 제목(사건 제목 등)은 페이지마다 달라 적지 않는다
  return filled.includes("${") ? "" : filled;
}

function pagesBlock() {
  const rows = walkPages(path.join(root, "src/app"))
    .map((f) => {
      const route = routeOf(f);
      // [id] 같은 주소는 항목마다 제목이 다르다. 찾지 못했을 때 쓰는 대체 제목을 적지 않는다
      const title = route.includes("[") ? "(주소마다 다름)" : titleOf(fs.readFileSync(f, "utf8"));
      return { route, title };
    })
    .filter((r) => !HIDDEN_ROUTE.test(r.route))
    .sort((a, b) => a.route.localeCompare(b.route));
  const lines = ["| 경로 | 페이지 제목 |", "|------|------|"];
  for (const r of rows) lines.push(`| \`${r.route}\` | ${r.title || "—"} |`);
  return lines.join("\n");
}

/* ── API ────────────────────────────────────────────── */

function apiBlock() {
  const dir = path.join(root, "src/app/api");
  const names = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  return [
    `<details><summary>API 라우트 ${names.length}개</summary>`,
    "",
    names.map((n) => `\`/api/${n}\``).join(" · "),
    "",
    "</details>",
  ].join("\n");
}

/* ── 심층 보고서 분야 ────────────────────────────────── */

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"];

function deepReportBlock() {
  const src = read("src/lib/deepReportCategories.ts");
  const body = src.split("DEEP_REPORT_CATEGORIES")[1] ?? "";
  const rows = [...body.matchAll(/\{\s*id:\s*"([^"]+)",\s*weekday:\s*(\d),\s*ko:\s*"([^"]+)"/g)].map((m) => ({
    id: m[1],
    weekday: Number(m[2]),
    ko: m[3],
  }));
  if (rows.length === 0) throw new Error("DEEP_REPORT_CATEGORIES를 읽지 못했습니다");
  // 월요일부터
  rows.sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7));
  const lines = ["| 요일 | 분야 | id |", "|------|------|----|"];
  for (const r of rows) lines.push(`| ${WEEKDAY_KO[r.weekday]} | ${r.ko} | \`${r.id}\` |`);
  return lines.join("\n");
}

/* ── 연구기관 ───────────────────────────────────────── */

function thinkTankBlock() {
  const src = read("src/lib/deepReport/sources.ts");
  const labels = [...new Set([...src.matchAll(/\blabel:\s*"([^"]+)"/g)].map((m) => m[1]))];
  return `${labels.length}곳: ${labels.join(" · ")}`;
}

/* ── 환경 변수 이름 ─────────────────────────────────── */

function envNames(rel) {
  if (!exists(rel)) return [];
  const names = new Set();
  for (const line of read(rel).split(/\r?\n/)) {
    const m = line.match(/^\s*#?\s*([A-Z][A-Z0-9_]{2,})\s*=/);
    if (m) names.add(m[1]);
  }
  return [...names].sort();
}

function envBlock() {
  const files = [".env.example", ".env.local.example", ".dev.vars.example"];
  const lines = ["| 예시 파일 | 변수 이름 |", "|------|------|"];
  for (const f of files) {
    const names = envNames(f);
    lines.push(`| \`${f}\` | ${names.length ? names.map((n) => `\`${n}\``).join(" ") : "—"} |`);
  }
  return lines.join("\n");
}

/* ── 적용 ───────────────────────────────────────────── */

const BLOCKS = {
  pages: pagesBlock,
  api: apiBlock,
  "deep-report": deepReportBlock,
  "think-tanks": thinkTankBlock,
  env: envBlock,
};

function apply(text) {
  let out = text;
  for (const [name, build] of Object.entries(BLOCKS)) {
    const start = `<!-- AUTO:${name}:start -->`;
    const end = `<!-- AUTO:${name}:end -->`;
    const i = out.indexOf(start);
    const j = out.indexOf(end);
    if (i === -1 || j === -1 || j < i) {
      throw new Error(`README에 자동 칸 ${name}의 시작·끝 표시가 없습니다`);
    }
    out = out.slice(0, i + start.length) + "\n" + build() + "\n" + out.slice(j);
  }
  return out;
}

const before = fs.readFileSync(README, "utf8");
const after = apply(before);
const check = process.argv.includes("--check");

if (before === after) {
  console.log("[readme-sync] 바뀐 것 없음");
} else if (check) {
  console.error("[readme-sync] README 자동 칸이 코드와 다릅니다. `npm run readme:sync`를 돌리세요.");
  process.exitCode = 1;
} else {
  fs.writeFileSync(README, after);
  console.log("[readme-sync] README 자동 칸을 고쳤습니다");
}
