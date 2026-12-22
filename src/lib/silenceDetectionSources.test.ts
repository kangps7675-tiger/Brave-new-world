import { describe, expect, it } from "vitest";
import { BGP_THRESHOLDS, type BgpCountrySnapshot, type BgpRoutingPayload } from "@/lib/bgpRouting";
import { buildStraitTransitSnapshot, shiftIsoDate } from "@/lib/straitTransit";
import { evaluateSilenceSignal, buildSilenceBoard } from "@/lib/silenceDetection";
import {
  adsbMilSignalFromRollup,
  aisGateSignalsFromRollup,
  bgpSignalsFromPayload,
  straitSignalsFromSnapshot,
  type SilenceDbRollup,
} from "@/lib/silenceDetectionSources";

const NOW = Date.parse("2026-12-22T10:00:00Z");
const YESTERDAY = "2026-12-21";

function row(portid: string, date: string, total: number) {
  return { portid, date, total, tanker: total, cargo: total };
}

function straitRows() {
  const rows = [];
  // 호르무즈: 최근 7일 0척, 직전 90일 하루 80척 → 침묵
  for (let i = 0; i < 7; i += 1) rows.push(row("chokepoint6", shiftIsoDate(YESTERDAY, -i), 0));
  for (let i = 7; i < 97; i += 1) rows.push(row("chokepoint6", shiftIsoDate(YESTERDAY, -i), 80));
  // 수에즈: 최근 7일도 하루 80척 → 평시
  for (let i = 0; i < 7; i += 1) rows.push(row("chokepoint1", shiftIsoDate(YESTERDAY, -i), 80));
  for (let i = 7; i < 97; i += 1) rows.push(row("chokepoint1", shiftIsoDate(YESTERDAY, -i), 80));
  // 바브엘만데브: 최근 3일만 있고 기준선 이력 없음 → 기준선 미확보
  for (let i = 0; i < 3; i += 1) rows.push(row("chokepoint4", shiftIsoDate(YESTERDAY, -i), 50));
  // 믈라카: 자료가 30일 전에 끊김 → stale → 제외
  const oldLatest = shiftIsoDate(YESTERDAY, -30);
  for (let i = 0; i < 40; i += 1) rows.push(row("chokepoint5", shiftIsoDate(oldLatest, -i), 40));
  return rows;
}

describe("straitSignalsFromSnapshot", () => {
  it("상류 실패(null)면 4개 해협 모두 수집 상태 확인 불가로 두고, 0건 침묵으로 만들지 않는다", () => {
    const signals = straitSignalsFromSnapshot(null, NOW);
    expect(signals).toHaveLength(4);
    expect(signals.every((s) => s.feedState === "unavailable")).toBe(true);
    expect(signals.every((s) => evaluateSilenceSignal(s, NOW).verdict === "excluded_unavailable")).toBe(true);
  });

  it("0척 급감 → 침묵, 평시 → 정상, 기준선 없음 → 기준선 미확보, 오래된 자료 → 제외", () => {
    const snapshot = buildStraitTransitSnapshot(straitRows(), { now: NOW });
    const signals = straitSignalsFromSnapshot(snapshot, NOW);
    const byId = new Map(signals.map((s) => [s.id, evaluateSilenceSignal(s, NOW)]));

    const hormuz = byId.get("strait:hormuz")!;
    expect(hormuz.verdict).toBe("silence");
    expect(hormuz.current).toBe(0);
    expect(hormuz.baseline).toBe(80);
    expect(hormuz.lastSeenAt).toBe(`${YESTERDAY}T00:00:00.000Z`);

    const suez = byId.get("strait:suez")!;
    expect(suez.verdict).toBe("normal");

    const bab = byId.get("strait:bab-el-mandeb")!;
    expect(bab.verdict).toBe("baseline_missing");
    expect(bab.statusLabel.ko).toBe("기준선 미확보");

    const malacca = byId.get("strait:malacca")!;
    expect(malacca.verdict).toBe("excluded_unavailable");
    expect(malacca.feedState).toBe("stale");
  });
});

function rollup(overrides: Partial<SilenceDbRollup> = {}): SilenceDbRollup {
  return {
    aisLastIngestedAt: new Date(NOW - 10 * 60_000).toISOString(),
    adsbMilLastIngestedAt: new Date(NOW - 10 * 60_000).toISOString(),
    adsbMilFreshCount: 42,
    aisGates: [
      {
        zoneId: "hormuz",
        currentCount: 0,
        baselineTotal: 140,
        baselineDaysWithData: 7,
        lastSeenAt: new Date(NOW - 30 * 3_600_000).toISOString(),
      },
      {
        zoneId: "suez",
        currentCount: 140,
        baselineTotal: 140,
        baselineDaysWithData: 7,
        lastSeenAt: new Date(NOW - 3_600_000).toISOString(),
      },
      {
        zoneId: "taiwan-strait",
        currentCount: 0,
        baselineTotal: 10,
        baselineDaysWithData: 2,
        lastSeenAt: new Date(NOW - 6 * 3_600_000).toISOString(),
      },
    ],
    ...overrides,
  };
}

describe("aisGateSignalsFromRollup", () => {
  it("AIS 수집기가 2시간 넘게 멈춘(stale)면 0건이어도 전부 제외한다", () => {
    const stale = rollup({ aisLastIngestedAt: new Date(NOW - 5 * 3_600_000).toISOString() });
    const board = buildSilenceBoard(aisGateSignalsFromRollup(stale, NOW), NOW);
    expect(board.observed).toHaveLength(0);
    expect(board.allExcluded).toBe(true);
    expect(board.excluded.every((v) => v.feedState === "stale")).toBe(true);
  });

  it("D1 읽기 실패(null)면 전부 제외한다", () => {
    const board = buildSilenceBoard(aisGateSignalsFromRollup(null, NOW), NOW);
    expect(board.observed).toHaveLength(0);
    expect(board.excluded.length).toBeGreaterThanOrEqual(11);
  });

  it("수집기가 살아 있으면 게이트별로 침묵·평시·기준선 미확보를 가른다", () => {
    const signals = aisGateSignalsFromRollup(rollup(), NOW);
    const byId = new Map(signals.map((s) => [s.id, evaluateSilenceSignal(s, NOW)]));

    const hormuz = byId.get("ais:hormuz")!;
    expect(hormuz.verdict).toBe("silence");
    expect(hormuz.current).toBe(0);
    expect(hormuz.baseline).toBe(20);
    expect(hormuz.isZero).toBe(true);

    expect(byId.get("ais:suez")!.verdict).toBe("normal");

    // 표본 2일(최소 4일) → 기준선 미확보
    expect(byId.get("ais:taiwan-strait")!.verdict).toBe("baseline_missing");
    // 표본·이력 없음 → 기준선 미확보(0건이라도 침묵 아님)
    const malacca = byId.get("ais:malacca")!;
    expect(malacca.verdict).toBe("baseline_missing");
    expect(malacca.statusLabel.ko).toBe("기준선 미확보");
  });
});

describe("adsbMilSignalFromRollup", () => {
  it("신선한 스냅숏이어도 일별 기준선이 없어 기준선 미확보로만 둔다", () => {
    const view = evaluateSilenceSignal(adsbMilSignalFromRollup(rollup(), NOW), NOW);
    expect(view.feedState).toBe("ok");
    expect(view.verdict).toBe("baseline_missing");
    expect(view.current).toBe(42);
  });

  it("스냅숏이 25분을 넘겼거나 없으면 제외한다", () => {
    const stale = evaluateSilenceSignal(
      adsbMilSignalFromRollup(rollup({ adsbMilLastIngestedAt: new Date(NOW - 40 * 60_000).toISOString() }), NOW),
      NOW,
    );
    expect(stale.verdict).toBe("excluded_unavailable");
    expect(stale.feedState).toBe("stale");

    const missing = evaluateSilenceSignal(adsbMilSignalFromRollup(null, NOW), NOW);
    expect(missing.verdict).toBe("excluded_unavailable");
  });
});

function bgpCountry(overrides: Partial<BgpCountrySnapshot> & { code: BgpCountrySnapshot["code"] }): BgpCountrySnapshot {
  return {
    nameKo: "국가",
    nameEn: "Country",
    lat: 0,
    lng: 0,
    observedAt: new Date(NOW - 30 * 60_000).toISOString(),
    stepHours: 1,
    v4: 1000,
    v6: 100,
    asns: 20,
    v4Step: null,
    asnsStep: null,
    v4Change24h: { delta: -30, pct: -3 },
    v6Change24h: null,
    asnsChange24h: null,
    alerts: [],
    sourceUrl: "https://stat.ripe.net/data/country-resource-stats/data.json?resource=UA",
    ...overrides,
  };
}

function bgpPayload(): BgpRoutingPayload {
  return {
    ok: true,
    fetchedAt: new Date(NOW).toISOString(),
    countries: [
      bgpCountry({
        code: "UA",
        nameKo: "우크라이나",
        nameEn: "Ukraine",
        v4: 800,
        v4Change24h: { delta: -400, pct: -33.3 },
      }),
      bgpCountry({ code: "IR", nameKo: "이란", nameEn: "Iran", v4: 1000 }),
      bgpCountry({
        code: "IL",
        nameKo: "이스라엘",
        nameEn: "Israel",
        observedAt: new Date(NOW - 20 * 3_600_000).toISOString(),
      }),
    ],
    failures: [
      { code: "TW", error: "upstream_http_503" },
      { code: "RU", error: "timeout" },
      { code: "PS", error: "upstream_http_403" },
    ],
    alertCount: 0,
    thresholds: BGP_THRESHOLDS,
    sourceUrl: "https://stat.ripe.net/",
    attribution: "RIPE NCC (RIPEstat)",
    commercialNote: "비상업",
  };
}

describe("bgpSignalsFromPayload", () => {
  it("24시간 전 대비 -25% 이하는 침묵, 실패 국가는 제외, 오래된 관측은 stale 제외", () => {
    const signals = bgpSignalsFromPayload(bgpPayload(), NOW);
    expect(signals).toHaveLength(6);
    const byId = new Map(signals.map((s) => [s.id, evaluateSilenceSignal(s, NOW)]));

    const ua = byId.get("bgp:UA:v4")!;
    expect(ua.verdict).toBe("silence");
    expect(ua.baseline).toBe(1200);
    expect(ua.dropPct).toBe(-33.3);

    expect(byId.get("bgp:IR:v4")!.verdict).toBe("normal");

    // 상류 503·timeout·403으로 실패한 국가 — 기준선이 없어도 침묵이 아니라 제외
    expect(byId.get("bgp:TW:v4")!.verdict).toBe("excluded_unavailable");
    expect(byId.get("bgp:RU:v4")!.verdict).toBe("excluded_unavailable");
    expect(byId.get("bgp:PS:v4")!.verdict).toBe("excluded_unavailable");

    // 관측 시각이 12시간을 넘김 → stale 제외
    expect(byId.get("bgp:IL:v4")!.verdict).toBe("excluded_unavailable");
    expect(byId.get("bgp:IL:v4")!.feedState).toBe("stale");
  });

  it("BGP 전체 실패(null)면 6개국 모두 제외한다", () => {
    const board = buildSilenceBoard(bgpSignalsFromPayload(null, NOW), NOW);
    expect(board.observed).toHaveLength(0);
    expect(board.allExcluded).toBe(true);
    expect(board.excluded).toHaveLength(6);
  });
});
