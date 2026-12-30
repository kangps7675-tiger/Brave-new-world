import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  PipelineHealthStripView,
  formatCheckedAge,
  type PipelineHealthStripViewProps,
} from "./PipelineHealthStrip";
import type {
  PipelineHealthPayload,
  PipelineHealthStatus,
  PipelineSourceHealth,
  PipelineSourceId,
} from "@/lib/pipelineHealth";
import type { PolymarketTrackRecordPayload } from "@/lib/polymarket/types";
import { emptyTally, type TrackTally } from "@/lib/polymarket/trackRecord";
import { buildVerdictAccuracyPayload, type VerdictAccuracyRecord } from "@/lib/verdictAccuracy";

/**
 * 1차 출처 생존 상태줄·원천 영수증 패널 가드.
 *
 * 여기서 보려는 것
 *  - 닫힌 알약: 「1차 출처 5/5 정상 · 방금 확인 · 가짜 데이터 0건」, 실패하면 「확인 불가」
 *  - 펼친 패널: 출처별 상태·지연·확인 시각·갱신 주기·원문 API 직통 링크·「자료 없으면 미확인」 원칙
 *  - 투명성: 실측 기록이 없으면 「실측 누적 중」, 있으면 오탐(되돌림)·미확인까지 숨기지 않고 셈
 *  - 영어 화면에 한국어가 새지 않는다
 */

const NOW = Date.parse("2026-12-18T10:00:00Z");

type SourceSeed = {
  id: PipelineSourceId;
  nameKo: string;
  nameEn: string;
  siteUrl: string;
  apiUrl: string;
  status: PipelineHealthStatus;
  latencyMs: number | null;
  error?: string | null;
};

const SEEDS: SourceSeed[] = [
  {
    id: "usgs",
    nameKo: "USGS 지진",
    nameEn: "USGS Earthquakes",
    siteUrl: "https://earthquake.usgs.gov/",
    apiUrl: "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&limit=1",
    status: "ok",
    latencyMs: 84,
  },
  {
    id: "federal-register",
    nameKo: "미국 연방관보",
    nameEn: "U.S. Federal Register",
    siteUrl: "https://www.federalregister.gov/",
    apiUrl: "https://www.federalregister.gov/api/v1/documents.json?per_page=1",
    status: "ok",
    latencyMs: 120,
  },
  {
    id: "ioda",
    nameKo: "IODA 인터넷 차단",
    nameEn: "IODA Internet Outages",
    siteUrl: "https://ioda.inetintel.cc.gatech.edu/",
    apiUrl: "https://api.ioda.inetintel.cc.gatech.edu/v2/outages/alerts?limit=1",
    status: "ok",
    latencyMs: 210,
  },
  {
    id: "polymarket-gamma",
    nameKo: "Polymarket Gamma",
    nameEn: "Polymarket Gamma",
    siteUrl: "https://polymarket.com/",
    apiUrl: "https://gamma-api.polymarket.com/events?limit=1",
    status: "ok",
    latencyMs: 95,
  },
  {
    id: "adsb-lol",
    nameKo: "ADSB.lol 군용기",
    nameEn: "ADSB.lol Military",
    siteUrl: "https://adsb.lol/",
    apiUrl: "https://api.adsb.lol/v2/mil",
    status: "ok",
    latencyMs: 311,
  },
];

function sourceFrom(seed: SourceSeed, checkedAt: string): PipelineSourceHealth {
  return {
    id: seed.id,
    nameKo: seed.nameKo,
    nameEn: seed.nameEn,
    siteUrl: seed.siteUrl,
    apiUrl: seed.apiUrl,
    cadenceKo: "지진 발생 즉시",
    cadenceEn: "Continuous",
    useKo: "지진 교차검증",
    useEn: "Quake cross-check",
    status: seed.status,
    ok: seed.status === "ok",
    httpStatus: seed.status === "down" ? 503 : 200,
    latencyMs: seed.status === "down" ? null : seed.latencyMs,
    checkedAt,
    error: seed.error ?? (seed.status === "down" ? "http_503" : seed.status === "degraded" ? "slow" : null),
  };
}

function makePayload(
  seeds: SourceSeed[] = SEEDS,
  over: Partial<PipelineHealthPayload> = {},
): PipelineHealthPayload {
  const checkedAt = over.checkedAt ?? new Date(NOW).toISOString();
  const sources = seeds.map((seed) => sourceFrom(seed, checkedAt));
  const summary = { total: sources.length, ok: 0, degraded: 0, down: 0 };
  for (const s of sources) summary[s.status] += 1;
  return {
    ok: true,
    allOk: summary.ok === summary.total,
    checkedAt,
    cached: false,
    cacheTtlMs: 300_000,
    sources,
    summary,
    ...over,
  };
}

function failingSeeds(): SourceSeed[] {
  return SEEDS.map((seed) => {
    if (seed.id === "ioda") return { ...seed, status: "degraded", error: "slow", latencyMs: 5_100 };
    if (seed.id === "adsb-lol") return { ...seed, status: "down", error: "http_503", latencyMs: null };
    return seed;
  });
}

function trackPayload(overall: Partial<TrackTally> | null, horizon = 24): PolymarketTrackRecordPayload {
  const summary =
    overall === null
      ? []
      : [
          {
            horizonHours: horizon,
            overall: { ...emptyTally(), ...overall },
            byKind: {
              news: emptyTally(),
              whale: emptyTally(),
              unknown: emptyTally(),
            },
          },
        ];
  return {
    ok: true,
    fetchedAt: new Date(NOW).toISOString(),
    algoVersion: "v1",
    rows: overall === null ? [] : [],
    summary,
  };
}

function render(over: Partial<PipelineHealthStripViewProps> & { lang?: "ko" | "en" } = {}): string {
  const props: PipelineHealthStripViewProps = {
    lang: over.lang ?? "ko",
    payload: makePayload(),
    state: "ready",
    open: false,
    nowMs: NOW + 10_000,
    onToggle: () => {},
    onClose: () => {},
    onRefresh: () => {},
    track: null,
    trackState: "idle",
    ...over,
  };
  return renderToStaticMarkup(createElement(PipelineHealthStripView, props));
}

const STALE_FRESHNESS: PipelineHealthPayload["freshness"] = [
  {
    id: "ais-hormuz",
    kind: "ais",
    nameKo: "호르무즈 해협 선박",
    nameEn: "Strait of Hormuz vessels",
    status: "down",
    count: 0,
    newestAt: null,
    detailKo: "0척 · 최근 6시간 위치 없음",
    detailEn: "0 vessels · no position in 6h",
  },
  {
    id: "quote-NG=F",
    kind: "quote",
    nameKo: "천연가스 선물",
    nameEn: "Natural gas futures",
    status: "ok",
    count: null,
    newestAt: "2026-12-18",
    detailKo: "12/18 기준 · Yahoo",
    detailEn: "as of 12/18 · Yahoo",
  },
];

describe("PipelineHealthStrip 핵심 데이터 신선도", () => {
  const payload = makePayload(SEEDS, {
    allOk: false,
    freshness: STALE_FRESHNESS,
    freshnessSummary: { total: 2, ok: 1, degraded: 0, down: 1, unknown: 0 },
  });

  it("출처 다섯 곳이 정상이어도 핵심 데이터 정상 수를 따로 적고, 빈 해역이 있으면 빨간 점이다", () => {
    const html = render({ payload });
    expect(html).toContain("1차 출처 5/5 정상");
    expect(html).toContain("핵심 데이터 1/2 정상");
    expect(html).toContain("bg-cv-danger");
  });

  it("패널에 해역·시세 줄을 그대로 싣는다", () => {
    const html = render({ payload, open: true });
    expect(html).toContain('data-pipeline-freshness="ais-hormuz"');
    expect(html).toContain("0척 · 최근 6시간 위치 없음");
    expect(html).toContain("비었거나 묵음");
    expect(html).toContain("12/18 기준 · Yahoo");
  });

  it("영어 화면", () => {
    const html = render({ payload, open: true, lang: "en" });
    expect(html).toContain("Core data 1/2 live");
    expect(html).toContain("Empty or stale");
    expect(html).not.toContain("핵심 데이터");
  });

  it("신선도 필드가 없던 응답은 예전처럼 그린다", () => {
    const html = render();
    expect(html).not.toContain("data-pipeline-freshness-pill");
  });
});

describe("PipelineHealthStrip 알약", () => {
  it("정상이면 「1차 출처 5/5 정상 · 방금 확인 · 가짜 데이터 0건」을 작게 보여 준다", () => {
    const html = render();
    expect(html).toContain("data-pipeline-health-strip");
    expect(html).toContain("1차 출처 5/5 정상");
    expect(html).toContain("방금 확인");
    expect(html).toContain("가짜 데이터 0건");
    expect(html).not.toContain("data-pipeline-health-panel");
  });

  it("저하·중단이 있으면 정상 수와 함께 저하·중단을 따로 적는다", () => {
    const html = render({ payload: makePayload(failingSeeds()), nowMs: NOW + 3 * 60_000 });
    expect(html).toContain("1차 출처 3/5 정상");
    expect(html).toContain("저하 1");
    expect(html).toContain("중단 1");
    expect(html).toContain("3분 전");
  });

  it("응답을 받지 못하면 「정상」으로 채우지 않고 확인 불가로 적는다", () => {
    const html = render({ payload: null, state: "failed" });
    expect(html).toContain("1차 출처 상태 확인 불가");
    expect(html).not.toContain("5/5 정상");
    expect(html).not.toContain("가짜 데이터 0건");
  });

  it("읽는 중에는 확인 중으로 적는다", () => {
    const html = render({ payload: null, state: "loading" });
    expect(html).toContain("1차 출처 확인 중");
    expect(html).not.toContain("정상");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = render({ lang: "en", payload: makePayload(failingSeeds()), nowMs: NOW + 120_000 });
    expect(html).toContain("Primary sources 3/5 live");
    expect(html).toContain("degraded 1");
    expect(html).toContain("down 1");
    expect(html).toContain("2m ago");
    expect(html).toContain("0 synthetic records");
    expect(html).not.toMatch(/[가-힣]/);
  });
});

describe("PipelineHealthStrip 패널", () => {
  it("펼치면 출처별 상태·지연·확인 시각·갱신 주기·원문 API 직통 링크와 원칙을 보여 준다", () => {
    const html = render({ open: true, payload: makePayload(SEEDS, { cached: true }) });
    expect(html).toContain("data-pipeline-health-panel");
    expect(html).toContain("1차 출처 생존 상태와 영수증");
    expect(html).toContain("자료가 없으면 미확인으로 비워 둡니다");
    expect(html).toContain("가짜 상태는 만들지 않습니다");
    expect(html).not.toMatch(/https:\/\/(sk-|ghp_)/);

    expect(html).toContain('data-pipeline-source="usgs"');
    expect(html).toContain('data-pipeline-status="ok"');
    expect(html).toContain("USGS 지진");
    expect(html).toContain("84ms · HTTP 200");
    expect(html).toContain("지진 발생 즉시");
    expect(html).toContain("지진 교차검증");
    expect(html).toContain('href="https://api.adsb.lol/v2/mil"');
    expect(html).toContain('href="https://earthquake.usgs.gov/"');
    expect(html).toContain("원문 API 직통");
    expect(html).toContain("원천 사이트");
    expect(html).toContain("최대 5분 캐시");
  });

  it("저하·중단 출처는 상태와 이유를 그대로 적는다", () => {
    const html = render({ open: true, payload: makePayload(failingSeeds()) });
    expect(html).toContain('data-pipeline-source="ioda"');
    expect(html).toContain('data-pipeline-status="degraded"');
    expect(html).toContain("저하 · slow");
    expect(html).toContain("5100ms · HTTP 200");
    expect(html).toContain('data-pipeline-source="adsb-lol"');
    expect(html).toContain('data-pipeline-status="down"');
    expect(html).toContain("중단 · http_503");
    expect(html).toContain("— · HTTP 503");
  });

  it("패널을 못 받았으면 실패 문구를 적고 출처 목록을 만들지 않는다", () => {
    const html = render({ open: true, payload: null, state: "failed", trackState: "failed" });
    expect(html).toContain("data-pipeline-health-failed");
    expect(html).toContain("「모두 정상」이 아닙니다");
    expect(html).not.toContain("data-pipeline-source-list");
  });

  it("영어 패널에는 한국어가 남지 않는다", () => {
    const html = render({
      lang: "en",
      open: true,
      payload: makePayload(failingSeeds()),
      track: trackPayload({
        total: 14,
        held: 6,
        partial: 2,
        reverted: 3,
        resolved: 1,
        unknown: 1,
        waiting: 1,
        decided: 12,
      }),
      trackState: "ready",
    });
    expect(html).toContain("Primary source health and receipts");
    expect(html).toContain("When a source has no data, we leave it blank as unconfirmed.");
    expect(html).toContain("Direct API");
    expect(html).toContain("Source site");
    expect(html).toContain("degraded 1");
    expect(html).not.toMatch(/[가-힣]/);
  });
});

describe("PipelineHealthStrip 투명성 블록", () => {
  it("실제 기록이 없으면 적중률을 지어내지 않고 「실측 누적 중」으로 둔다", () => {
    const html = render({ open: true, track: trackPayload(null), trackState: "ready" });
    expect(html).toContain("data-pipeline-track-collecting");
    expect(html).toContain("실측 누적 중");
    expect(html).not.toContain("가 절반 이상 남음");
  });

  it("기록이 있으면 오탐(되돌림)·미확인·대기까지 숨기지 않고 실측 수치만 적는다", () => {
    const html = render({
      open: true,
      track: trackPayload({
        total: 14,
        held: 6,
        partial: 2,
        reverted: 3,
        resolved: 1,
        unknown: 1,
        waiting: 1,
        decided: 12,
      }),
      trackState: "ready",
    });
    expect(html).toContain('data-pipeline-track-horizon="24"');
    expect(html).toContain("판정 12건: 유지 7 · 일부 2 · 되돌림 3");
    expect(html).toContain("58%가 절반 이상 남음");
    expect(html).toContain("되돌림(오탐) 3");
    expect(html).toContain("미확인 1");
    expect(html).toContain("대기 1");
    expect(html).toContain("숨기지 않고 따로 셉니다");
  });

  it("기록을 못 받았으면 「기록 없음」과 구분해 적고 비율을 만들지 않는다", () => {
    const html = render({ open: true, track: null, trackState: "failed" });
    expect(html).toContain("data-pipeline-track-unavailable");
    expect(html).toContain("적중 기록을 받지 못했습니다");
    expect(html).not.toContain("실측 누적 중");
    expect(html).not.toContain("가 절반 이상 남음");
  });

  it("읽는 중에는 실측 기록을 읽는 중으로 적는다", () => {
    const html = render({ open: true, track: null, trackState: "loading" });
    expect(html).toContain("실측 적중 기록을 읽는 중");
  });
});

describe("PipelineHealthStrip 유료 API 상한 표시", () => {
  const PAID_API = {
    day: "2026-12-19",
    cappedCount: 1,
    sources: [
      {
        source: "adsb" as const,
        nameKo: "ADS-B Exchange",
        nameEn: "ADS-B Exchange",
        calls: 4000,
        cap: 4000,
        capped: true,
        cappedAt: new Date(NOW).toISOString(),
      },
      {
        source: "marinetraffic" as const,
        nameKo: "MarineTraffic AIS",
        nameEn: "MarineTraffic AIS",
        calls: 10,
        cap: 2000,
        capped: false,
        cappedAt: null,
      },
    ],
  };

  it("상한에 닿으면 알약에 짧은 표시를 띄우고 패널에 원천별 호출 수를 적는다", () => {
    const html = render({ payload: makePayload(SEEDS, { paidApi: PAID_API }) });
    expect(html).toContain("1차 출처 5/5 정상");
    expect(html).toContain("data-pipeline-paid-cap");
    expect(html).toContain("유료 원천 상한 도달(D1 캐시 표시)");

    const open = render({ open: true, payload: makePayload(SEEDS, { paidApi: PAID_API }) });
    expect(open).toContain("data-pipeline-paid-api");
    expect(open).toContain("유료 API 일일 상한(UTC)");
    expect(open).toContain('data-pipeline-paid-source="adsb"');
    expect(open).toContain('data-capped="1"');
    expect(open).toContain("4000/4000 · 상한 도달");
    expect(open).toContain('data-pipeline-paid-source="marinetraffic"');
    expect(open).toContain("10/2000");
  });

  it("상한에 닿지 않았으면 알약에 상한 문구를 넣지 않는다", () => {
    const belowCap = {
      ...PAID_API,
      cappedCount: 0,
      sources: PAID_API.sources.map((s) => ({ ...s, calls: s.capped ? 0 : s.calls, capped: false, cappedAt: null })),
    };
    const html = render({ payload: makePayload(SEEDS, { paidApi: belowCap }) });
    expect(html).not.toContain("data-pipeline-paid-cap");
    expect(html).not.toContain("유료 원천 상한 도달");
  });

  it("유료 상한 표시에도 영어 화면에 한국어가 남지 않는다", () => {
    const html = render({ lang: "en", open: true, payload: makePayload(SEEDS, { paidApi: PAID_API }) });
    expect(html).toContain("Paid source cap reached (D1 cache shown)");
    expect(html).toContain("Paid API daily cap (UTC)");
    expect(html).toContain("4000/4000 · capped");
    expect(html).not.toMatch(/[가-힣]/);
  });
});

describe("PipelineHealthStrip 사건 배지 판정 적중률", () => {
  const accuracyRecord = (i: number, over: Partial<VerdictAccuracyRecord> = {}): VerdictAccuracyRecord => ({
    id: `v1:cluster-${i}`,
    clusterId: `cluster-${i}`,
    algoVersion: "v1",
    verdict: "confirmed",
    independentCount: 2,
    sources: ["Reuters", "AP"],
    title: `Iran seizes tanker near Strait of Hormuz ${i}`,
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
  });

  it("판정 기록을 못 받았으면 「기록 없음」과 구분해 적고 비율을 만들지 않는다", () => {
    const html = render({ open: true, accuracy: null, accuracyState: "failed" });
    expect(html).toContain("data-pipeline-verdict-accuracy");
    expect(html).toContain("data-pipeline-verdict-accuracy-unavailable");
    expect(html).toContain("판정 적중률을 받지 못했습니다");
    expect(html).not.toContain("data-pipeline-verdict-accuracy-rate");
  });

  it("읽는 중에는 실측 배지 판정 기록을 읽는 중으로 적는다", () => {
    const html = render({ open: true, accuracy: null, accuracyState: "loading" });
    expect(html).toContain("실측 배지 판정 기록을 읽는 중");
  });

  it("기록이 0건이면 적중률을 지어내지 않고 「실측 누적 중 (0건 기록 · 채점 대기)」로 둔다", () => {
    const html = render({
      open: true,
      accuracy: buildVerdictAccuracyPayload([], { now: NOW }),
      accuracyState: "ready",
    });
    expect(html).toContain("사건 배지 판정 적중률");
    expect(html).toContain("data-pipeline-verdict-accuracy-collecting=\"1\"");
    expect(html).toContain("실측 누적 중 (0건 기록 · 채점 대기)");
    expect(html).not.toContain("data-pipeline-verdict-accuracy-rate");
    expect(html).not.toContain("data-pipeline-verdict-accuracy-recent");
  });

  it("채점이 최소 표본 미만이면 건수만 적고 비율은 말하지 않는다", () => {
    const records = [
      accuracyRecord(1),
      accuracyRecord(2, { verdict: "likely", outcome: "upgraded", outcomeReason: "verdict_upgraded", observedVerdict: "confirmed" }),
      accuracyRecord(3, { verdict: "solo", outcome: "retracted", outcomeReason: "verdict_downgraded", observedVerdict: "nodata" }),
    ];
    const html = render({
      open: true,
      accuracy: buildVerdictAccuracyPayload(records, { now: NOW }),
      accuracyState: "ready",
    });
    expect(html).toContain("실측 누적 중 (3건 기록 · 채점 대기)");
    expect(html).toContain("누적 3건 · 채점 3건 · 대기 0건");
    expect(html).toContain("확인 · 채점 1건(유지 1 · 상향 0 · 오보·철회 0) · 표본 5건 미만이라 적중률 미표시");
    expect(html).toContain("단독 보도 · 채점 1건(유지 0 · 상향 0 · 오보·철회 1) · 표본 5건 미만이라 적중률 미표시");
    expect(html).not.toContain("data-pipeline-verdict-accuracy-rate");
  });

  it("표본이 모이면 적중률·판정별 분해·최근 채점 사례를 실측값만 적는다", () => {
    const records = [
      accuracyRecord(1),
      accuracyRecord(2),
      accuracyRecord(3),
      accuracyRecord(4, { outcome: "retracted", outcomeReason: "verdict_downgraded", observedVerdict: "likely" }),
      accuracyRecord(5, { outcome: "upgraded", outcomeReason: "verdict_upgraded", observedVerdict: "confirmed" }),
      accuracyRecord(6, { verdict: "likely" }),
    ];
    const html = render({
      open: true,
      accuracy: buildVerdictAccuracyPayload(records, { now: NOW }),
      accuracyState: "ready",
    });
    expect(html).toContain("data-pipeline-verdict-accuracy-rate=\"1\"");
    expect(html).toContain("적중률 83% · 95% 구간 44~97% (채점 6건: 유지 4 · 상향 1 · 오보·철회 1)");
    expect(html).toContain("누적 6건 · 채점 6건 · 대기 0건");
    expect(html).toContain("확인 · 80% · 95% 구간 38~96% (채점 5건: 유지 3 · 상향 1 · 오보·철회 1)");
    expect(html).toContain("유력 · 채점 1건(유지 1 · 상향 0 · 오보·철회 0) · 표본 5건 미만이라 적중률 미표시");
    expect(html).toContain("data-pipeline-verdict-accuracy-recent");
    expect(html).toContain("확인 → 유지 적중");
    expect(html).toContain("채점 5건 미만이면 적중률을 표시하지 않습니다");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const records = [
      accuracyRecord(1),
      accuracyRecord(2),
      accuracyRecord(3),
      accuracyRecord(4),
      accuracyRecord(5),
    ];
    const html = render({
      lang: "en",
      open: true,
      accuracy: buildVerdictAccuracyPayload(records, { now: NOW }),
      accuracyState: "ready",
    });
    expect(html).toContain("Case badge verdict accuracy");
    expect(html).toContain("Hit rate 100% · 95% range 57–100% (5 scored: held 5 · upgraded 0 · retracted 0)");
    expect(html).toContain("Recorded 5 · scored 5 · pending 0");
    expect(html).toContain("Confirmed · 100% · 95% range 57–100% (5 scored: held 5 · upgraded 0 · retracted 0)");
    expect(html).not.toMatch(/[가-힣]/);
  });
});

describe("formatCheckedAge", () => {
  it("방금·분·시간·일 단위로 한국어와 영어를 가른다", () => {
    expect(formatCheckedAge(new Date(NOW).toISOString(), NOW + 10_000, false)).toBe("방금 확인");
    expect(formatCheckedAge(new Date(NOW).toISOString(), NOW + 10_000, true)).toBe("just now");
    expect(formatCheckedAge(new Date(NOW).toISOString(), NOW + 5 * 60_000, false)).toBe("5분 전");
    expect(formatCheckedAge(new Date(NOW).toISOString(), NOW + 2 * 3_600_000, true)).toBe("2h ago");
    expect(formatCheckedAge(new Date(NOW).toISOString(), NOW + 26 * 3_600_000, false)).toBe("1일 전");
    expect(formatCheckedAge("not-a-date", NOW, false)).toBeNull();
  });
});
