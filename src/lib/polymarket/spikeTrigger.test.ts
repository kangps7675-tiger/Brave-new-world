import { describe, expect, it } from "vitest";
import {
  NEWS_WINDOW_HOURS,
  WHALE_WINDOW_MS,
  relativeTime,
  resolveSpikeTrigger,
  spikeTriggerUrls,
  whaleMoney,
} from "@/lib/polymarket/spikeTrigger";
import type {
  PolymarketEvidencePayload,
  PolymarketMarket,
  PolymarketWhalesPayload,
} from "@/lib/polymarket/types";

/**
 * 급변 카드의 «왜 움직였나» 한 줄 — 응답이 어떤 모양일 때 어떤 글자가 나가는가.
 * 숫자·출처는 응답에 있는 것만 쓰고, 못 받았으면 «미확인»으로 남는지 본다.
 */

const NOW = Date.parse("2026-12-14T09:00:00.000Z");

function iso(minutesAgo: number): string {
  return new Date(NOW - minutesAgo * 60_000).toISOString();
}

function evidence(overrides: {
  samples?: Array<{ title: string; titleKo: string | null; source: string; url: string; at: string }>;
  total?: number;
  match?: "strict" | "fallback" | "none";
  windowHours?: number;
} = {}): PolymarketEvidencePayload {
  const samples = overrides.samples ?? [];
  return {
    ok: true,
    marketId: "m1",
    lang: "ko",
    official: {
      status: "none",
      match: "none",
      closeDate: null,
      daysToClose: null,
      docCount: 0,
      docWindowDays: 14,
      docs: [],
      upcoming: [],
    },
    physical: {
      status: "none",
      theater: null,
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
    },
    press: {
      status: samples.length > 0 ? "ok" : "none",
      match: overrides.match ?? (samples.length > 0 ? "strict" : "none"),
      windowHours: overrides.windowHours ?? NEWS_WINDOW_HOURS,
      total: overrides.total ?? samples.length,
      diplomacy: 0,
      escalation: 0,
      lead: "none",
      samples,
    },
    conclusion: null,
    gap: { kind: "unknown", detected: false, headline: "", summary: "", basis: [] } as PolymarketEvidencePayload["gap"],
    whalePosts: [],
    dataState: "partial",
    fetchedAt: new Date(NOW).toISOString(),
    notes: [],
  };
}

function whales(
  trades: Array<{ at: string; side: "buy" | "sell"; outcome: string; usd: number }>,
  ok = true,
): PolymarketWhalesPayload {
  return {
    ok,
    conditionId: "0xabc",
    minUsd: 5_000,
    trades: trades.map((trade) => ({
      ...trade,
      shares: 1,
      price: 0.5,
      wallet: "0x1234",
      alias: null,
      walletFlag: null,
    })),
    totalUsd: trades.reduce((sum, trade) => sum + trade.usd, 0),
    yesUsd: 0,
    noUsd: 0,
    fetchedAt: new Date(NOW).toISOString(),
    source: ok ? "data-api" : "error",
    notes: [],
  };
}

describe("spikeTrigger", () => {
  it("질문에 맞는 보도가 있으면 출처와 시각을 적는다", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence({ samples: [{ title: "Hormuz closed", titleKo: null, source: "Reuters", url: "https://r.test/1", at: iso(12) }] }),
      whales: null,
      now: NOW,
      lang: "ko",
    });
    expect(line).toEqual({ kind: "news", text: "속보 뜸 · Reuters 12분 전" });
  });

  it("영어는 News · 출처 Nm ago", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence({ samples: [{ title: "Hormuz closed", titleKo: null, source: "Reuters", url: "https://r.test/1", at: iso(12) }] }),
      whales: null,
      now: NOW,
      lang: "en",
    });
    expect(line).toEqual({ kind: "news", text: "News · Reuters 12m ago" });
  });

  it("출처가 비면 «관련 속보 확인됨»으로 남는다", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence({ samples: [{ title: "제목", titleKo: null, source: "   ", url: "https://r.test/1", at: "" }] }),
      whales: null,
      now: NOW,
      lang: "ko",
    });
    expect(line).toEqual({ kind: "news", text: "관련 속보 확인됨" });
  });

  it("가장 최근 보도를 고른다", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence({
        samples: [
          { title: "old", titleKo: null, source: "AP", url: "https://r.test/1", at: iso(20 * 60) },
          { title: "new", titleKo: null, source: "AFP", url: "https://r.test/2", at: iso(5) },
        ],
      }),
      whales: null,
      now: NOW,
      lang: "ko",
    });
    expect(line.text).toBe("속보 뜸 · AFP 5분 전");
  });

  it("창(48시간)을 넘은 보도는 세지 않는다", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence({ samples: [{ title: "old", titleKo: null, source: "AP", url: "https://r.test/1", at: iso(49 * 60) }] }),
      whales: null,
      now: NOW,
      lang: "ko",
    });
    expect(line.kind).toBe("unknown");
  });

  it("«넓혀 셈»한 보도는 뉴스로 치지 않는다", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence({
        match: "fallback",
        samples: [{ title: "넓은 무대 기사", titleKo: null, source: "AP", url: "https://r.test/1", at: iso(10) }],
      }),
      whales: null,
      now: NOW,
      lang: "ko",
    });
    expect(line.kind).toBe("unknown");
  });

  it("보도가 없고 30분 안 큰손 체결이 있으면 «뉴스 아직 없음»", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence(),
      whales: whales([{ at: iso(8), side: "buy", outcome: "Yes", usd: 50_000 }]),
      now: NOW,
      lang: "ko",
    });
    expect(line).toEqual({ kind: "whale", text: "큰손 $5만 매수 · 뉴스 아직 없음" });
  });

  it("여러 체결 중 금액이 가장 큰 것을 쓴다", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence(),
      whales: whales([
        { at: iso(3), side: "sell", outcome: "Yes", usd: 5_017.56 },
        { at: iso(20), side: "buy", outcome: "No", usd: 120_000 },
      ]),
      now: NOW,
      lang: "ko",
    });
    expect(line.text).toBe("큰손 $12만 매수 · 뉴스 아직 없음");
  });

  it("영어는 금액을 K/M로 쓴다", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence(),
      whales: whales([{ at: iso(8), side: "sell", outcome: "Yes", usd: 50_000 }]),
      now: NOW,
      lang: "en",
    });
    expect(line).toEqual({ kind: "whale", text: "$50K whale sell · No news yet" });
  });

  it("30분을 넘은 체결은 이유로 쓰지 않는다", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence(),
      whales: whales([{ at: iso(31), side: "buy", outcome: "Yes", usd: 90_000 }]),
      now: NOW,
      lang: "ko",
    });
    expect(line).toEqual({ kind: "unknown", text: "원인 미확인 (관련 보도·큰손 없음)" });
  });

  it("근거를 못 받았으면 큰손이 보여도 «뉴스 아직 없음»이라고 하지 않는다", () => {
    const line = resolveSpikeTrigger({
      evidence: null,
      whales: whales([{ at: iso(5), side: "buy", outcome: "Yes", usd: 90_000 }]),
      now: NOW,
      lang: "ko",
    });
    expect(line.kind).toBe("unknown");
  });

  it("큰손 응답이 실패(ok:false)면 이유로 쓰지 않는다", () => {
    const line = resolveSpikeTrigger({
      evidence: evidence(),
      whales: whales([{ at: iso(5), side: "buy", outcome: "Yes", usd: 90_000 }], false),
      now: NOW,
      lang: "ko",
    });
    expect(line.kind).toBe("unknown");
  });

  it("둘 다 없으면 미확인 문구", () => {
    expect(resolveSpikeTrigger({ evidence: evidence(), whales: whales([]), now: NOW, lang: "ko" })).toEqual({
      kind: "unknown",
      text: "원인 미확인 (관련 보도·큰손 없음)",
    });
    expect(resolveSpikeTrigger({ evidence: null, whales: null, now: NOW, lang: "en" })).toEqual({
      kind: "unknown",
      text: "Unverified cause (no data)",
    });
  });
});

describe("relativeTime", () => {
  it("분·시간·날로 바뀐다", () => {
    expect(relativeTime(iso(0), NOW, false)).toBe("방금 전");
    expect(relativeTime(iso(0), NOW, true)).toBe("just now");
    expect(relativeTime(iso(45), NOW, false)).toBe("45분 전");
    expect(relativeTime(iso(150), NOW, false)).toBe("2시간 전");
    expect(relativeTime(iso(3 * 24 * 60), NOW, false)).toBe("3일 전");
    expect(relativeTime(iso(150), NOW, true)).toBe("2h ago");
  });

  it("시각을 못 읽으면 빈 글자", () => {
    expect(relativeTime("", NOW, false)).toBe("");
    expect(relativeTime("어제", NOW, false)).toBe("");
  });
});

describe("whaleMoney", () => {
  it("한국어는 만 단위, 내림으로 부풀리지 않는다", () => {
    expect(whaleMoney(5_000, false)).toBe("$5,000");
    expect(whaleMoney(50_000, false)).toBe("$5만");
    expect(whaleMoney(49_999, false)).toBe("$4.9만");
    expect(whaleMoney(12_400, false)).toBe("$1.2만");
  });

  it("영어는 K/M", () => {
    expect(whaleMoney(5_017.56, true)).toBe("$5K");
    expect(whaleMoney(12_400, true)).toBe("$12.4K");
    expect(whaleMoney(1_250_000, true)).toBe("$1.2M");
    expect(whaleMoney(900, true)).toBe("$900");
  });

  it("값이 없으면 $0", () => {
    expect(whaleMoney(0, false)).toBe("$0");
    expect(whaleMoney(Number.NaN, true)).toBe("$0");
  });
});

describe("spikeTriggerUrls", () => {
  const market = {
    id: "5194534",
    question: "Will the Iranian regime fall?",
    eventTitle: "Iran regime",
    tags: "Iran Geopolitics",
    endDate: "2027-07-01T00:00:00.000Z",
    probability: 0.095,
    change24h: -0.01,
    conditionId: "0x5978",
  } as Pick<PolymarketMarket, "id" | "question" | "eventTitle" | "tags" | "endDate" | "probability" | "change24h" | "conditionId">;

  it("근거 주소에 마켓 값과 언어를 싣는다", () => {
    const urls = spikeTriggerUrls(market, "en");
    const params = new URLSearchParams(urls.evidence.split("?")[1]);
    expect(urls.evidence.startsWith("/api/polymarket/evidence?")).toBe(true);
    expect(params.get("id")).toBe("5194534");
    expect(params.get("q")).toBe("Will the Iranian regime fall?");
    expect(params.get("lang")).toBe("en");
    expect(params.get("p")).toBe("0.095");
    expect(params.get("c")).toBe("-0.01");
    expect(params.get("endDate")).toBe("2027-07-01T00:00:00.000Z");
  });

  it("conditionId가 없으면 큰손 주소를 만들지 않는다", () => {
    expect(spikeTriggerUrls({ ...market, conditionId: null }, "ko").whales).toBeNull();
    expect(spikeTriggerUrls(market, "ko").whales).toBe("/api/polymarket/whales?conditionId=0x5978");
  });
});

describe("상수", () => {
  it("큰손 창은 30분", () => {
    expect(WHALE_WINDOW_MS).toBe(30 * 60_000);
  });
});
