import { afterEach, describe, expect, it } from "vitest";
import {
  LANDING_ENTRY_FRESH_MS,
  chooseLampSurface,
  isLandingCurtainLifted,
  isLandingEntryFresh,
  isLiftingPhase,
  landingEntryAgeMs,
  markLandingCurtainLifted,
  nextLandingCurtainPhase,
  resetLandingCurtainEntryForTest,
  type LandingCurtainPhase,
} from "@/lib/landingCurtainEntry";

/**
 * 랜딩 막 진입 표 — "한 번 누르면 다시 덮이지 않는다"를 기계적으로 고정한다.
 * 진행률·리렌더는 표를 흔들지 못하고, 걷힘은 되감기지 않는다.
 */

afterEach(() => {
  resetLandingCurtainEntryForTest();
});

describe("랜딩 막 진입 상태", () => {
  it("준비 전에 누르면 예약이다 — 막은 아직 덮여 있다", () => {
    expect(nextLandingCurtainPhase("covered", { type: "click", ready: false })).toBe("queued");
  });

  it("준비된 뒤에 누르면 바로 걷는다", () => {
    expect(nextLandingCurtainPhase("covered", { type: "click", ready: true })).toBe("lifting");
  });

  it("예약해 둔 사람은 준비가 끝나면 클릭 없이도 걷는다", () => {
    expect(nextLandingCurtainPhase("queued", { type: "boot-ready" })).toBe("lifting");
  });

  it("로딩 진행률은 상태를 바꾸지 않는다 — 18%에서 88%가 돼도 덮임 그대로", () => {
    const phases: LandingCurtainPhase[] = ["covered", "queued", "lifting", "lifted"];
    for (const phase of phases) {
      expect(nextLandingCurtainPhase(phase, { type: "progress" })).toBe(phase);
    }
  });

  it("준비가 먼저 끝나도 사람이 누르기 전에는 걷지 않는다", () => {
    expect(nextLandingCurtainPhase("covered", { type: "boot-ready" })).toBe("covered");
  });

  it("예약 중에 다시 눌러도 예약은 유지되고, 준비가 끝났으면 그때 걷는다", () => {
    expect(nextLandingCurtainPhase("queued", { type: "click", ready: false })).toBe("queued");
    expect(nextLandingCurtainPhase("queued", { type: "click", ready: true })).toBe("lifting");
  });

  it("걷는 중에는 어떤 사건도 걷힘을 되돌리지 못한다", () => {
    for (const event of [
      { type: "progress" },
      { type: "boot-ready" },
      { type: "click", ready: false },
      { type: "click", ready: true },
    ] as const) {
      expect(nextLandingCurtainPhase("lifting", event)).toBe("lifting");
    }
  });

  it("걷힘 끝만이 걷힘을 끝내고, 그 뒤로는 종착점이다", () => {
    expect(nextLandingCurtainPhase("lifting", { type: "lift-finished" })).toBe("lifted");
    for (const event of [
      { type: "progress" },
      { type: "boot-ready" },
      { type: "click", ready: false },
      { type: "click", ready: true },
      { type: "lift-finished" },
    ] as const) {
      expect(nextLandingCurtainPhase("lifted", event)).toBe("lifted");
    }
  });

  it("걷힘이 시작되면 랜딩은 장식이다 — 클릭·포커스를 받지 않는다", () => {
    expect(isLiftingPhase("lifting")).toBe(true);
    expect(isLiftingPhase("lifted")).toBe(true);
    expect(isLiftingPhase("covered")).toBe(false);
    expect(isLiftingPhase("queued")).toBe(false);
  });
});

describe("랜딩 막 래치", () => {
  it("처음에는 걷지 않은 상태다", () => {
    expect(isLandingCurtainLifted()).toBe(false);
    expect(landingEntryAgeMs(1_000)).toBeNull();
    expect(isLandingEntryFresh(LANDING_ENTRY_FRESH_MS, 1_000)).toBe(false);
  });

  it("걷은 뒤에는 페이지 로드 내내 걷힌 상태이고, 처음 걷은 시각을 유지한다", () => {
    markLandingCurtainLifted(10_000);
    expect(isLandingCurtainLifted()).toBe(true);
    // 다시 기록해도 시각이 밀리지 않는다 — "입장 직후" 창이 재마운트로 늘어나지 않게.
    markLandingCurtainLifted(50_000);
    expect(landingEntryAgeMs(12_000)).toBe(2_000);
  });

  it("입장 직후 창 안에서만 접힌 탭으로 낸다", () => {
    markLandingCurtainLifted(10_000);
    expect(isLandingEntryFresh(LANDING_ENTRY_FRESH_MS, 10_000)).toBe(true);
    expect(isLandingEntryFresh(LANDING_ENTRY_FRESH_MS, 10_000 + LANDING_ENTRY_FRESH_MS)).toBe(true);
    expect(isLandingEntryFresh(LANDING_ENTRY_FRESH_MS, 10_001 + LANDING_ENTRY_FRESH_MS)).toBe(false);
  });
});

/**
 * 입장 직후 등불 — 누른 진입을 전체 화면 양피지가 다시 덮지 않도록 접힌 탭으로만 낸다.
 * 대신 모드 전환으로 일부러 다시 켠 등불은 사용자가 요청한 것이라 그대로 펼친다.
 */
describe("등불 면 고르기", () => {
  it("평소 첫 진입은 전체 화면 양피지다", () => {
    expect(
      chooseLampSurface({ forceModeSwitch: false, lampWasFolded: false, entryJustHappened: false }),
    ).toBe("parchment");
  });

  it("랜딩 막을 막 걷힌 창이면 접힌 탭으로만 낸다", () => {
    expect(
      chooseLampSurface({ forceModeSwitch: false, lampWasFolded: false, entryJustHappened: true }),
    ).toBe("folded");
  });

  it("이미 접힌 기록이 있으면 다시 덮지 않는다", () => {
    expect(
      chooseLampSurface({ forceModeSwitch: false, lampWasFolded: true, entryJustHappened: false }),
    ).toBe("folded");
  });

  it("모드 전환으로 일부러 켰으면 입장 직후여도 펼친다", () => {
    expect(
      chooseLampSurface({ forceModeSwitch: true, lampWasFolded: true, entryJustHappened: true }),
    ).toBe("parchment");
  });
});
