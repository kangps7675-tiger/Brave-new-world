import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 2차 배선 계약 검사 — ②(BGP 경로 이상 · AIS 끄기) · ③(공역 텅 빔 · 레이스트랙 원형 체공) 4개
 * 기존 API 가 하단 서랍 시그널 「조기경보」 패널에 실제로 붙어 있는지 소스로 확인한다.
 *  - 라우트 4종은 그대로 두고 `fetchClientJson`(TTL 공유 캐시 + single-flight)으로만 읽는다.
 *  - 주기 폴링·새 유료 API·LLM·소리 없음.
 *  - 좌표 있는 항목만 `onFlyToCoords` 로 지도 flyTo.
 */

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

describe("②·③ 레이어 4종 — 하단 서랍 「조기경보」 배선", () => {
  it("SignalDrawerSections 의 조기경보 블록이 EarlyWarningLayersPanel 을 그린다", () => {
    const sections = read("./desk/SignalDrawerSections.tsx");
    expect(sections).toContain('import { EarlyWarningLayersPanel } from "@/components/globe/EarlyWarningLayersPanel"');
    expect(sections).toContain("data-desk-early-warning");
    expect(sections).toContain("<EarlyWarningLayersPanel");
    expect(sections).toContain("enabled={pill === \"early\"}");
    expect(sections).toContain("onFlyToCoords={onFlyToCoords}");
    // 1차 배선 패널은 그대로 남는다
    expect(sections).toContain("<UnifiedPreEventTimelinePanel");
    // 조기경보 블록 안에 있다
    const start = sections.indexOf("data-desk-early-warning");
    expect(start).toBeGreaterThan(-1);
    expect(sections.slice(start, start + 1400)).toContain("<EarlyWarningLayersPanel");
  });

  it("어댑터는 기존 라우트 4종만 가리킨다", () => {
    const lib = read("../../lib/earlyWarningLayers.ts");
    expect(lib).toContain('"/api/layers/bgp-anomaly"');
    expect(lib).toContain('"/api/layers/ais-going-dark"');
    expect(lib).toContain('"/api/layers/airspace-emptying"');
    expect(lib).toContain('"/api/layers/racetrack-patterns"');
    expect(lib.toLowerCase()).not.toContain("anthropic");
    expect(lib).not.toMatch(/https?:\/\//);
  });

  it("패널은 fetchClientJson 공유 캐시로만 읽고 주기 폴링을 하지 않는다", () => {
    const panel = read("./EarlyWarningLayersPanel.tsx");
    expect(panel).toContain("fetchClientJson");
    expect(panel).toContain("EARLY_LAYER_ENDPOINTS");
    expect(panel).toContain("EARLY_LAYER_TTL_MS");
    expect(panel).toContain("buildEarlyLayerSections");
    expect(panel).not.toMatch(/\bsetInterval\b/);
    expect(panel).not.toMatch(/[^A-Za-z]fetch\s*\(/);
    expect(panel).not.toMatch(/XMLHttpRequest/);
    expect(panel).not.toMatch(/\.(map|forEach)\(\s*async/);
    expect(panel.toLowerCase()).not.toContain("anthropic");
  });

  it("좌표 있는 항목만 누를 수 있는 flyTo 버튼이 된다", () => {
    const panel = read("./EarlyWarningLayersPanel.tsx");
    expect(panel).toContain("const flyable = item.coords != null && onFlyToCoords != null;");
    expect(panel).toContain("onFlyToCoords?.(item.coords!.lat, item.coords!.lng)");
    expect(panel).toContain("data-early-layer-flyto-button");
    expect(panel).toContain("data-early-layer-flyto={item.coords ? \"true\" : \"false\"}");
  });

  it("새 파일에 가짜 데이터·투자 권유·소리 활성화가 없다", () => {
    for (const file of [
      "../../lib/earlyWarningLayers.ts",
      "./EarlyWarningLayersPanel.tsx",
    ]) {
      const src = read(file);
      expect(src, file).not.toMatch(/매수|매도|투자\s*권유/);
      expect(src, file).not.toMatch(/new\s+Audio\s*\(|playSound|\.play\s*\(/);
      expect(src, file).not.toMatch(/sample\s*data|mockData|fakeData/i);
    }
  });
});
