import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NEWS_LAYER_SOURCE_CATALOG } from "@/data/sourceCatalog";
import { YAHOO_FINANCE_COMMERCIAL_STANCE } from "@/lib/commercial/yahooFinanceNotice";

/**
 * 노란불 4 — Yahoo Finance 는 상업 티어에서 **끄지 않았다**(시장 보드 유지).
 * 대신 ① 카탈로그가 license-required 로 남아 빌드 게이트가 막고 ② 호출 모듈마다 경고 주석이 붙어 있고
 * ③ docs/commercial-licensing.md 가 현재 상태와 교체 필요 사항을 정직하게 적고 있는지를 고정한다.
 */
const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Yahoo Finance 상업화 기준 (노란불 4)", () => {
  it("의도된 기준값: 런타임 차단 없음 · 카탈로그 레이어 2개 · 교체 원천 명시", () => {
    expect(YAHOO_FINANCE_COMMERCIAL_STANCE.runtimeGate).toBe("none");
    expect([...YAHOO_FINANCE_COMMERCIAL_STANCE.sourceLayerIds]).toEqual([
      "market-quotes-yahoo",
      "market-quotes-sp500",
    ]);
    expect(YAHOO_FINANCE_COMMERCIAL_STANCE.replacement).toContain("FRED");
    expect(YAHOO_FINANCE_COMMERCIAL_STANCE.sourceMarker).toBe("COMMERCIAL-WARNING(yahoo-finance)");
  });

  it("sourceCatalog 의 두 레이어가 license-required + 사유(commercialNote) 로 남아 있다", () => {
    for (const layerId of YAHOO_FINANCE_COMMERCIAL_STANCE.sourceLayerIds) {
      const note = NEWS_LAYER_SOURCE_CATALOG.find((n) => n.layerId === layerId);
      expect(note, `${layerId} 가 카탈로그에 없다`).toBeTruthy();
      expect(note!.commercialUse).toBe("license-required");
      expect(note!.commercialNote?.trim()).toBeTruthy();
    }
  });

  it("Yahoo 호출 모듈 5개에 상업 티어 경고 주석 마커가 남아 있다", () => {
    for (const rel of YAHOO_FINANCE_COMMERCIAL_STANCE.sourceFiles) {
      const src = read(rel);
      expect(src.includes(YAHOO_FINANCE_COMMERCIAL_STANCE.sourceMarker), `${rel} 주석 마커 없음`).toBe(true);
      expect(src).toContain("yahooFinanceNotice");
    }
  });

  it("문서가 현재 상태 · 교체 필요 사항을 적고 있다 (끄지 않은 이유 포함)", () => {
    const doc = read("docs/commercial-licensing.md");
    expect(doc).toContain("노란불 4 — Yahoo Finance");
    expect(doc).toContain("끄지 않음");
    expect(doc).toContain("market-quotes-yahoo");
    expect(doc).toContain("market-quotes-sp500");
    expect(doc).toContain("FRED_API_KEY");
    expect(doc).toContain("Databento");
    // 문서의 야후 절 안에 교체 필요 사항이 있어야 한다
    const start = doc.indexOf("노란불 4 — Yahoo Finance");
    const section = doc.slice(start, start + 3000);
    expect(section).toContain("교체 필요 사항");
  });
});
