#!/usr/bin/env node
/**
 * NGA World Port Index (Pub. 150) → src/lib/ports/worldPorts.data.ts
 *
 * ── 왜 이 스크립트가 필요한가 ─────────────────────────────────────────
 * `src/lib/portCatalog.ts`의 164개 손수 고른 항구만으로는 목록에 없는 세계 항구를
 * 검색할 수 없었다. 공개 공공데이터인 WPI(미국 NGA, 미국 정부 저작물·CC-BY-4.0)를
 * 받아 이름·국가·좌표·UN/LOCODE만 남긴 경량 표로 만든다.
 *
 * ── 쓰는 법 ──────────────────────────────────────────────────────────
 *   node scripts/ports/build-world-ports.mjs
 *   node scripts/ports/build-world-ports.mjs <csv 경로>
 *
 * 인자 없이 돌리면 `scripts/ports/source/UpdatedPub150.trimmed.csv`(저장소에 함께
 * 두는 원본 발췌)를 읽는다. 원본을 새로 받으려면 FAO 미러의 배포본을 내려받아
 * 같은 열 이름으로 줄이면 된다(출처는 DATA_LICENSE.md 참고):
 *   https://data.apps.fao.org/catalog/dataset/b30cac7e-ceaf-4186-af6b-ead22787f343
 *   (자원: sea_ports_UpdatedPub150.csv, 2025-11-21 판)
 *
 * ── 만드는 것 ────────────────────────────────────────────────────────
 * `WORLD_PORTS` — [WPI 번호, 이름, 별칭들, 국가(영문), UN/LOCODE, 위도, 경도, 항만 규모]
 * 튜플 배열 하나. 객체 대신 배열을 쓰는 이유는 번들 크기 때문이다(3,800개 × 필드명).
 * 국가 한국어명은 `src/lib/ports/countryNamesKo.ts`가 따로 들고, 이 스크립트가
 * 빠진 국가가 없는지 확인한다.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { COUNTRY_KO } from "../../src/lib/ports/countryNamesKo.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const csvPath = process.argv[2] ?? join(here, "source/UpdatedPub150.trimmed.csv");
const outPath = join(root, "src", "lib", "ports", "worldPorts.data.ts");

/** 따옴표로 감싼 쉼표를 지키는 최소 CSV 파서 (WPI 발췌본은 8열뿐이다) */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") field += ch;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const SIZE_RANK = { "Very Small": 0, Small: 1, Medium: 2, Large: 3 };

/** 이름에 붙은 괄호 설명을 별칭으로 뽑는다 — "Chennai (Madras)" → Madras */
function parenthetical(name) {
  const out = [];
  for (const m of name.matchAll(/\(([^)]+)\)/g)) {
    const inner = m[1].trim();
    if (inner.length >= 3) out.push(inner);
  }
  return out;
}

function aliasesOf(name, alternate) {
  const out = new Set();
  for (const part of alternate.split(";")) {
    const a = part.trim();
    if (a) out.add(a);
  }
  for (const p of parenthetical(name)) out.add(p);
  return [...out];
}

function num(text) {
  const n = Number(String(text).trim());
  return Number.isFinite(n) ? n : null;
}

const rows = parseCsv(readFileSync(csvPath, "utf8").replace(/^\uFEFF/, ""));
const header = rows[0].map((h) => h.trim());
const col = (name) => {
  const i = header.indexOf(name);
  if (i < 0) throw new Error(`열을 찾지 못했습니다: ${name} (있는 열: ${header.join(", ")})`);
  return i;
};
const C = {
  number: col("Port Number"),
  name: col("Main Port Name"),
  alternate: col("Alternate Port Name"),
  locode: col("UN/LOCODE"),
  country: col("Country"),
  lat: col("Latitude"),
  lng: col("Longitude"),
  size: col("Harbor Size"),
};

const out = [];
const seen = new Set();
const countries = new Set();
let skipped = 0;

for (const r of rows.slice(1)) {
  const portNumber = num(r[C.number]);
  const name = (r[C.name] ?? "").trim();
  const country = (r[C.country] ?? "").trim();
  const lat = num(r[C.lat]);
  const lng = num(r[C.lng]);
  if (portNumber === null || !name || !country || lat === null || lng === null) {
    skipped += 1;
    continue;
  }
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    skipped += 1;
    continue;
  }
  const id = `wpi-${portNumber}`;
  if (seen.has(id)) {
    skipped += 1;
    continue;
  }
  seen.add(id);
  countries.add(country);
  const locode = (r[C.locode] ?? "").trim().replace(/\s+/g, "").toUpperCase();
  const size = SIZE_RANK[(r[C.size] ?? "").trim()] ?? 0;
  out.push([portNumber, name, aliasesOf(name, r[C.alternate] ?? "").join("|"), country, locode, lat, lng, size]);
}

const missingCountry = [...countries].filter((c) => !COUNTRY_KO[c]);
if (missingCountry.length) {
  console.error(
    `[world-ports] 국가 한국어명이 없습니다(${missingCountry.length}): ${missingCountry.join(", ")}\n` +
      "  src/lib/ports/countryNamesKo.ts에 추가한 뒤 다시 돌리세요.",
  );
  process.exit(1);
}

out.sort((a, b) => a[0] - b[0]);

const body = out.map((r) => `[${r[0]},${JSON.stringify(r[1])},${JSON.stringify(r[2])},${JSON.stringify(r[3])},${JSON.stringify(r[4])},${r[5]},${r[6]},${r[7]}]`).join(",\n");

const file = `/**
 * 자동 생성 파일 — 직접 고치지 마세요.
 *   node scripts/ports/build-world-ports.mjs
 *
 * 출처: NGA World Port Index (Pub. 150) 2025-11-21 판, FAO 미러 배포본.
 * 미국 정부 저작물(공개 영역)이며 배포본은 CC-BY-4.0으로 표시되어 있다.
 * 자세한 출처·표기: DATA_LICENSE.md
 *
 * 형식: [WPI 번호, 이름, 별칭("|" 구분), 국가(영문), UN/LOCODE, 위도, 경도, 항만 규모 0~3]
 */

export type WorldPortRow = readonly [
  number,
  string,
  string,
  string,
  string,
  number,
  number,
  number,
];

export const WORLD_PORTS_SOURCE = "NGA World Port Index (Pub. 150), 2025-11-21";

export const WORLD_PORTS: readonly WorldPortRow[] = [
${body},
];
`;

writeFileSync(outPath, file);
console.log(
  `[world-ports] ${outPath} — ${out.length}개 항구, ${countries.size}개 국가, 건너뜀 ${skipped}개, ` +
    `${(file.length / 1024).toFixed(0)}KB`,
);
