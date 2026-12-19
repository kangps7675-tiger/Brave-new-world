import { describe, expect, it } from "vitest";
import {
  applyConditionalTrigger,
  canAddConditionalRule,
  CONDITIONAL_RULES_STORAGE_KEY,
  conditionalRuleLimit,
  createConditionalRule,
  DEFAULT_RULE_COOLDOWN_MS,
  EMPTY_CONDITIONAL_FEED,
  evaluateConditionalRule,
  formatSignedPercent,
  FREE_RULE_LIMIT,
  loadConditionalRules,
  parseConditionalRules,
  presetById,
  resetConditionalRuleIdCounter,
  ruleFromPreset,
  saveConditionalRules,
  shouldTriggerConditionalRule,
  type ConditionalAlertFeed,
  type ConditionalRule,
  type ConditionalRuleLeg,
  type ConditionalRulesStorage,
} from "./conditionalAlertRules";

function feed(over: Partial<ConditionalAlertFeed> = {}): ConditionalAlertFeed {
  return {
    ...EMPTY_CONDITIONAL_FEED,
    received: {
      markets: true,
      straits: true,
      power: true,
      gas: true,
      macro: true,
      assets: true,
      dispatches: true,
      ...(over.received ?? {}),
    },
    ...over,
  };
}

const HORMUZ_LEG: ConditionalRuleLeg = {
  kind: "strait",
  straitId: "hormuz",
  op: "<=",
  thresholdPct: -20,
};
const MARKET_LEG: ConditionalRuleLeg = {
  kind: "market",
  marketId: null,
  keywords: ["iran", "hormuz"],
  op: ">=",
  thresholdPct: 55,
};

function ruleWith(legs: [ConditionalRuleLeg, ConditionalRuleLeg?], over: Partial<ConditionalRule> = {}): ConditionalRule {
  resetConditionalRuleIdCounter();
  return {
    ...createConditionalRule({ label: "시험 규칙", legs, now: 1_000 }),
    ...over,
  };
}

const LIVE_FEED = feed({
  markets: [
    { id: "m1", question: "Will Iran close the Strait of Hormuz?", probability: 0.58, change24h: 0.04 },
    { id: "m2", question: "Will the US strike Iran?", probability: 0.31, change24h: -0.02 },
    { id: "m3", question: "Will Ukraine and Russia agree a ceasefire?", probability: 0.22, change24h: 0 },
  ],
  straits: [
    { id: "hormuz", changePct: -41.2, latestDate: "2026-12-16", status: "severe_drop" },
    { id: "suez", changePct: -6.1, latestDate: "2026-12-16", status: "normal" },
  ],
  power: [{ market: "uk", price: 160.79, change24hPct: -1.7, observedAt: "2026-12-18T17:00:00Z" }],
  gas: [{ scope: "eu", fillPct: 61.4, fillChangePctPt: -0.35, gasDay: "2026-12-18" }],
  macro: [
    { series: "move", value: 98.4, date: "2026-12-18" },
    { series: "net_liquidity", value: 5.71, date: "2026-12-17" },
  ],
  assets: [
    { symbol: "ITA", changePercent: 4.21 },
    { symbol: "LMT", changePercent: -1.02 },
    { symbol: "CL=F", changePercent: 2.7 },
  ],
  dispatches: [
    {
      topic: "arms",
      id: "fr-1",
      title: "Australia -- Tomahawk Capability Development",
      publishedAt: "2026-12-18T00:00:00Z",
      source: "US Arms Sales Notices",
    },
  ],
});

const NOW = Date.parse("2026-12-19T00:00:00Z");

describe("조건 판정 — 두 갈래가 다 맞아야 한다", () => {
  it("해협 급감과 마켓 확률이 함께 맞으면 발동 조건이 서고, 한 갈래만 맞으면 서지 않는다", () => {
    const rule = ruleWith([HORMUZ_LEG, MARKET_LEG]);
    const met = evaluateConditionalRule(rule, LIVE_FEED, NOW);
    expect(met.status).toBe("met");
    expect(met.met).toBe(true);
    expect(met.unknown).toBe(false);
    expect(met.legs).toHaveLength(2);
    expect(met.legs[0]!.value).toBe(-41.2);
    expect(met.legs[1]!.value).toBe(58);
    expect(shouldTriggerConditionalRule(rule, met)).toBe(true);

    // 호르무즈는 그대로인데 마켓만 낮은 피드 — 대기
    const quietFeed = feed({
      ...LIVE_FEED,
      straits: [{ id: "hormuz", changePct: -3.5, latestDate: "2026-12-16", status: "normal" }],
    });
    const waiting = evaluateConditionalRule(rule, quietFeed, NOW);
    expect(waiting.status).toBe("waiting");
    expect(waiting.met).toBe(false);
    expect(waiting.legs[0]!.met).toBe(false);
    expect(waiting.legs[1]!.met).toBe(true);
    expect(shouldTriggerConditionalRule(rule, waiting)).toBe(false);
  });

  it("조건 하나짜리 규칙도 같은 규칙으로 판정한다", () => {
    const rule = ruleWith([{ kind: "asset", symbols: ["ITA", "LMT"], op: ">=", thresholdPct: 3 }]);
    const result = evaluateConditionalRule(rule, LIVE_FEED, NOW);
    expect(result.legs).toHaveLength(1);
    expect(result.status).toBe("met");
    expect(result.legs[0]!.value).toBe(4.21);
    // 꺼진 값이 아니라 실제로 받은 값에서 최고를 고른다
    expect(result.legs[0]!.currentKo).toContain("ITA +4.21%");
  });

  it("자료가 없는 갈래가 있으면 «맞았다»고 하지 않는다 — 발동 금지", () => {
    const rule = ruleWith([HORMUZ_LEG, MARKET_LEG]);
    const partial = feed({ ...LIVE_FEED, received: { ...LIVE_FEED.received, straits: false } });
    const result = evaluateConditionalRule(rule, partial, NOW);
    expect(result.status).toBe("unknown");
    expect(result.unknown).toBe(true);
    expect(result.met).toBe(false);
    expect(result.legs[0]!.value).toBeNull();
    expect(result.legs[0]!.met).toBeNull();
    expect(shouldTriggerConditionalRule(rule, result)).toBe(false);

    const empty = evaluateConditionalRule(rule, EMPTY_CONDITIONAL_FEED, NOW);
    expect(empty.status).toBe("unknown");
    expect(empty.legs.every((leg) => leg.met === null)).toBe(true);
  });

  it("받았지만 맞는 마켓이 목록에 없으면 «없다»가 아니라 판단 불가로 둔다", () => {
    const rule = ruleWith([HORMUZ_LEG, MARKET_LEG]);
    const noMarket = feed({
      ...LIVE_FEED,
      markets: [{ id: "x", question: "Will it rain in Seoul?", probability: 0.4, change24h: 0 }],
    });
    const result = evaluateConditionalRule(rule, noMarket, NOW);
    expect(result.legs[1]!.met).toBeNull();
    expect(result.legs[1]!.currentKo).toBe("마켓 없음");
    expect(result.status).toBe("unknown");
  });

  it("무기수출 공고 갈래를 아직 받지 않았으면 공식 원문만 받아서 «없음»이라 답하지 않는다", () => {
    const rule = ruleWith([{ kind: "dispatch", topic: "arms", maxAgeHours: 48 }]);
    const officialOnly = feed({
      ...LIVE_FEED,
      received: { ...LIVE_FEED.received, officialDispatches: true, armsDispatches: false },
    });
    const result = evaluateConditionalRule(rule, officialOnly, NOW);
    expect(result.legs[0]!.met).toBeNull();
    expect(result.status).toBe("unknown");

    const armsOnly = feed({
      ...LIVE_FEED,
      received: { ...LIVE_FEED.received, officialDispatches: false, armsDispatches: true },
    });
    expect(evaluateConditionalRule(rule, armsOnly, NOW).status).toBe("met");
  });

  it("공고 조건은 창 안에 든 것만 «왔다»로 본다 — 창 밖 공고는 세지 않는다", () => {
    const fresh = ruleWith([{ kind: "dispatch", topic: "arms", maxAgeHours: 48 }]);
    expect(evaluateConditionalRule(fresh, LIVE_FEED, NOW).status).toBe("met");

    const stale = ruleWith([{ kind: "dispatch", topic: "arms", maxAgeHours: 6 }]);
    const result = evaluateConditionalRule(stale, LIVE_FEED, NOW);
    expect(result.status).toBe("waiting");
    expect(result.legs[0]!.met).toBe(false);
    expect(result.legs[0]!.currentKo).toBe("창 안 공고 없음");
  });

  it("전력 가격과 EU 가스 조건은 받은 값을 그대로 비교한다", () => {
    const power = ruleWith([{ kind: "power", market: "uk", measure: "price", op: ">=", threshold: 150 }]);
    expect(evaluateConditionalRule(power, LIVE_FEED, NOW).legs[0]!.currentKo).toBe("£160.79/MWh");
    expect(evaluateConditionalRule(power, LIVE_FEED, NOW).status).toBe("met");

    const gas = ruleWith([{ kind: "gas", scope: "eu", measure: "fillPct", op: "<=", threshold: 50 }]);
    const gasResult = evaluateConditionalRule(gas, LIVE_FEED, NOW);
    expect(gasResult.status).toBe("waiting");
    expect(gasResult.legs[0]!.value).toBe(61.4);
    expect(gasResult.legs[0]!.currentKo).toContain("61.4%");
  });
});

describe("쿨다운과 한 번 발동", () => {
  it("발동 뒤에는 쉬는 시간 동안 다시 울리지 않는다", () => {
    const rule = ruleWith([HORMUZ_LEG, MARKET_LEG]);
    const fired = applyConditionalTrigger(rule, NOW);
    expect(fired.triggerCount).toBe(1);
    expect(fired.enabled).toBe(true);
    expect(fired.lastTriggeredAt).toBe(NOW);

    const during = evaluateConditionalRule(fired, LIVE_FEED, NOW + 60_000);
    expect(during.status).toBe("resting");
    expect(during.triggerReady).toBe(false);
    expect(shouldTriggerConditionalRule(fired, during)).toBe(false);

    const after = evaluateConditionalRule(fired, LIVE_FEED, NOW + DEFAULT_RULE_COOLDOWN_MS + 1);
    expect(after.status).toBe("met");
    expect(shouldTriggerConditionalRule(fired, after)).toBe(true);
  });

  it("쉬는 시간 0(한 번)은 발동하면 스스로 멈춘다", () => {
    const rule = ruleWith([HORMUZ_LEG], { cooldownMs: 0 });
    const fired = applyConditionalTrigger(rule, NOW);
    expect(fired.enabled).toBe(false);
    expect(fired.triggerCount).toBe(1);
    const result = evaluateConditionalRule(fired, LIVE_FEED, NOW + 1);
    expect(result.status).toBe("fired");
    expect(result.triggerReady).toBe(false);
    expect(shouldTriggerConditionalRule(fired, result)).toBe(false);
  });

  it("꺼 둔 규칙은 값이 맞아도 발동하지 않는다", () => {
    const rule = ruleWith([HORMUZ_LEG], { enabled: false });
    const result = evaluateConditionalRule(rule, LIVE_FEED, NOW);
    expect(result.status).toBe("off");
    expect(result.triggerReady).toBe(false);
    expect(result.legs[0]!.met).toBe(true);
  });
});

describe("저장과 읽기", () => {
  function memoryStorage(initial: Record<string, string> = {}): ConditionalRulesStorage & { dump: () => Record<string, string> } {
    const box = { ...initial };
    return {
      getItem: (key) => box[key] ?? null,
      setItem: (key, value) => {
        box[key] = value;
      },
      dump: () => box,
    };
  }

  it("규칙을 그대로 저장하고 다시 읽는다", () => {
    const rule = ruleWith([HORMUZ_LEG, MARKET_LEG]);
    const storage = memoryStorage();
    saveConditionalRules([rule], storage);
    expect(Object.keys(storage.dump())).toContain(CONDITIONAL_RULES_STORAGE_KEY);

    const loaded = loadConditionalRules(storage);
    expect(loaded.dropped).toBe(0);
    expect(loaded.rules).toHaveLength(1);
    expect(loaded.rules[0]).toEqual(rule);
  });

  it("깨진 규칙은 버리고 버린 수를 센다", () => {
    const good = ruleWith([HORMUZ_LEG]);
    const raw = JSON.stringify({
      version: 1,
      rules: [
        good,
        { id: "broken", label: "깨진 규칙", legs: [{ kind: "strait", straitId: "hormuz", op: ">" }] },
        { id: "no-legs", label: "갈래 없음", legs: [] },
      ],
    });
    const parsed = parseConditionalRules(raw);
    expect(parsed.rules).toHaveLength(1);
    expect(parsed.rules[0]!.id).toBe(good.id);
    expect(parsed.dropped).toBe(2);
  });

  it("JSON이 아니거나 비어 있어도 화면은 빈 목록으로 시작한다", () => {
    expect(parseConditionalRules("{not json").rules).toEqual([]);
    expect(parseConditionalRules(null).rules).toEqual([]);
    expect(loadConditionalRules(null).rules).toEqual([]);
  });

  it("같은 id가 두 번 저장돼 있으면 하나만 남긴다", () => {
    const rule = ruleWith([HORMUZ_LEG]);
    const parsed = parseConditionalRules(JSON.stringify({ version: 1, rules: [rule, rule] }));
    expect(parsed.rules).toHaveLength(1);
    expect(parsed.dropped).toBe(1);
  });
});

describe("프리셋과 무료 한도", () => {
  it("프리셋 셋은 두 갈래 규칙으로 만들어지고 조건 줄이 한국어·영어로 나온다", () => {
    for (const id of ["hormuz-close", "arms-defense", "eu-gas-power"]) {
      const preset = presetById(id);
      expect(preset).not.toBeNull();
      const rule = ruleFromPreset(preset!, NOW);
      expect(rule.legs).toHaveLength(2);
      expect(rule.presetId).toBe(id);
      const result = evaluateConditionalRule(rule, EMPTY_CONDITIONAL_FEED, NOW);
      expect(result.legs[0]!.conditionKo).toMatch(/[가-힣]/);
      expect(result.legs[0]!.conditionEn).not.toMatch(/[가-힣]/);
    }
  });

  it("무료는 두 개까지, 베타 테스터는 제한이 없다", () => {
    expect(FREE_RULE_LIMIT).toBe(2);
    expect(conditionalRuleLimit(false)).toBe(2);
    expect(conditionalRuleLimit(true)).toBe(Number.POSITIVE_INFINITY);
    expect(canAddConditionalRule(1, false)).toBe(true);
    expect(canAddConditionalRule(2, false)).toBe(false);
    expect(canAddConditionalRule(20, true)).toBe(true);
  });

  it("부호 있는 퍼센트는 음수에 뺄셈 부호를 쓰고, 정수에는 소수를 붙이지 않는다", () => {
    expect(formatSignedPercent(-41.2)).toBe("−41.2%");
    expect(formatSignedPercent(-20)).toBe("−20%");
    expect(formatSignedPercent(3)).toBe("+3%");
    expect(formatSignedPercent(0)).toBe("0%");
  });
});
