import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MobileVerdictAccuracyBlock } from "./MobileMoreTab";
import { buildVerdictAccuracyPayload, type VerdictAccuracyRecord } from "@/lib/verdictAccuracy";

/**
 * 폰 「더보기」의 사건 배지 판정 적중률 블록 — SSR로 문구·정직성만 본다.
 *  - 기록 0건·표본 부족이면 비율을 지어내지 않고 「실측 누적 중 (N건 기록 · 채점 대기)」
 *  - 실패는 「기록 없음」과 구분
 *  - 영어 화면에 한국어가 남지 않는다
 */

const NOW = Date.parse("2026-12-21T00:00:00Z");

function record(i: number, over: Partial<VerdictAccuracyRecord> = {}): VerdictAccuracyRecord {
  return {
    id: `v1:cluster-${i}`,
    clusterId: `cluster-${i}`,
    algoVersion: "v1",
    verdict: "confirmed",
    independentCount: 2,
    sources: ["Reuters", "AP"],
    title: "Iran seizes tanker near Strait of Hormuz",
    link: null,
    theater: "middle-east",
    firstSeenAt: Math.floor((NOW - 24 * 3_600_000) / 1000),
    recordedAt: new Date(NOW - 24 * 3_600_000).toISOString(),
    outcome: "held",
    outcomeReason: "same_verdict",
    observedVerdict: "confirmed",
    observedAt: Math.floor((NOW - 16 * 3_600_000) / 1000),
    evaluatedAt: new Date(NOW - 16 * 3_600_000).toISOString(),
    ...over,
  };
}

describe("MobileVerdictAccuracyBlock", () => {
  it("읽는 중 문구를 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileVerdictAccuracyBlock, { en: false, accuracy: null, accuracyState: "loading" }),
    );
    expect(html).toContain("data-mobile-verdict-accuracy");
    expect(html).toContain("실측 배지 판정 기록을 읽는 중");
  });

  it("못 받았으면 기록 없음과 구분해 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileVerdictAccuracyBlock, { en: false, accuracy: null, accuracyState: "failed" }),
    );
    expect(html).toContain("data-mobile-verdict-accuracy-unavailable");
    expect(html).toContain("판정 적중률을 받지 못했습니다");
  });

  it("기록이 0건이면 「실측 누적 중 (0건 기록 · 채점 대기)」로 둔다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileVerdictAccuracyBlock, {
        en: false,
        accuracy: buildVerdictAccuracyPayload([], { now: NOW }),
        accuracyState: "ready",
      }),
    );
    expect(html).toContain("실측 누적 중 (0건 기록 · 채점 대기)");
    expect(html).toContain("data-mobile-verdict-accuracy-collecting");
    expect(html).not.toContain("data-mobile-verdict-accuracy-rate");
  });

  it("표본이 모이면 적중률과 판정별 분해를 적는다", () => {
    const records = [
      record(1),
      record(2),
      record(3),
      record(4, { outcome: "retracted", outcomeReason: "verdict_downgraded", observedVerdict: "likely" }),
      record(5, { outcome: "upgraded", outcomeReason: "verdict_upgraded", observedVerdict: "confirmed" }),
    ];
    const html = renderToStaticMarkup(
      createElement(MobileVerdictAccuracyBlock, {
        en: false,
        accuracy: buildVerdictAccuracyPayload(records, { now: NOW }),
        accuracyState: "ready",
      }),
    );
    expect(html).toContain("적중률 80% · 95% 구간 38~96% (채점 5건: 유지 3 · 상향 1 · 오보·철회 1)");
    expect(html).toContain("누적 5건 · 채점 5건 · 대기 0건");
    expect(html).toContain("확인 · 80% · 95% 구간 38~96% (채점 5건: 유지 3 · 상향 1 · 오보·철회 1)");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileVerdictAccuracyBlock, {
        en: true,
        accuracy: buildVerdictAccuracyPayload([], { now: NOW }),
        accuracyState: "ready",
      }),
    );
    expect(html).toContain("Case badge verdict accuracy");
    expect(html).toContain("Collecting live measurements (0 recorded · awaiting scoring)");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
