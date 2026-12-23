#!/usr/bin/env node
// UCDP GED 확정판 전체(1989~)를 받아 '달마다 (사건 수, 사망자)'로 줄여 저장한다.
//   node scripts/fetch-ucdp-history.js      (= npm run data:ucdp-history)
// 토큰: .env / .env.local 의 UCDP_ACCESS_TOKEN (월 단위 API와 같은 값)
// 결과: src/data/ucdp-ged-history.json — 연·10년 화면(/api/ucdp-annual)이 이 파일을 합산한다.
// 월 단위 화면과 같은 규칙: 달은 date_start(없으면 date_end), 사망자는 best, 같은 id는 한 번만.
const fs = require("fs");
const path = require("path");

const VERSION = process.env.UCDP_GED_VERSION || "26.1";
const PAGE_SIZE = 1000;
const OUT = path.join(__dirname, "..", "src", "data", "ucdp-ged-history.json");

function readToken() {
  if (process.env.UCDP_ACCESS_TOKEN) return process.env.UCDP_ACCESS_TOKEN.trim();
  for (const name of [".env.local", ".env"]) {
    const p = path.join(__dirname, "..", name);
    if (!fs.existsSync(p)) continue;
    const line = fs.readFileSync(p, "utf8").split(/\r?\n/).find((l) => l.trim().startsWith("UCDP_ACCESS_TOKEN="));
    if (line) {
      const v = line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
      if (v) return v;
    }
  }
  return "";
}

const monthOf = (raw) => {
  const m = /^(\d{4})-(\d{2})/.exec(String(raw ?? "").trim());
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${m[2]}` : null;
};

async function fetchPage(token, page) {
  const url = `https://ucdpapi.pcr.uu.se/api/gedevents/${VERSION}?pagesize=${PAGE_SIZE}&page=${page}`;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const res = await fetch(url, { headers: { "x-ucdp-access-token": token, Accept: "application/json" } });
    if (res.status === 401 || res.status === 403) throw new Error(`UCDP 인증 실패 (HTTP ${res.status})`);
    if (res.ok) return res.json();
    if (attempt === 4) throw new Error(`UCDP 요청 실패 (HTTP ${res.status}) page=${page}`);
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
}

async function main() {
  const token = readToken();
  if (!token) {
    console.error("UCDP_ACCESS_TOKEN 이 없습니다. .env.local 에 채운 뒤 다시 실행하세요.");
    process.exit(1);
  }
  const months = {};
  const seen = new Set();
  const first = await fetchPage(token, 1);
  const totalPages = Number(first.TotalPages) || 1;
  console.log(`[ucdp-history] GED ${VERSION}: ${first.TotalCount} 건, ${totalPages} 쪽`);
  for (let page = 1; page <= totalPages; page += 1) {
    const json = page === 1 ? first : await fetchPage(token, page);
    for (const row of json.Result || []) {
      const month = monthOf(row.date_start) || monthOf(row.date_end);
      if (!month) continue;
      const key = row.id != null ? `id:${row.id}` : `${month}|${row.date_start}|${row.best}|${row.country}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const best = Number(row.best);
      const m = (months[month] ||= { events: 0, deaths: 0 });
      m.events += 1;
      m.deaths += Number.isFinite(best) && best > 0 ? Math.round(best) : 0;
    }
    if (page % 20 === 0 || page === totalPages) console.log(`[ucdp-history] ${page}/${totalPages}`);
  }
  const sorted = Object.fromEntries(Object.entries(months).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString().slice(0, 10), version: VERSION, months: sorted }, null, 1) + "\n");
  console.log(`[ucdp-history] ${Object.keys(sorted).length}개 달, ${seen.size}건 → ${path.relative(process.cwd(), OUT)}`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
