import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

/**
 * 하단 기둥 슬림화 (2026-12-26, 필성 지시) — 화면 렌더가 아니라 연결을 본다(이 저장소의 다른 구조
 * 테스트와 같은 방식). 지키려는 것은 넷이다.
 *  ① 기본은 접힘 — 레이어 칩·시간 막대는 「레이어 · 상태」 단추로만 펼친다
 *  ② 접혀도 실시간 수신 띠·1차 출처 상태줄·면책 줄은 그대로 있다(삭제 아님)
 *  ③ 첫 방문 투어 중에는 투어가 레이어 칩(`#external-layer-chips`)을 찾으므로 자동으로 펴 둔다
 *  ④ e2e 스모크는 칩을 누르기 전에 펼침 단추를 먼저 누른다
 */
describe("하단 기둥 슬림화 — DashboardOverlayHost", () => {
  const host = read("./DashboardOverlayHost.tsx");

  it("접힘이 기본이고, 첫 방문 투어 중에는 자동으로 펴진다", () => {
    expect(host).toContain("const [bottomDockOpen, setBottomDockOpen] = useState(false);");
    expect(host).toContain("const bottomDockExpanded = bottomDockOpen || showFirstVisitTour;");
  });

  it("기둥에 접힘 상태 속성과 펼침 단추(aria-expanded·aria-controls)를 단다", () => {
    expect(host).toContain("data-bottom-slim={bottomDockExpanded ? \"open\" : \"closed\"}");
    expect(host).toContain("data-bottom-slim-summary");
    expect(host).toContain("data-bottom-slim-toggle");
    expect(host).toContain("aria-expanded={true}");
    expect(host).toContain("aria-expanded={false}");
    expect(host).toContain('aria-controls="bottom-slim-full"');
    expect(host).toContain('id="bottom-slim-full"');
  });

  it("실시간 수신 띠·면책 줄은 접힘과 펼침 모두에서 렌더된다", () => {
    // liveTelemetry와 LegalDisclaimerFooter는 조건 분기 바깥(두 상태 공용)에 있다
    const openIdx = host.indexOf("data-bottom-slim={bottomDockExpanded");
    const tail = host.slice(openIdx);
    expect(tail.split("{liveTelemetry}").length - 1).toBe(2);
    expect(tail).toContain("<LegalDisclaimerFooter lang={labelLanguage} />");
    // 레이어 칩·시간 막대는 펼침 쪽(`#bottom-slim-full`)에만 있다
    const fullIdx = tail.indexOf('id="bottom-slim-full"');
    expect(fullIdx).toBeGreaterThan(-1);
    expect(tail).toContain("{externalLayerChips}");
    expect(tail.indexOf("{externalLayerChips}")).toBeGreaterThan(fullIdx);
    expect(tail.split("{externalLayerChips}").length - 1).toBe(1);
    expect(tail.split("<TimeScrubberBar").length - 1).toBe(1);
    expect(tail.indexOf("<TimeScrubberBar")).toBeGreaterThan(fullIdx);
  });
});

describe("하단 기둥 슬림화 — globals.css", () => {
  const css = read("../../app/globals.css");

  it("접힘 상태에서 상태 띠·1차 출처 알약의 판·그림자·여백을 걷어 한 줄로 만든다", () => {
    expect(css).toMatch(
      /\[data-bottom-slim="closed"\] \[data-live-telemetry-strip\],\s*\[data-bottom-slim="closed"\] \[data-pipeline-health-toggle\]\s*\{[^}]*border-color:\s*transparent[^}]*background:\s*transparent[^}]*box-shadow:\s*none/,
    );
  });
});

describe("e2e 스모크 — 펼친 뒤 칩을 누른다", () => {
  const spec = read("../../../e2e/smoke.spec.ts");

  it("접힘 단추를 누르는 도우미를 거친다", () => {
    expect(spec).toContain("data-bottom-slim-toggle");
    expect(spec).toMatch(/ensureBottomDockExpanded\(page\)/);
  });
});
