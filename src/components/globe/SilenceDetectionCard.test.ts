import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  SILENCE_EXCLUDED_LABEL,
  SILENCE_NO_BASELINE_LABEL,
  SILENCE_OBSERVATION_NOTE,
  buildSilenceBoard,
  containsBannedPhrase,
  emptySilenceBoard,
  type SilenceSignalInput,
} from "@/lib/silenceDetection";
import { SilenceDetectionCard } from "./SilenceDetectionCard";

const NOW = Date.parse("2026-12-22T10:00:00Z");

const base = {
  group: "strait" as const,
  source: "IMF PortWatch (IMF/Oxford)",
  sourceUrl: "https://portwatch.imf.org/",
  minBaselineSamples: 20,
  baselineNote: { ko: "최근 7일 일평균 vs 앞선 90일 기준선", en: "7d vs prior 90d" },
  unit: { ko: "척/일", en: "ships/day" },
};

const signals: SilenceSignalInput[] = [
  {
    ...base,
    id: "strait:hormuz",
    label: { ko: "호르무즈 해협", en: "Strait of Hormuz" },
    feedState: "ok",
    current: 0,
    baseline: 80,
    baselineSampleDays: 90,
    lastSeenAt: "2026-12-21T00:00:00.000Z",
    observedAt: "2026-12-21T00:00:00.000Z",
  },
  {
    ...base,
    id: "strait:suez",
    label: { ko: "수에즈 운하", en: "Suez Canal" },
    feedState: "ok",
    current: 78,
    baseline: 80,
    baselineSampleDays: 90,
    lastSeenAt: "2026-12-21T00:00:00.000Z",
    observedAt: "2026-12-21T00:00:00.000Z",
  },
  {
    ...base,
    id: "adsb:mil",
    group: "adsb",
    label: { ko: "ADS-B 군용기 스냅숏", en: "ADS-B military snapshot" },
    source: "ADSB.lol · D1 cron",
    sourceUrl: "https://globe.adsb.lol/",
    feedState: "ok",
    current: 42,
    baseline: null,
    baselineSampleDays: 0,
    minBaselineSamples: 1,
    lastSeenAt: "2026-12-22T09:50:00.000Z",
  },
  {
    ...base,
    id: "strait:malacca",
    label: { ko: "믈라카 해협", en: "Strait of Malacca" },
    feedState: "unavailable",
    current: null,
    baseline: null,
    baselineSampleDays: 0,
    lastSeenAt: null,
  },
];

describe("SilenceDetectionCard — 상황실 요약 카드", () => {
  it("침묵 관측 줄에 허용 문구·현재 값·평시 기준치·마지막 관측 시각·출처를 함께 보여 준다", () => {
    const board = buildSilenceBoard(signals, NOW);
    const html = renderToStaticMarkup(createElement(SilenceDetectionCard, { board, loading: false, lang: "ko" }));

    expect(html).toContain("data-crink-silence");
    expect(html).toContain("data-silence-observed");
    expect(html).toContain(SILENCE_OBSERVATION_NOTE.ko);
    expect(html).toContain("호르무즈 해협");
    expect(html).toContain("0 척/일");
    expect(html).toContain("80 척/일");
    expect(html).toContain("-100.0%");
    expect(html).toContain("마지막 관측 2026-12-21 UTC");
    expect(html).toContain("IMF PortWatch (IMF/Oxford)");
    expect(html).toContain("portwatch.imf.org");
    expect(html).toContain('data-silence-verdict="silence"');
    expect(html).toContain('data-silence-feed="unavailable"');
  });

  it("기준선 미확보와 수집 상태 확인 불가를 침묵 줄과 분리해 표시한다", () => {
    const board = buildSilenceBoard(signals, NOW);
    const html = renderToStaticMarkup(createElement(SilenceDetectionCard, { board, loading: false, lang: "ko" }));

    expect(html).toContain("data-silence-baseline-missing");
    expect(html).toContain(SILENCE_NO_BASELINE_LABEL.ko);
    expect(html).toContain("ADS-B 군용기 스냅숏");

    expect(html).toContain("data-silence-excluded");
    expect(html).toContain(SILENCE_EXCLUDED_LABEL.ko);
    expect(html).toContain("믈라카 해협");

    // 평시 신호는 기준선 대비 변화만 보여 주고 침묵 줄에 서지 않는다
    expect(html).toContain("data-silence-normal");
    expect(html).not.toContain('data-silence-row="strait:malacca" data-silence-verdict="silence"');
  });

  it("영문 렌더에도 같은 규칙(미판정·제외 분리)이 적용된다", () => {
    const board = buildSilenceBoard(signals, NOW);
    const html = renderToStaticMarkup(createElement(SilenceDetectionCard, { board, loading: false, lang: "en" }));
    expect(html).toContain(SILENCE_OBSERVATION_NOTE.en);
    expect(html).toContain(SILENCE_NO_BASELINE_LABEL.en);
    expect(html).toContain(SILENCE_EXCLUDED_LABEL.en);
    expect(html).toContain("Last seen 2026-12-21 UTC");
  });

  it("로딩 중에는 확인 중 문구만, 요청 실패에는 수집 상태 확인 불가만 적는다", () => {
    const loading = renderToStaticMarkup(
      createElement(SilenceDetectionCard, { board: emptySilenceBoard(NOW), loading: true, lang: "ko" }),
    );
    expect(loading).toContain("수집 상태 확인 중…");
    expect(loading).not.toContain(SILENCE_OBSERVATION_NOTE.ko);

    const failed = renderToStaticMarkup(
      createElement(SilenceDetectionCard, {
        board: emptySilenceBoard(NOW, { requestFailed: true }),
        loading: false,
        lang: "ko",
      }),
    );
    expect(failed).toContain(SILENCE_EXCLUDED_LABEL.ko);
    expect(failed).not.toContain(SILENCE_OBSERVATION_NOTE.ko);
  });

  it("금지 문구(단정·공포)가 카드 HTML 어디에도 없다", () => {
    for (const lang of ["ko", "en"] as const) {
      const html = renderToStaticMarkup(
        createElement(SilenceDetectionCard, { board: buildSilenceBoard(signals, NOW), loading: false, lang }),
      );
      expect(containsBannedPhrase(html)).toBe(false);
    }
  });

  it("상황실 요약(CrinkWatchWindow)이 이 카드를 요약 탭에 끼운다", () => {
    const src = readFileSync(new URL("./CrinkWatchWindow.tsx", import.meta.url), "utf8");
    expect(src).toContain('import { SilenceDetectionCard } from "./SilenceDetectionCard"');
    expect(src).toContain("useSilenceDetection({ enabled: open, now })");
    expect(src).toContain("<SilenceDetectionCard board={silenceBoard} loading={silenceLoading} lang={lang} />");
    expect(src).toContain('data-crink-silence-wrap');
  });
});
