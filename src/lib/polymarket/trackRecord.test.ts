import { describe, expect, it } from "vitest";
import {
  ALGO_VERSION,
  MAX_ROWS,
  buildRecordId,
  checkpointText,
  checkpointTiming,
  heldShare,
  heldShareText,
  judgeCheckpoint,
  parseResolution,
  pickPriceAt,
  retentionOf,
  statusLabel,
  tallyRows,
  tallyText,
  validateSnapshotInput,
  verdictKindOf,
  verdictLabel,
  formatPp,
  type TrackHorizonHours,
} from "@/lib/polymarket/trackRecord";
import { collectTriggerFacts, resolveSpikeTrigger } from "@/lib/polymarket/spikeTrigger";
import type { PolymarketEvidencePayload, PolymarketWhalesPayload } from "@/lib/polymarket/types";

/**
 * 적중 기록표의 규칙 — 판정 글자·채점·저장 입력 검사.
 *
 * 가장 중요한 계약 두 가지를 여기서 고정한다.
 *  1) 기록표의 판정 글자는 알림 카드가 적은 글자와 같아야 한다(같은 규칙).
 *  2) 아직 때가 안 됐거나 값을 못 읽었으면 적중으로 세지 않는다.
 */

const NOW = Date.parse("2026-12-15T09:00:00.000Z");

function isoMinutesAgo(minutes: number): string {
  return new Date(NOW - minutes * 60_000).toISOString();
}

function evidence(overrides: {
  samples?: Array<{ source: string; at: string }>;
  total?: number;
  match?: "strict" | "fallback" | "none";
} = {}): PolymarketEvidencePayload {
  const samples = (overrides.samples ?? []).map((sample) => ({
    title: "Hormuz closed",
    titleKo: null,
    source: sample.source,
    url: "https://example.test/1",
    at: sample.at,
  }));
  return {
    ok: true,
    press: {
      status: samples.length > 0 ? "ok" : "none",
      match: overrides.match ?? (samples.length > 0 ? "strict" : "none"),
      windowHours: 48,
      total: overrides.total ?? samples.length,
      diplomacy: 0,
      escalation: 0,
      lead: "none",
      samples,
    },
  } as unknown as PolymarketEvidencePayload;
}

function whales(trades: Array<{ at: string; side: "buy" | "sell"; usd: number }>): PolymarketWhalesPayload {
  return {
    ok: true,
    trades: trades.map((trade) => ({ ...trade, outcome: "Yes", shares: 1, price: 0.5, wallet: "0x", alias: null, walletFlag: null })),
  } as unknown as PolymarketWhalesPayload;
}

function snapshotBody(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    marketId: "7509985",
    tokenId: "4645435439171825748588228217055815583821771699495274199076521150327512289177",
    conditionId: "0x9a8334049d6ad8b243c54a396c3fbaa85cb4e45ea304c4c446333533b3ed3a22",
    question: "Will the Strait of Hormuz close before January?",
    url: "https://polymarket.com/event/hormuz",
    endDate: "2026-12-31T00:00:00.000Z",
    from: 0.21,
    to: 0.264,
    windowMs: 300_000,
    at: NOW - 60_000,
    facts: { hasNews: false, newsAt: null, newsSource: null, pressEmpty: true, whaleUsd: 52_000, whaleAt: isoMinutesAgo(4), whaleSide: "buy" },
    ...over,
  };
}

describe("판정 글자", () => {
  it("기록표의 판정은 알림 카드의 판정과 같다", () => {
    const cases = [
      { evidence: evidence({ samples: [{ source: "Reuters", at: isoMinutesAgo(12) }] }), whales: null },
      { evidence: evidence({}), whales: whales([{ at: isoMinutesAgo(5), side: "buy", usd: 52_000 }]) },
      { evidence: evidence({}), whales: null },
      { evidence: evidence({ match: "fallback", samples: [{ source: "AP", at: isoMinutesAgo(30) }] }), whales: whales([{ at: isoMinutesAgo(2), side: "sell", usd: 90_000 }]) },
      { evidence: null, whales: whales([{ at: isoMinutesAgo(2), side: "buy", usd: 40_000 }]) },
    ];
    for (const item of cases) {
      const card = resolveSpikeTrigger({ evidence: item.evidence, whales: item.whales, now: NOW, lang: "ko" });
      const facts = collectTriggerFacts({ evidence: item.evidence, whales: item.whales, now: NOW });
      expect(verdictKindOf(facts)).toBe(card.kind);
    }
  });

  it("보도 0건을 확인하지 못했으면 큰손이 있어도 «원인 미확인»이다", () => {
    expect(verdictKindOf({ hasNews: false, newsAt: null, newsSource: null, pressEmpty: null, whaleUsd: 50_000, whaleAt: null, whaleSide: "buy" })).toBe("unknown");
  });

  it("보도가 있었다는 사실만 알아도 news — 시각을 못 읽었어도 그렇다", () => {
    expect(verdictKindOf({ hasNews: true, newsAt: null, newsSource: null, pressEmpty: null, whaleUsd: null, whaleAt: null, whaleSide: null })).toBe("news");
  });
});

describe("저장 입력 검사", () => {
  it("말이 되는 알림은 통과하고, 판정 글자는 입력에서 뽑는다", () => {
    const result = validateSnapshotInput(snapshotBody({ verdictKind: "news" }), NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // 화면이 «news»라고 보내도 입력에 보도가 없으면 글자를 바꿔 주지 않는다
    expect(result.value.verdictKind).toBe("whale");
    expect(result.value.direction).toBe("spike");
    expect(result.value.deltaPp).toBeCloseTo(5.4, 5);
    expect(result.value.spikeAt).toBe(Math.round((NOW - 60_000) / 1000));
    expect(result.value.algoVersion).toBe(ALGO_VERSION);
  });

  it("하락도 받는다 — 방향은 확률에서 다시 정한다", () => {
    const result = validateSnapshotInput(snapshotBody({ from: 0.4, to: 0.31 }), NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.direction).toBe("drop");
    expect(result.value.deltaPp).toBeCloseTo(-9, 5);
  });

  it("확률이 0~1을 벗어나거나 움직임이 없으면 버린다", () => {
    expect(validateSnapshotInput(snapshotBody({ to: 1.4 }), NOW)).toEqual({ ok: false, error: "probability" });
    expect(validateSnapshotInput(snapshotBody({ to: 0.21 }), NOW)).toEqual({ ok: false, error: "delta" });
  });

  it("알림 시각이 미래이거나 이틀보다 오래됐으면 버린다", () => {
    expect(validateSnapshotInput(snapshotBody({ at: NOW + 10 * 60_000 }), NOW)).toEqual({ ok: false, error: "time" });
    expect(validateSnapshotInput(snapshotBody({ at: NOW - 3 * 86_400_000 }), NOW)).toEqual({ ok: false, error: "time" });
  });

  it("마켓·토큰 id 모양이 아니면 버린다", () => {
    expect(validateSnapshotInput(snapshotBody({ marketId: "market-1" }), NOW)).toEqual({ ok: false, error: "market" });
    expect(validateSnapshotInput(snapshotBody({ tokenId: "12" }), NOW)).toEqual({ ok: false, error: "token" });
    expect(validateSnapshotInput(snapshotBody({ conditionId: "0xzz" }), NOW)).toEqual({ ok: false, error: "condition" });
  });

  it("질문이 비었거나 너무 길면 다듬어 자른다", () => {
    expect(validateSnapshotInput(snapshotBody({ question: "   " }), NOW)).toEqual({ ok: false, error: "question" });
    const long = validateSnapshotInput(snapshotBody({ question: "가".repeat(500) }), NOW);
    expect(long.ok).toBe(true);
    if (!long.ok) return;
    expect(long.value.question.length).toBe(300);
  });
});

describe("체크포인트 채점", () => {
  const spikeAt = Math.round(NOW / 1000) - 23 * 3_600;

  it("24시간이 지나기 전에는 대기 중 — 남은 시간을 같이 준다", () => {
    const timing = checkpointTiming(spikeAt, 24, NOW);
    expect(timing.elapsed).toBe(false);
    expect(timing.remainingMs).toBe(3_600_000);
  });

  it("때가 지났으면 채점한다", () => {
    expect(checkpointTiming(spikeAt, 24, NOW + 3_600_000).elapsed).toBe(true);
  });

  it("남은 비율로 유지·일부·되돌림을 가른다", () => {
    // 21% → 26.4% 움직임. 25%에서 100% 남았다 = 유지
    expect(judgeCheckpoint({ pFrom: 0.21, pTo: 0.264, pAt: 0.264 }).status).toBe("held");
    expect(judgeCheckpoint({ pFrom: 0.21, pTo: 0.264, pAt: 0.24 }).status).toBe("held");
    expect(judgeCheckpoint({ pFrom: 0.21, pTo: 0.264, pAt: 0.23 }).status).toBe("partial");
    expect(judgeCheckpoint({ pFrom: 0.21, pTo: 0.264, pAt: 0.215 }).status).toBe("reverted");
    expect(judgeCheckpoint({ pFrom: 0.21, pTo: 0.264, pAt: 0.19 }).status).toBe("reverted");
  });

  it("하락도 같은 방식으로 잰다", () => {
    // 40% → 31% 하락. 35%면 절반 넘게 남았고, 39%면 거의 되돌린 것
    expect(judgeCheckpoint({ pFrom: 0.4, pTo: 0.31, pAt: 0.35 }).status).toBe("held");
    expect(judgeCheckpoint({ pFrom: 0.4, pTo: 0.31, pAt: 0.39 }).status).toBe("reverted");
  });

  it("값이 없으면 미확인 — 0으로 채우지 않는다", () => {
    const judged = judgeCheckpoint({ pFrom: 0.21, pTo: 0.264, pAt: null });
    expect(judged).toEqual({ status: "unknown", retention: null });
  });

  it("해석됐으면 값이 없어도 마감으로 남는다", () => {
    const judged = judgeCheckpoint({ pFrom: 0.21, pTo: 0.264, pAt: null, resolved: "yes" });
    expect(judged.status).toBe("resolved");
  });

  it("움직임이 0이면 남은 비율을 만들지 않는다", () => {
    expect(retentionOf(0.5, 0.5, 0.6)).toBeNull();
  });
});

describe("시계열에서 그 시각 값 고르기", () => {
  const points = [
    { t: 1_000, p: 0.2 },
    { t: 1_900, p: 0.24 },
    { t: 2_100, p: 0.26 },
  ];

  it("기준 시각을 넘지 않는 마지막 점을 쓴다", () => {
    expect(pickPriceAt(points, 2_000)).toEqual({ p: 0.24, t: 1_900 });
  });

  it("앞 점이 없으면 조금 뒤의 점을 쓴다", () => {
    expect(pickPriceAt(points, 900)).toEqual({ p: 0.2, t: 1_000 });
  });

  it("너무 멀리 떨어진 점은 쓰지 않는다", () => {
    expect(pickPriceAt(points, -5_000)).toBeNull();
  });

  it("범위를 벗어난 값은 버린다", () => {
    expect(pickPriceAt([{ t: 100, p: 1.5 }], 100)).toBeNull();
  });
});

describe("마켓 해석 읽기", () => {
  it("닫혔고 Yes가 1이면 yes", () => {
    expect(parseResolution({ closed: true, outcomes: '["Yes","No"]', outcomePrices: '["1","0"]' })).toEqual({ closed: true, outcome: "yes" });
  });

  it("아직 안 닫혔으면 결과를 말하지 않는다", () => {
    expect(parseResolution({ closed: false, outcomes: '["Yes","No"]', outcomePrices: '["0.4","0.6"]' })).toEqual({ closed: false, outcome: null });
  });

  it("닫혔어도 확정이 아니면 결과를 지어내지 않는다", () => {
    expect(parseResolution({ closed: true, outcomes: ["Yes", "No"], outcomePrices: ["0.5", "0.5"] })).toEqual({ closed: true, outcome: null });
  });

  it("모양이 다르면 닫히지 않은 것으로 본다", () => {
    expect(parseResolution(null)).toEqual({ closed: false, outcome: null });
    expect(parseResolution("nope")).toEqual({ closed: false, outcome: null });
  });
});

describe("요약 셈", () => {
  const rows = [
    { kind: "news" as const, status: "held" as const },
    { kind: "news" as const, status: "reverted" as const },
    { kind: "whale" as const, status: "partial" as const },
    { kind: "unknown" as const, status: "waiting" as const },
    { kind: "unknown" as const, status: "unknown" as const },
  ];

  it("상태별로 세고, 분모는 정해진 건수만 센다", () => {
    const tally = tallyRows(rows);
    expect(tally).toMatchObject({ total: 5, held: 1, partial: 1, reverted: 1, resolved: 0, waiting: 1, unknown: 1, decided: 3 });
    expect(heldShare(tally)).toBeCloseTo(1 / 3, 5);
  });

  it("종류로 좁힐 수 있다", () => {
    expect(tallyRows(rows, "news")).toMatchObject({ total: 2, held: 1, reverted: 1, decided: 2 });
    expect(tallyRows(rows, "whale")).toMatchObject({ total: 1, partial: 1, decided: 1 });
  });

  it("정해진 건수가 없으면 비율을 말하지 않는다", () => {
    const tally = tallyRows([{ kind: "unknown", status: "waiting" }]);
    expect(heldShare(tally)).toBeNull();
    expect(heldShareText(tally, "ko")).toBeNull();
  });
});

describe("화면 글자", () => {
  it("영어 화면에는 한글이 없다", () => {
    const kinds = ["news", "whale", "unknown"] as const;
    const statuses = ["held", "partial", "reverted", "resolved", "unknown", "waiting"] as const;
    const texts = [
      ...kinds.map((kind) => verdictLabel(kind, "en")),
      ...statuses.map((status) => statusLabel(status, "en")),
      tallyText(tallyRows([{ kind: "news", status: "held" }]), "en"),
      checkpointText({ status: "waiting", deltaPp: null, pAt: null, resolvedOutcome: null, note: null }, "en", 3_600_000),
      checkpointText({ status: "held", deltaPp: 4.2, pAt: 0.3, resolvedOutcome: null, note: null }, "en", 0),
      checkpointText({ status: "unknown", deltaPp: null, pAt: null, resolvedOutcome: null, note: null }, "en", 0),
      heldShareText({ total: 2, held: 1, partial: 0, reverted: 1, resolved: 0, unknown: 0, waiting: 0, decided: 2 }, "en") ?? "",
    ];
    for (const text of texts) expect(text).not.toMatch(/[가-힣]/);
  });

  it("대기 중은 남은 시간을 함께 적는다", () => {
    const text = checkpointText({ status: "waiting", deltaPp: null, pAt: null, resolvedOutcome: null, note: null }, "ko", 18 * 3_600_000);
    expect(text).toBe("대기 중 · 18시간 남음");
  });

  it("때가 지났는데 아직 안 읽은 칸은 «못 읽음»과 다르게 적는다", () => {
    const text = checkpointText({ status: "unknown", deltaPp: null, pAt: null, resolvedOutcome: null, note: "not_evaluated" }, "ko", 0);
    expect(text).toBe("미확인 · 채점 전");
    const failed = checkpointText({ status: "unknown", deltaPp: null, pAt: null, resolvedOutcome: null, note: "no_point" }, "ko", 0);
    expect(failed).toBe("미확인 · 그 시각 값을 못 읽음");
  });

  it("값을 읽었으면 확률과 변동을 함께 적는다", () => {
    const text = checkpointText({ status: "held", deltaPp: 4.2, pAt: 0.3, resolvedOutcome: null, note: null }, "ko", 0);
    expect(text).toBe("유지 · 30% · +4.2%p");
  });

  it("마감은 어느 쪽으로 끝났는지 적는다", () => {
    const text = checkpointText({ status: "resolved", deltaPp: 40, pAt: 1, resolvedOutcome: "yes", note: null }, "en", 0);
    expect(text).toContain("Resolved");
    expect(text).toContain("Yes");
  });

  it("%p 표기", () => {
    expect(formatPp(4.2)).toBe("+4.2%p");
    expect(formatPp(-0.02)).toBe("0.0%p");
    expect(formatPp(null)).toBe("—");
  });
});

describe("기록 id", () => {
  it("같은 마켓·같은 시각·같은 규칙이면 한 줄이다", () => {
    expect(buildRecordId("7509985", 1_700_000_000)).toBe(`7509985:1700000000:${ALGO_VERSION}`);
    expect(buildRecordId("7509985", 1_700_000_000)).toBe(buildRecordId("7509985", 1_700_000_000));
  });

  it("한 번에 내려 주는 행 수는 정해져 있다", () => {
    expect(MAX_ROWS).toBeLessThanOrEqual(60);
    const horizon: TrackHorizonHours = 24;
    expect(horizon).toBe(24);
  });
});
