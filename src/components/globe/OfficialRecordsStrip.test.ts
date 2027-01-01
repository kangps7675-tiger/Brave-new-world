import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OfficialRecordsStrip, OFFICIAL_STRIP_LIMIT, selectOfficialRecordsForStrip } from "./OfficialRecordsStrip";
import type { OfficialRecord } from "@/lib/officialRecords";

function rec(over: Partial<OfficialRecord>): OfficialRecord {
  return {
    id: "fr:1",
    docNumber: "2026-1",
    agency: "Federal Register",
    source: "Federal Register",
    sourceId: "federal-register",
    publishedAt: "2026-12-18T00:00:00.000Z",
    tier: 1,
    importanceTier: 1,
    title: "notice",
    summary: "",
    excerpt: "",
    sourceUrl: "https://www.federalregister.gov/documents/2026/12/18/2026-1/x",
    countries: [],
    matchedKeywords: [],
    ...over,
  };
}

describe("공식 원문 A4 진입점", () => {
  it("받은 문서가 없으면 빈 줄도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(OfficialRecordsStrip, { en: false }))).toBe("");
    expect(renderToStaticMarkup(createElement(OfficialRecordsStrip, { en: true }))).toBe("");
  });

  it("사건 파일 머리말과 공식 문서 탭에 한 번에 여는 진입점이 붙어 있다", () => {
    const dossier = readFileSync(new URL("./ParchmentDossier.tsx", import.meta.url), "utf8");
    expect(dossier).toContain("<OfficialRecordA4Button en={en} item={item} />");
    // 2026-12-26: 공식 기록 선반은 우측에서 하단 서랍 「자료·보고서」 → 「보고서함」 알약으로 옮겼다
    const drawer = readFileSync(new URL("./desk/SignalDrawerSections.tsx", import.meta.url), "utf8");
    expect(drawer).toContain("<OfficialRecordsStrip en={en} />");
  });

  it("1등급 원문은 BIS → 급한 항목 → 국방부 계약·UN·IAEA → 나머지 순으로 세운다", () => {
    const rows: OfficialRecord[] = [
      rec({ id: "fr:old", publishedAt: "2026-12-18T01:00:00.000Z" }),
      rec({ id: "dod-contracts:1", sourceId: "dod-contracts", source: "U.S. DoD Contracts", publishedAt: "2026-12-18T22:00:00.000Z" }),
      rec({ id: "unsc:SC1", sourceId: "unsc", source: "UN Security Council", urgent: true, publishedAt: "2026-12-18T23:00:00.000Z" }),
      rec({
        id: "fr:bis",
        bisExportControl: { matched: true, entityList: true, topics: ["entity-list"], score: 5 },
        publishedAt: "2026-12-17T00:00:00.000Z",
      }),
      rec({ id: "iaea:1", sourceId: "iaea", source: "IAEA", publishedAt: "2026-12-18T10:00:00.000Z" }),
      rec({ id: "tier2", tier: 2 as never }),
    ];
    const out = selectOfficialRecordsForStrip(rows);
    expect(out.map((r) => r.id)).toEqual(["fr:bis", "unsc:SC1", "dod-contracts:1", "iaea:1", "fr:old"]);
  });

  it("줄에는 최대 8건만 세운다", () => {
    const rows = Array.from({ length: 12 }, (_, i) =>
      rec({ id: `fr:${i}`, publishedAt: `2026-12-${String(18 - i).padStart(2, "0")}T00:00:00.000Z` }),
    );
    expect(selectOfficialRecordsForStrip(rows)).toHaveLength(OFFICIAL_STRIP_LIMIT);
    expect(OFFICIAL_STRIP_LIMIT).toBe(8);
  });

  it("처음부터 창을 자동으로 열지 않는다", () => {
    const strip = readFileSync(new URL("./OfficialRecordsStrip.tsx", import.meta.url), "utf8");
    const button = readFileSync(new URL("./OfficialRecordA4Button.tsx", import.meta.url), "utf8");
    expect(strip).toContain("useState<number | null>(null)");
    expect(button).toContain("useState(false)");
  });
});
