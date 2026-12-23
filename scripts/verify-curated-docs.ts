#!/usr/bin/env node
/**
 * 큐레이션한 과거 조약·팩트시트의 원문 주소가 아직 살아 있는지 다시 확인한다.
 * 정부 사이트는 봇을 막기도 하고(403) 문서를 옮기기도 해서, 시드에 넣은 주소를 주기적으로 확인해야 한다.
 *
 *   npm run docs:curated:verify            # 확인만 하고 표를 찍는다(하나라도 200이 아니면 exit 1)
 *   npm run docs:curated:verify -- --write  # 같은 표를 docs/curated-diplomatic-docs-verification.md에 쓴다
 *
 * 브라우저 User-Agent를 쓴다 — state.gov·un.org 등은 기본 curl UA를 403으로 막는다(문서가 없어서가 아니다).
 * PDF는 Content-Type이 application/pdf인지까지 본다(로그인·차단 HTML을 200으로 받는 경우를 거른다).
 */
import fs from "node:fs";
import path from "node:path";
import { CURATED_DOCS } from "../src/lib/officialDocs/curatedDocs";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const TIMEOUT_MS = 60_000;

type Result = { label: string; url: string; status: number; type: string; bytes: number; ok: boolean; note?: string };

async function check(label: string, url: string, wantPdf: boolean): Promise<Result> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": UA, Accept: wantPdf ? "application/pdf,*/*" : "text/html,application/xhtml+xml,*/*" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await res.arrayBuffer().catch(() => new ArrayBuffer(0));
    const type = res.headers.get("content-type") ?? "";
    const isPdf = /application\/pdf/i.test(type);
    const ok = res.ok && (!wantPdf || isPdf) && body.byteLength > 0;
    return { label, url, status: res.status, type: type.split(";")[0] ?? "", bytes: body.byteLength, ok };
  } catch (error) {
    return {
      label,
      url,
      status: 0,
      type: "",
      bytes: 0,
      ok: false,
      note: error instanceof Error ? error.message.slice(0, 80) : String(error).slice(0, 80),
    };
  }
}

function row(r: Result): string {
  const size = r.bytes > 0 ? `${Math.max(1, Math.round(r.bytes / 1024))} KB` : "-";
  return `| ${r.label} | ${r.status || "실패"} | ${r.type || "-"} | ${size} | ${r.ok ? "OK" : `확인 필요${r.note ? ` (${r.note})` : ""}`} | <${r.url}> |`;
}

async function main(): Promise<void> {
  const results: Result[] = [];
  for (const doc of CURATED_DOCS) {
    const name = doc.titleKo;
    results.push(await check(`${name} · 원문 페이지`, doc.url, false));
    if (doc.pdfUrl) results.push(await check(`${name} · PDF`, doc.pdfUrl, true));
  }

  const failed = results.filter((r) => !r.ok);
  const header = [
    "| 문서 | HTTP | 형식 | 크기 | 결과 | 주소 |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  const table = [...header, ...results.map(row)].join("\n");
  const summary = `${results.length - failed.length}/${results.length} 주소가 200으로 열렸습니다.`;
  console.log(table);
  console.log(`\n${summary}`);

  if (process.argv.includes("--write")) {
    const target = path.join(__dirname, "..", "docs", "curated-diplomatic-docs-verification.md");
    const stamp = new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";
    const body = [
      "<!-- 생성물: npm run docs:curated:verify -- --write -->",
      "# 과거 외교문서 시드 원문 주소 확인",
      "",
      `확인 시각: ${stamp}`,
      "",
      "브라우저 User-Agent로 GET 요청을 보내 상태·형식·크기를 기록했습니다. PDF는 Content-Type이 application/pdf인지도 확인했습니다.",
      "정부 사이트는 응답이 느리거나(수에즈운하청은 안내 페이지가 1분 넘게 응답하지 않을 때가 있어 PDF를 원문 주소로 씀) 봇을 막기도 하므로, 실패는 \"문서가 없다\"가 아니라 \"이 시점에 이 환경에서 열리지 않았다\"는 뜻입니다.",
      "",
      table,
      "",
      summary,
      "",
    ].join("\n");
    fs.writeFileSync(target, body, "utf8");
    console.log(`[docs:curated:verify] ${path.relative(process.cwd(), target)} 기록`);
  }

  if (failed.length > 0) process.exitCode = 1;
}

void main();
