import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isLiveGeoFeedPollingPaused } from "./useLiveGeoFeedPolling";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const src = read("./useLiveGeoFeedPolling.ts");

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubDocument({ hidden = false, covered = false }: { hidden?: boolean; covered?: boolean }) {
  const doc = {
    hidden,
    querySelector: vi.fn((selector: string) =>
      covered && selector === '[data-landing-covered="true"]' ? ({} as Element) : null,
    ),
  };
  vi.stubGlobal("document", doc);
  return doc;
}

describe("useLiveGeoFeedPolling — 비가시·랜딩 덮개 아래 지오피드 폴링 정지", () => {
  it("탭이 보이고 랜딩 덮개가 없으면 폴링하지 않는다(정상)", () => {
    const doc = stubDocument({ hidden: false, covered: false });
    expect(isLiveGeoFeedPollingPaused()).toBe(false);
    expect(doc.querySelector).toHaveBeenCalledWith('[data-landing-covered="true"]');
  });

  it("탭이 숨겨져 있으면(document.hidden) 폴링을 멈춘다", () => {
    stubDocument({ hidden: true, covered: false });
    expect(isLiveGeoFeedPollingPaused()).toBe(true);
  });

  it("랜딩이 지구본을 덮고 있으면([data-landing-covered=\"true\"]) 폴링을 멈춘다", () => {
    const doc = stubDocument({ hidden: false, covered: true });
    expect(isLiveGeoFeedPollingPaused()).toBe(true);
    expect(doc.querySelector).toHaveBeenCalledWith('[data-landing-covered="true"]');
  });

  it("document가 없는 SSR 환경에서는 멈추지 않는다", () => {
    vi.stubGlobal("document", undefined);
    expect(isLiveGeoFeedPollingPaused()).toBe(false);
  });

  it("document.hidden(visibilitychange)과 [data-landing-covered] 속성 변화를 구독해 복귀 시 재개한다", () => {
    expect(src).toContain('const LANDING_COVERED_SELECTOR = \'[data-landing-covered="true"]\';');
    expect(src).toContain("document.hidden");
    expect(src).toContain("document.addEventListener(\"visibilitychange\", sync)");
    expect(src).toContain("document.removeEventListener(\"visibilitychange\", sync)");
    expect(src).toContain("new MutationObserver(");
    expect(src).toContain("attributes: true");
    expect(src).toContain("attributeFilter: [\"data-landing-covered\"]");
    expect(src).toContain("childList: true");
    expect(src).toContain("subtree: true");
    expect(src).toContain("observer.disconnect()");
    // 정지 상태가 바뀌면 effect 의존성(paused)이 다시 돌아 네트워크 요청이 재개된다
    expect(src).toContain("const PAUSED = () => pausedRef.current;");
  });

  it("모든 폴링 effect가 enabled·paused 게이트와 의존성을 갖는다", () => {
    // 13개 폴링 effect + 구독 effect 1개 = 14개 effect 블록
    const effectBlocks = src.split("useEffect(() => {").slice(1);
    expect(effectBlocks.length).toBe(14);
    const pollingDeps: string[] = [];
    for (const block of effectBlocks) {
      const start = block.indexOf("\n  }, [");
      expect(start).toBeGreaterThan(-1);
      const end = block.indexOf("]);", start);
      const deps = block.slice(start, end);
      if (deps.replace(/\s/g, "") === "},[") continue; // 구독 effect(deps [])
      pollingDeps.push(deps);
    }
    expect(pollingDeps.length).toBe(13);
    for (const deps of pollingDeps) {
      expect(deps).toContain("enabled");
      expect(deps).toContain("paused");
    }
    expect((src.match(/if \(!enabled \|\| paused/g) ?? []).length).toBe(13);
    // refresh* 콜백도 정지 중에는 요청을 보내지 않는다
    expect((src.match(/if \(OFF\(\) \|\| PAUSED\(\)\) return;/g) ?? []).length).toBe(7);
  });
});
