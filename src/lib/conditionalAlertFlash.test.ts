import { beforeEach, describe, expect, it } from "vitest";
import { activateFlashBanner } from "@/components/globe/FlashAlertOverlay";
import { conditionalFeedNeeds } from "@/components/globe/ConditionalAlertsWatcher";
import {
  FLASH_NEWS_REASON,
  flashTone,
  resetFlashAlert,
  type FlashAlert,
} from "@/lib/flashAlert";
import {
  getConditionalRulesPanelRequest,
  resetConditionalRulesPanel,
} from "@/lib/conditionalRulesFocus";
import {
  addConditionalRule,
  getConditionalRulesSnapshot,
  markConditionalRuleTriggered,
  removeConditionalRule,
  resetConditionalRulesStoreForTests,
  setConditionalRuleEnabled,
} from "@/lib/conditionalRulesStore";
import type { ConditionalRule } from "@/lib/conditionalAlertRules";

function rule(id: string): ConditionalRule {
  return {
    id,
    label: id,
    enabled: true,
    createdAt: 0,
    cooldownMs: 4 * 3_600_000,
    lastTriggeredAt: null,
    triggerCount: 0,
    presetId: null,
    legs: [{ kind: "strait", straitId: "hormuz", op: "<=", thresholdPct: -20 }],
  };
}

describe("교차 조건 경보와 Flash 연결", () => {
  beforeEach(() => {
    resetFlashAlert();
    resetConditionalRulesPanel();
    resetConditionalRulesStoreForTests();
  });

  it("교차 조건 경보는 하늘색(rule) 톤이고 «내 조건» 분류를 갖는다", () => {
    expect(FLASH_NEWS_REASON.rule).toEqual({ ko: "교차 조건 경보", en: "Cross-condition alert" });
    expect(flashTone({ kind: "breaking", category: "rule" })).toBe("rule");
    // 실물 시장 급변이 어떤 분류보다 먼저다
    expect(flashTone({ kind: "market_surge", category: "rule" })).toBe("violet");
  });

  it("배너를 누르면 시장 보드의 조건 칸 열기를 요청한다 — 사건 파일을 열지 않는다", () => {
    const alert: FlashAlert = {
      id: "breaking:1",
      kind: "breaking",
      title: "조건 발동 · 호르무즈 봉쇄 신호 — −41.2% / 58.0%",
      source: "CrossCheckGlobe · 조건 경보",
      category: "rule",
      market: null,
      macro: null,
      marketSurge: null,
      lat: null,
      lng: null,
      at: 1,
    };
    let dossierOpened = false;
    activateFlashBanner(alert, { onOpenBreakingDossier: () => (dossierOpened = true) });
    expect(getConditionalRulesPanelRequest()).not.toBeNull();
    expect(dossierOpened).toBe(false);
  });

  it("감시자는 켜 둔 규칙이 쓰는 피드만 받는다", () => {
    const needs = conditionalFeedNeeds([
      {
        ...rule("a"),
        legs: [
          { kind: "strait", straitId: "hormuz", op: "<=", thresholdPct: -20 },
          { kind: "market", marketId: "m1", keywords: [], op: ">=", thresholdPct: 55 },
        ],
      },
      { ...rule("b"), legs: [{ kind: "dispatch", topic: "arms", maxAgeHours: 48 }] },
    ]);
    expect(needs.straits).toBe(true);
    expect(needs.arms).toBe(true);
    expect(needs.official).toBe(false);
    expect(needs.power).toBe(false);
    expect(needs.gas).toBe(false);
    expect(needs.macro).toBe(false);
    expect(needs.assets).toBe(false);

    const offNeeds = conditionalFeedNeeds([{ ...rule("c"), enabled: false }]);
    expect(Object.values(offNeeds).every((value) => value === false)).toBe(true);
  });
});

describe("규칙 저장소", () => {
  beforeEach(() => {
    resetConditionalRulesStoreForTests();
  });

  it("무료 한도를 넘으면 저장하지 않고 이유를 돌려준다", () => {
    expect(addConditionalRule(rule("a"), false).ok).toBe(true);
    expect(addConditionalRule(rule("b"), false).ok).toBe(true);
    const third = addConditionalRule(rule("c"), false);
    expect(third.ok).toBe(false);
    expect(third).toMatchObject({ reason: "limit" });
    expect(getConditionalRulesSnapshot().map((row) => row.id)).toEqual(["a", "b"]);

    // 베타 테스터(프로 미리보기)는 같은 브라우저에서도 더 만들 수 있다
    expect(addConditionalRule(rule("c"), true).ok).toBe(true);
  });

  it("발동을 기록하면 쉬는 시간이 시작되고, 다시 켜면 그 표시가 지워진다", () => {
    addConditionalRule(rule("a"), false);
    const updated = markConditionalRuleTriggered("a", 1_000);
    expect(updated?.lastTriggeredAt).toBe(1_000);
    expect(updated?.triggerCount).toBe(1);

    setConditionalRuleEnabled("a", false);
    expect(getConditionalRulesSnapshot()[0]?.enabled).toBe(false);
    setConditionalRuleEnabled("a", true);
    expect(getConditionalRulesSnapshot()[0]?.lastTriggeredAt).toBeNull();
  });

  it("지운 규칙은 목록에서 빠진다", () => {
    addConditionalRule(rule("a"), false);
    removeConditionalRule("a");
    expect(getConditionalRulesSnapshot()).toHaveLength(0);
  });
});
