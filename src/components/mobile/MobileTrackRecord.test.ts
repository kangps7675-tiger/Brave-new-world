import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MobileTrackRecordCard } from "@/components/mobile/MobileTrackRecord";
import { emptyTally, trackRecordHeadline, type TrackTally } from "@/lib/polymarket/trackRecord";
import type {
  PolymarketTrackCheckpoint,
  PolymarketTrackHorizonSummary,
  PolymarketTrackRecordPayload,
  PolymarketTrackRecordRow,
} from "@/lib/polymarket/types";

/**
 * 폰 선행 적중 기록(Track Record) 카드 — SSR 문구·정직성 검증.
 *
 * 핵심 계약
 *  - 기록이 0건이거나 채점 표본이 모자라면 비율을 지어내지 않고 「실측 누적 중」으로 적는다.
 *  - 대기 중·미확인은 적중으로 세지 않는다.
 *  - 영어 화면에 한글이 새지 않는다.
 */

const NOW = Date.parse("2026-12-21T03:00:00Z");
const SPIKE_AT = Math.floor(Date.parse("2026-12-20T00:00:00Z") / 1000);

function tally(over: Partial<TrackTally> = {}): TrackTally {
  const base = emptyTally();
  return {
    ...base,
    ...over,
    decided:
      over.decided ??
      (over.held ?? 0) + (over.partial ?? 0) + (over.reverted ?? 0) + (over.resolved ?? 0),
  };
}

function summaryFor(horizonHours: number, overall: TrackTally): PolymarketTrackHorizonSummary {
  return {
    horizonHours,
    overall,
    byKind: {
      news: overall,
      whale: emptyTally(),
      unknown: emptyTally(),
    },
  };
}

function payload(over: {
  rows?: PolymarketTrackRecordRow[];
  overall?: TrackTally;
} = {}): PolymarketTrackRecordPayload {
  const overall = over.overall ?? emptyTally();
  return {
    ok: true,
    fetchedAt: new Date(NOW).toISOString(),
    algoVersion: "v1",
    rows: over.rows ?? [],
    summary: [summaryFor(24, overall), summaryFor(168, overall)],
  };
}

function checkpoint(over: Partial<PolymarketTrackCheckpoint> = {}): PolymarketTrackCheckpoint {
  return {
    horizonHours: 24,
    checkpointAt: SPIKE_AT + 24 * 3_600,
    status: "held",
    pAt: 0.28,
    priceAt: SPIKE_AT + 24 * 3_600,
    deltaPp: 2.1,
    retention: 0.84,
    resolvedOutcome: null,
    source: "data-api",
    note: null,
    evaluatedAt: null,
    ...over,
  };
}

function row(over: Partial<PolymarketTrackRecordRow> = {}): PolymarketTrackRecordRow {
  return {
    id: "7509985:1766188800:v1",
    marketId: "7509985",
    question: "Will the Strait of Hormuz close before January?",
    url: "https://polymarket.com/event/hormuz",
    direction: "spike",
    pFrom: 0.21,
    pTo: 0.259,
    deltaPp: 4.9,
    spikeAt: SPIKE_AT,
    verdictKind: "news",
    facts: { hasNews: true, newsAt: new Date(SPIKE_AT * 1000).toISOString(), newsSource: "Reuters", pressEmpty: null, whaleUsd: null, whaleAt: null, whaleSide: null },
    algoVersion: "v1",
    checkpoints: [checkpoint()],
    ...over,
  };
}

describe("MobileTrackRecordCard", () => {
  it("처음 읽는 중에는 제목과 읽는 중 문구를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileTrackRecordCard, { lang: "ko", data: null, state: "loading", now: NOW }),
    );
    expect(html).toContain("data-mobile-track-record");
    expect(html).toContain("선행 적중 기록");
    expect(html).toContain("지난 판정을 읽는 중…");
    expect(html).not.toContain("<svg");
  });

  it("기록이 0건이면 비율을 지어내지 않고 「실측 누적 중 (0건 기록 · 채점 대기)」으로 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileTrackRecordCard, { lang: "ko", data: payload({ overall: emptyTally() }), state: "ready", now: NOW }),
    );
    expect(html).toContain("실측 누적 중 (0건 기록 · 채점 대기)");
    expect(html).toContain('data-mobile-track-record-collecting="1"');
    expect(html).not.toContain("data-mobile-track-record-rate");
    expect(html).not.toContain("%가 절반 이상 남음");
    expect(html).toContain("아직 기록이 없습니다");
  });

  it("기록은 있지만 채점 전이면 「실측 누적 중 (N건 기록 · 채점 대기)」으로 적는다", () => {
    const waitingOverall = tally({ total: 3, waiting: 3 });
    const waitingRow = row({
      checkpoints: [checkpoint({ status: "waiting", pAt: null, priceAt: null, deltaPp: null, retention: null, source: "none" })],
    });
    const html = renderToStaticMarkup(
      createElement(MobileTrackRecordCard, {
        lang: "ko",
        data: payload({ rows: [waitingRow], overall: waitingOverall }),
        state: "ready",
        now: NOW,
      }),
    );
    expect(html).toContain("실측 누적 중 (3건 기록 · 채점 대기)");
    expect(html).toContain('data-mobile-track-record-collecting="1"');
    expect(html).not.toContain("data-mobile-track-record-rate");
  });

  it("채점이 5건 미만이면 비율을 말하지 않고 표본 미만이라고 적는다", () => {
    const small = tally({ total: 6, held: 2, decided: 2, waiting: 4 });
    const html = renderToStaticMarkup(
      createElement(MobileTrackRecordCard, {
        lang: "ko",
        data: payload({ rows: [row()], overall: small }),
        state: "ready",
        now: NOW,
      }),
    );
    expect(html).toContain("실측 누적 중 (6건 기록 · 채점 2건 · 표본 5건 미만이라 비율 미표시)");
    expect(html).not.toContain("%가 절반 이상 남음");
  });

  it("표본이 차면 분모를 숨기지 않고 유지 비율을 적는다", () => {
    const enough = tally({ total: 6, held: 4, reverted: 1, decided: 5, waiting: 1 });
    const html = renderToStaticMarkup(
      createElement(MobileTrackRecordCard, {
        lang: "ko",
        data: payload({ rows: [row()], overall: enough }),
        state: "ready",
        now: NOW,
      }),
    );
    expect(html).toContain("판정 5건: 유지 4 · 일부 0 · 되돌림 1 (대기 1)");
    expect(html).toContain("80%가 절반 이상 남음");
    expect(html).toContain('data-mobile-track-record-rate="1"');
    expect(html).toContain("보도 확인 4/5");
  });

  it("펼치면 알림마다 확률 변화와 판정 결과를 보여 준다", () => {
    const held = row();
    const pending = row({
      id: "7509986:1766188800:v1",
      question: "Will Brent hit $85 in December?",
      verdictKind: "whale",
      checkpoints: [checkpoint({ status: "waiting", pAt: null, priceAt: null, deltaPp: null, retention: null, source: "none" })],
    });
    const html = renderToStaticMarkup(
      createElement(MobileTrackRecordCard, {
        lang: "ko",
        data: payload({ rows: [held, pending], overall: tally({ total: 2, held: 1, decided: 1, waiting: 1 }) }),
        state: "ready",
        expanded: true,
        onToggle: () => undefined,
        now: NOW,
      }),
    );
    expect(html).toContain("data-mobile-track-record-rows");
    expect(html).toContain("Will the Strait of Hormuz close before January?");
    expect(html).toContain("유지 · 28% · +2.1%p");
    expect(html).toContain("대기 중 · ");
    expect(html).toContain('data-mobile-track-record-row="held"');
    expect(html).toContain('data-mobile-track-record-row="waiting"');
  });

  it("접힌 상태에서는 목록을 지어내지 않고 펼침 버튼만 둔다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileTrackRecordCard, {
        lang: "ko",
        data: payload({ rows: [row()], overall: tally({ total: 1, held: 1, decided: 1 }) }),
        state: "ready",
        expanded: false,
        onToggle: () => undefined,
        now: NOW,
      }),
    );
    expect(html).toContain("data-mobile-track-record-toggle");
    expect(html).toContain("1건 펼치기");
    expect(html).not.toContain("data-mobile-track-record-rows");
  });

  it("실패는 「기록 없음」과 구분해 적고, 읽기 전용·비권유 문구를 남긴다", () => {
    const failed = renderToStaticMarkup(
      createElement(MobileTrackRecordCard, { lang: "ko", data: null, state: "failed", now: NOW }),
    );
    expect(failed).toContain("적중 기록을 받지 못했습니다. 「알림 없음」과는 다릅니다.");
    expect(failed).toContain("대기 중·미확인은 적중으로 세지 않습니다");
    expect(failed).toContain("읽기 전용");

    const ok = renderToStaticMarkup(
      createElement(MobileTrackRecordCard, { lang: "ko", data: payload(), state: "ready", now: NOW }),
    );
    expect(ok).toContain("대기 중·미확인은 적중으로 세지 않습니다");
    expect(ok).toContain("읽기 전용입니다. 매매를 권하지 않고 확률이 어디로 갔는지만 적습니다.");
  });

  it("영어 화면에는 한글이 없다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileTrackRecordCard, {
        lang: "en",
        data: payload({ rows: [row()], overall: tally({ total: 6, held: 4, reverted: 1, decided: 5, waiting: 1 }) }),
        state: "ready",
        expanded: true,
        onToggle: () => undefined,
        now: NOW,
      }),
    );
    expect(html).toContain("Verdict track record");
    expect(html).toContain("24h");
    expect(html).toContain("7d");
    expect(html).not.toMatch(/[가-힣]/);
  });
});

describe("trackRecordHeadline", () => {
  it("0건·대기·표본 부족은 collecting, 표본이 차면 rate", () => {
    expect(trackRecordHeadline(emptyTally(), "ko")).toEqual({
      collecting: true,
      text: "실측 누적 중 (0건 기록 · 채점 대기)",
    });
    expect(trackRecordHeadline(tally({ total: 2, waiting: 2 }), "ko").text).toBe("실측 누적 중 (2건 기록 · 채점 대기)");
    expect(trackRecordHeadline(tally({ total: 3, held: 1, decided: 1 }), "ko").collecting).toBe(true);
    const ready = trackRecordHeadline(tally({ total: 5, held: 3, partial: 2, decided: 5 }), "ko");
    expect(ready.collecting).toBe(false);
    expect(ready.text).toContain("판정 5건: 유지 3 · 일부 2 · 되돌림 0");
    // 절반 이상 남은 것은 유지(held + resolved)뿐 — 일부 되돌림 2건은 분모에만 들어간다
    expect(ready.text).toContain("60%가 절반 이상 남음");
  });
});
