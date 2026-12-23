import { describe, expect, it } from "vitest";
import { classifyWallet, parseTradeRows, summarizeWhales, tradeTime, usdOf } from "@/lib/polymarket/whales";
import { detectGap } from "@/lib/polymarket/gap";
import { buildLeadTimeline } from "@/lib/polymarket/leadTimeline";
import type { OfficialAxis, PhysicalAxis, PressAxis, PolymarketPin } from "@/lib/polymarket/types";
import {
  ACTIVITY_SAME_TRADE,
  TRADE_SMALL_NO_BUY,
  TRADE_WHALE_NO_BUY,
} from "@/lib/polymarket/fixtures/liveSamples";

describe("큰손 체결 — 라이브 응답 단위", () => {
  it("USD는 주식 수 × 체결가다 (activity의 usdc_size와 일치)", () => {
    // 원본: size 5.007053 × price 0.7089998848 = 3.5500…, activity.usdc_size = 3.55
    expect(usdOf(TRADE_SMALL_NO_BUY)).toBe(ACTIVITY_SAME_TRADE.usdc_size);
  });

  it("$5,000 이상 큰손 체결 한 건을 정확히 읽는다", () => {
    // 원본: 10,913.51088주 × $0.8979695077 = $9,800.00 (CASH 필터도 5,000 이상으로 걸러 줬다)
    expect(usdOf(TRADE_WHALE_NO_BUY)).toBe(9800);
    const [trade] = parseTradeRows([TRADE_WHALE_NO_BUY], 5000);
    expect(trade).toMatchObject({
      side: "buy",
      outcome: "No",
      usd: 9800,
      price: 0.8979695077,
      wallet: "0x60a92c8620846d81f5ea17b0564e0d4b7c545a71",
      alias: "paddaa",
      walletFlag: null,
    });
    // timestamp는 초 단위 유닉스
    expect(trade?.at).toBe(new Date(1796086190 * 1000).toISOString());
  });

  it("기준 금액 미만 체결은 버린다", () => {
    expect(parseTradeRows([TRADE_SMALL_NO_BUY], 5000)).toEqual([]);
  });

  it("단위가 틀린 행(가격 0·1 초과)은 0건으로 두고 지어내지 않는다", () => {
    expect(usdOf({ size: 10, price: 0 })).toBeNull();
    expect(usdOf({ size: 10, price: 1.2 })).toBeNull();
    expect(usdOf({ size: -3, price: 0.5 })).toBeNull();
  });

  it("초·밀리초 타임스탬프를 구분한다", () => {
    expect(tradeTime(1796086190)).toBe("2026-12-01T00:49:50.000Z");
    expect(tradeTime(1796086190 * 1000)).toBe("2026-12-01T00:49:50.000Z");
    expect(tradeTime(0)).toBeNull();
  });

  it("Yes/No 금액을 결과 라벨 그대로 나눈다 (BUY No를 Yes로 바꾸지 않는다)", () => {
    const trades = parseTradeRows([TRADE_WHALE_NO_BUY, TRADE_SMALL_NO_BUY], 0);
    const sum = summarizeWhales(trades);
    expect(sum.noUsd).toBeCloseTo(9800 + 3.55, 2);
    expect(sum.yesUsd).toBe(0);
    expect(trades[0]?.side).toBe("buy");
    expect(trades[0]?.outcome).toBe("No");
  });

  it("지갑 성격은 확인된 경우에만 붙는다", () => {
    const conditionId = TRADE_WHALE_NO_BUY.condition_id;
    expect(
      classifyWallet({ activityCount: 3, activityHasMore: false, openPositionConditions: null, positionsHaveMore: null, conditionId }),
    ).toBe("new");
    // 더 있으면 신규라고 하지 않는다
    expect(
      classifyWallet({ activityCount: 3, activityHasMore: true, openPositionConditions: null, positionsHaveMore: null, conditionId }),
    ).toBeNull();
    expect(
      classifyWallet({
        activityCount: 80,
        activityHasMore: true,
        openPositionConditions: [conditionId],
        positionsHaveMore: false,
        conditionId,
      }),
    ).toBe("concentrated");
    expect(
      classifyWallet({
        activityCount: 80,
        activityHasMore: true,
        openPositionConditions: [conditionId, "0xabc"],
        positionsHaveMore: false,
        conditionId,
      }),
    ).toBeNull();
    // 목록이 잘렸으면 단정하지 않는다
    expect(
      classifyWallet({ activityCount: 80, activityHasMore: true, openPositionConditions: [conditionId], positionsHaveMore: true, conditionId }),
    ).toBeNull();
  });
});

const official: OfficialAxis = {
  status: "none",
  closeDate: "2026-12-16",
  daysToClose: 3,
  docCount: 0,
  docWindowDays: 14,
  docs: [],
  upcoming: [],
};

const physicalNone: PhysicalAxis = {
  status: "none",
  theater: "middle-east",
  windowDays: 7,
  days: 0,
  mentions: null,
  mentionsLast3d: null,
  mentionsPrevDays: null,
  changePct: null,
  fireCount: null,
  telegramCount: null,
  firmsFires: null,
  trend: "none",
};

const pressNone: PressAxis = { status: "none", windowHours: 48, total: 0, diplomacy: 0, escalation: 0, lead: "none", samples: [] };

describe("시장 vs 현장 괴리", () => {
  it("시장만 움직이고 현장이 0건이면 괴리로 잡는다", () => {
    const gap = detectGap({
      lang: "ko",
      question: "Iran full airspace closure by December 15, 2026?",
      probability: 0.296,
      change24h: -0.1495,
      official,
      physical: physicalNone,
      press: pressNone,
    });
    expect(gap.kind).toBe("market-only");
    expect(gap.summary).toContain("14.9%p");
    expect(gap.summary).not.toContain("매수");
  });

  it("시장과 현장이 반대면 opposite", () => {
    const press: PressAxis = { ...pressNone, status: "ok", total: 6, diplomacy: 0, escalation: 6, lead: "escalation" };
    const gap = detectGap({
      lang: "ko",
      question: "Iran full airspace closure by December 15, 2026?",
      probability: 0.45,
      change24h: -0.08,
      official,
      physical: physicalNone,
      press,
    });
    expect(gap.kind).toBe("opposite");
    expect(gap.summary).toContain("격화");
    expect(gap.detected).toBe(true);
  });

  it("현장 신호가 약하면 괴리라고 부르지 않고 판정을 보류한다", () => {
    const press: PressAxis = { ...pressNone, status: "thin", total: 2, diplomacy: 0, escalation: 2, lead: "escalation" };
    const gap = detectGap({
      lang: "ko",
      question: "Iran full airspace closure by December 15, 2026?",
      probability: 0.45,
      change24h: -0.08,
      official,
      physical: physicalNone,
      press,
    });
    expect(gap.kind).toBe("unknown");
    expect(gap.detected).toBe(false);
  });

  it("24시간 변동이 없으면 판정하지 않는다", () => {
    const gap = detectGap({
      lang: "ko",
      question: "Iran full airspace closure by December 15, 2026?",
      probability: 0.45,
      change24h: null,
      official,
      physical: physicalNone,
      press: pressNone,
    });
    expect(gap.kind).toBe("unknown");
  });

  it("현장만 크게 움직였으면 field-only", () => {
    const physical: PhysicalAxis = { ...physicalNone, status: "ok", days: 7, mentions: 400, changePct: 42, trend: "rising" };
    const gap = detectGap({
      lang: "ko",
      question: "Iran full airspace closure by December 15, 2026?",
      probability: 0.3,
      change24h: -0.005,
      official,
      physical,
      press: pressNone,
    });
    expect(gap.kind).toBe("field-only");
    expect(gap.summary).toContain("42%");
  });

  it("시장과 현장이 같은 쪽이면 배지를 달지 않는다", () => {
    const physical: PhysicalAxis = { ...physicalNone, status: "ok", days: 7, mentions: 400, changePct: -20, trend: "easing" };
    const gap = detectGap({
      lang: "ko",
      question: "Iran full airspace closure by December 15, 2026?",
      probability: 0.3,
      change24h: -0.08,
      official,
      physical,
      press: pressNone,
    });
    expect(gap.kind).toBe("none");
    expect(gap.detected).toBe(false);
  });
});

describe("선행 타임라인", () => {
  const moveAt = 1797171640; // 2026-12-01T01:29:50Z 근처

  const pinItem = (atIso: string, title: string, precision: "minute" | "date" = "minute"): PolymarketPin["items"][number] => ({
    kind: "news",
    title,
    titleKo: `${title} (ko)`,
    source: "Reuters",
    url: `https://example.com/${title}`,
    at: atIso,
    matched: ["iran"],
    timePrecision: precision,
  });

  it("급변 전에 실제 시각이 있는 뉴스가 있으면 분 단위로 앞선다", () => {
    const timeline = buildLeadTimeline({
      lang: "ko",
      inflection: { t: moveAt, from: 0.3, to: 0.36, delta: 0.06, direction: "up" },
      items: [pinItem(new Date((moveAt - 9 * 60) * 1000).toISOString(), "Iran closes airspace"), pinItem(new Date((moveAt + 30 * 60) * 1000).toISOString(), "Follow-up")],
      whales: [],
      windowHours: 6,
    });
    expect(timeline.hasLead).toBe(true);
    expect(timeline.leadMinutes).toBe(9);
    expect(timeline.rows.map((r) => r.kind)).toEqual(["signal", "move", "confirm"]);
  });

  it("선행 신호가 없으면 줄을 만들지 않는다 (억지 생성 금지)", () => {
    const timeline = buildLeadTimeline({
      lang: "ko",
      inflection: { t: moveAt, from: 0.3, to: 0.36, delta: 0.06, direction: "up" },
      items: [pinItem(new Date((moveAt + 20 * 60) * 1000).toISOString(), "After")],
      whales: [],
      windowHours: 6,
    });
    expect(timeline.hasLead).toBe(false);
    expect(timeline.leadMinutes).toBeNull();
    expect(timeline.rows.map((r) => r.kind)).toEqual(["move", "confirm"]);
  });

  it("날짜만 확인된 문서는 선행으로 세지 않는다", () => {
    const timeline = buildLeadTimeline({
      lang: "ko",
      inflection: { t: moveAt, from: 0.3, to: 0.36, delta: 0.06, direction: "up" },
      items: [{ ...pinItem(new Date((moveAt - 3600) * 1000).toISOString(), "Doc", "date"), kind: "official" }],
      whales: [],
      windowHours: 6,
    });
    expect(timeline.hasLead).toBe(false);
  });

  it("큰손 체결도 선행 신호로 쓴다", () => {
    const timeline = buildLeadTimeline({
      lang: "ko",
      inflection: { t: moveAt, from: 0.3, to: 0.36, delta: 0.06, direction: "up" },
      items: [],
      whales: [
        {
          at: new Date((moveAt - 1800) * 1000).toISOString(),
          side: "buy",
          outcome: "Yes",
          shares: 10000,
          price: 0.3,
          usd: 3000,
          wallet: "0xabcdef0123456789",
          alias: null,
          walletFlag: null,
        },
      ],
      windowHours: 6,
    });
    expect(timeline.hasLead).toBe(true);
    expect(timeline.leadMinutes).toBe(30);
    expect(timeline.rows[0]?.detail).toContain("매수");
  });
});
