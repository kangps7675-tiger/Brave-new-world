import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  FIRST_VISIT_TOUR_STEPS,
  FIRST_VISIT_TOUR_KEY,
  clearFirstVisitTourDone,
  markFirstVisitTourDone,
  readFirstVisitTourDone,
  tourStepCopy,
} from "@/lib/firstVisitTour";
import { NUDGE_REGISTRY, resetOnboarding } from "@/lib/onboardingBudget";

function installMemoryStorage() {
  const mem = () => {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
      setItem: (k: string, v: string) => {
        map.set(String(k), String(v));
      },
      removeItem: (k: string) => {
        map.delete(String(k));
      },
      clear: () => map.clear(),
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
    };
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: mem(),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    value: mem(),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "window", {
    value: globalThis,
    configurable: true,
    writable: true,
  });
}

describe("first-visit tour done flag (localStorage)", () => {
  beforeEach(() => {
    installMemoryStorage();
    resetOnboarding();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("remembers a finished tour", () => {
    expect(readFirstVisitTourDone()).toBe(false);
    markFirstVisitTourDone();
    expect(readFirstVisitTourDone()).toBe(true);
    expect(localStorage.getItem(FIRST_VISIT_TOUR_KEY)).toBe("1");
  });

  it("clearFirstVisitTourDone allows manual replay", () => {
    markFirstVisitTourDone();
    clearFirstVisitTourDone();
    expect(readFirstVisitTourDone()).toBe(false);
  });
});

describe("FIRST_VISIT_TOUR_STEPS chrome alignment", () => {
  const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");
  /** 각 선택자가 실제로 그려지는 파일 — 옛 화면 선택자(묻기·세 렌즈·레이어 칩·오늘 한눈에)가 돌아오면 깨진다 */
  const SELECTOR_SOURCE: Record<string, { file: string; needle: string }> = {
    "#map-globe-section": { file: "src/components/GlobeDashboard.tsx", needle: 'id="map-globe-section"' },
    "[data-flash-verdict-summary]": { file: "src/components/globe/LiveFlashDesk.tsx", needle: "data-flash-verdict-summary" },
    "[data-live-flash-desk]": { file: "src/components/globe/LiveFlashDesk.tsx", needle: "data-live-flash-desk" },
    "[data-left-icon-dock]": { file: "src/components/globe/LeftIconDock.tsx", needle: "data-left-icon-dock" },
    "[data-mode-selector]": { file: "src/components/globe/ModeSelectorDropdown.tsx", needle: "data-mode-selector" },
    "#app-hover-nav": { file: "src/components/HoverNav.tsx", needle: 'id="app-hover-nav"' },
    "#bottom-intel-compact": { file: "src/components/BottomIntelStack.tsx", needle: 'id="bottom-intel-compact"' },
    "#chrome-menu-peep": { file: "src/components/globe/DashboardTopChrome.tsx", needle: 'triggerId="chrome-menu-peep"' },
  };

  it("targets only selectors the current screen renders", () => {
    for (const step of FIRST_VISIT_TOUR_STEPS) {
      const src = SELECTOR_SOURCE[step.targetSelector];
      expect(src, `${step.id} → ${step.targetSelector}`).toBeDefined();
      expect(read(src!.file)).toContain(src!.needle);
    }
  });

  it("drops the retired chrome", () => {
    const selectors = FIRST_VISIT_TOUR_STEPS.map((s) => s.targetSelector);
    for (const dead of [
      "#ask-layers-button",
      "#view-mode-switcher",
      "#external-layer-chips",
      "#macro-briefing-toggle",
      "#exploration-theater-dropdown",
      "#feature-guide-button",
    ]) {
      expect(selectors).not.toContain(dead);
    }
    const ko = FIRST_VISIT_TOUR_STEPS.map((s) => s.bodyKo).join(" ");
    expect(ko).not.toMatch(/묻기|지경학|3D 라이브|오늘 한눈에/);
  });

  it("explains the four verdicts in the words the panel uses (ko)", () => {
    const step = FIRST_VISIT_TOUR_STEPS.find((s) => s.id === "verdict")!;
    const { body } = tourStepCopy(step, "ko");
    for (const label of ["확인", "유력", "단독 보도", "자료 없음"]) expect(body).toContain(label);
  });

  it("names the four modes and their keys (ko)", () => {
    const step = FIRST_VISIT_TOUR_STEPS.find((s) => s.id === "mode")!;
    const { body } = tourStepCopy(step, "ko");
    for (const label of ["예측", "인프라", "분쟁", "시장", "1·2·3·4"]) expect(body).toContain(label);
  });

  it("has no emoji in tour copy", () => {
    const all = FIRST_VISIT_TOUR_STEPS.flatMap((s) => [s.titleKo, s.titleEn, s.bodyKo, s.bodyEn]).join(" ");
    expect(all).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe("onboardingBudget chromeCoach", () => {
  it("chromeCoach is not eager", () => {
    expect(NUDGE_REGISTRY.chromeCoach.eager).toBeFalsy();
  });
});
