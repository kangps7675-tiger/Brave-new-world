import { describe, expect, it } from "vitest";
import {
  POWER_FOCUS,
  createGridFlashTracker,
  ingestBgpFlash,
  ingestPowerGridFlash,
  type GridFlashTracker,
} from "@/lib/gridBgpFlash";
import { BGP_FOCUS } from "@/lib/facilityFocus";
import { BGP_COUNTRIES } from "@/lib/bgpRouting";
import { DEFAULT_POWER_THRESHOLDS, type PowerGridMarket, type PowerGridPayload } from "@/lib/powerGrid";
import type { BgpCountrySnapshot, BgpRoutingPayload } from "@/lib/bgpRouting";

const NOW = Date.parse("2026-12-18T17:00:00Z");

function market(over: Partial<PowerGridMarket> = {}): PowerGridMarket {
  return {
    id: "uk",
    nameKo: "영국",
    nameEn: "United Kingdom",
    currency: "GBP",
    price: 160.79,
    unit: "£/MWh",
    observedAt: "2026-12-18T16:30:00.000Z",
    periodLabel: "Settlement period 34",
    change24h: 20.79,
    change24hPct: 14.9,
    high24h: 166.58,
    low24h: 129.86,
    alerts: [],
    sourceName: "Elexon BMRS",
    sourceUrl: "https://bmrs.elexon.co.uk/",
    attribution: "Contains BMRS data © Elexon Limited copyright and database right 2026",
    ...over,
  };
}

function powerPayload(markets: PowerGridMarket[]): PowerGridPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-18T17:00:00.000Z",
    thresholds: DEFAULT_POWER_THRESHOLDS,
    markets,
    failures: [],
  };
}

function country(over: Partial<BgpCountrySnapshot> = {}): BgpCountrySnapshot {
  return {
    code: "UA",
    nameKo: "우크라이나",
    nameEn: "Ukraine",
    lat: BGP_FOCUS.UA.lat,
    lng: BGP_FOCUS.UA.lng,
    observedAt: "2026-12-18T16:00:00.000Z",
    stepHours: 1,
    v4: 11500,
    v6: 969,
    asns: 1406,
    v4Step: { delta: 0, pct: 0 },
    asnsStep: { delta: 0, pct: 0 },
    v4Change24h: { delta: 0, pct: 0 },
    v6Change24h: { delta: 0, pct: 0 },
    asnsChange24h: { delta: 0, pct: 0 },
    alerts: [],
    sourceUrl: "https://stat.ripe.net/data/country-resource-stats/data.json?resource=UA&resolution=1h",
    ...over,
  };
}

function bgpPayload(countries: BgpCountrySnapshot[]): BgpRoutingPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-18T17:00:00.000Z",
    countries,
    failures: [],
    alertCount: countries.reduce((sum, c) => sum + c.alerts.length, 0),
    thresholds: {
      dropPct: -2,
      dropMin: 25,
      v6DropPct: -6,
      v6DropMin: 40,
      stepDropPct: -1,
      stepDropMin: 20,
      surgePct: 5,
      surgeMin: 25,
      v6SurgePct: 10,
      v6SurgeMin: 50,
      asnChangePct: 2,
      asnChangeMin: 5,
    },
    sourceUrl: "https://stat.ripe.net/",
    attribution: "RIPEstat · RIPE NCC",
    commercialNote: "RIPEstat 데이터는 비상업 이용만 허용 (유료화 전 RIPE NCC 서면 허가 필요)",
  };
}

describe("전력 도매가 flash 전환 감지", () => {
  it("첫 스냅샷은 기준선으로만 기록하고 울리지 않는다", () => {
    const tracker = createGridFlashTracker();
    const first = ingestPowerGridFlash(tracker, powerPayload([market({ alerts: ["spike"] })]), NOW);
    expect(first.inputs).toEqual([]);
    expect(first.tracker.powerSeen.uk).toEqual(["spike"]);

    const again = ingestPowerGridFlash(first.tracker, powerPayload([market({ alerts: ["spike"] })]), NOW + 120_000);
    expect(again.inputs).toEqual([]);
  });

  it("기준선 이후 새 스파이크가 생기면 보라색(market_surge) 입력을 하나 만든다", () => {
    const tracker = createGridFlashTracker();
    const base = ingestPowerGridFlash(tracker, powerPayload([market()]), NOW).tracker;
    const next = ingestPowerGridFlash(
      base,
      powerPayload([market({ alerts: ["spike"], price: 160.79 })]),
      NOW + 120_000,
    );
    expect(next.inputs).toHaveLength(1);
    const input = next.inputs[0]!;
    expect(input.kind).toBe("market_surge");
    expect(input.title).toContain("영국 전력 도매가");
    expect(input.title).toContain("£160.79/MWh");
    expect(input.title).toContain("£150 초과");
    expect(input.source).toBe("Elexon BMRS");
    // 도시 도심(런던 51.51, -0.13)이 아니라 실제 발전소 — 사이즈웰 B 원전
    expect(input.lat).toBe(POWER_FOCUS.uk.lat);
    expect(input.lng).toBe(POWER_FOCUS.uk.lng);
    expect(input.lat).toBe(52.2145);
    expect(input.lng).toBe(1.6189);
    expect(input.physicalAnomaly?.factKo).toContain("사이즈웰 B 원전");
    // marketSurge 페이로드는 붙이지 않는다 — 겹침 차트가 전력 심볼을 모른다
    expect(input.marketSurge).toBeUndefined();
  });

  it("마이너스 가격은 마이너스 문구로, 급변은 24시간 변동률로 제목을 만든다", () => {
    const tracker = createGridFlashTracker();
    const base = ingestPowerGridFlash(
      tracker,
      powerPayload([market(), market({ id: "de", nameKo: "독일", nameEn: "Germany", currency: "EUR", unit: "€/MWh", price: 183.32 })]),
      NOW,
    ).tracker;

    const negative = ingestPowerGridFlash(
      base,
      powerPayload([
        market({ alerts: ["negative"], price: -4.5, change24hPct: -103 }),
        market({
          id: "de",
          nameKo: "독일",
          nameEn: "Germany",
          currency: "EUR",
          unit: "€/MWh",
          price: 230,
          change24hPct: 26.4,
          alerts: ["jump"],
          sourceName: "SMARD",
        }),
      ]),
      NOW + 120_000,
    );
    expect(negative.inputs).toHaveLength(2);
    const uk = negative.inputs.find((i) => i.title.includes("영국"))!;
    const de = negative.inputs.find((i) => i.title.includes("독일"))!;
    expect(uk.title).toBe("영국 전력 도매가 마이너스 £-4.50/MWh");
    expect(de.title).toBe("독일 전력 도매가 24시간 +26.4% · €230.00/MWh");
    // 독일 중앙(51.16, 10.45)이 아니라 실제 발전소 — 노이라트 발전소
    expect(de.lat).toBe(POWER_FOCUS.de.lat);
    expect(de.lng).toBe(POWER_FOCUS.de.lng);
    expect(de.lat).toBe(51.0375);
    expect(de.physicalAnomaly?.factKo).toContain("노이라트 발전소");
    expect(de.source).toBe("SMARD");
  });

  it("여러 경보가 동시에 새로 생기면 하나만 고른다(마이너스 > 스파이크 > 급변)", () => {
    const tracker = createGridFlashTracker();
    const base = ingestPowerGridFlash(tracker, powerPayload([market()]), NOW).tracker;
    const next = ingestPowerGridFlash(
      base,
      powerPayload([market({ alerts: ["spike", "jump", "negative"], price: -4.5, change24hPct: 30 })]),
      NOW + 120_000,
    );
    expect(next.inputs).toHaveLength(1);
    expect(next.inputs[0]!.title).toContain("마이너스");
  });

  it("실패한 스냅샷은 기준선을 지우지 않는다", () => {
    const tracker = createGridFlashTracker();
    let state: GridFlashTracker = ingestPowerGridFlash(
      tracker,
      powerPayload([market({ alerts: ["spike"] })]),
      NOW,
    ).tracker;

    const failed: PowerGridPayload = {
      ok: false,
      fetchedAt: "2026-12-18T17:02:00.000Z",
      thresholds: DEFAULT_POWER_THRESHOLDS,
      markets: [],
      failures: [{ id: "uk", error: "upstream_http_500" }],
      error: "upstream_http_500",
    };
    const afterFailure = ingestPowerGridFlash(state, failed, NOW + 120_000);
    expect(afterFailure.inputs).toEqual([]);
    expect(afterFailure.tracker.powerSeen.uk).toEqual(["spike"]);
    state = afterFailure.tracker;

    // 같은 스파이크가 이어지면 다시 울리지 않는다
    const stillSpike = ingestPowerGridFlash(
      state,
      powerPayload([market({ alerts: ["spike"] })]),
      NOW + 240_000,
    );
    expect(stillSpike.inputs).toEqual([]);

    // 경보가 사라졌다가 다시 생기면 새 전환이다
    const calm = ingestPowerGridFlash(
      stillSpike.tracker,
      powerPayload([market({ alerts: [] })]),
      NOW + 360_000,
    );
    const again = ingestPowerGridFlash(
      calm.tracker,
      powerPayload([market({ alerts: ["spike"] })]),
      NOW + 480_000,
    );
    expect(again.inputs).toHaveLength(1);
  });

  it("처음 보는 시장은 그 자체가 기준선이다", () => {
    const tracker = createGridFlashTracker();
    const first = ingestPowerGridFlash(tracker, powerPayload([market({ id: "de", alerts: ["spike"] })]), NOW);
    expect(first.inputs).toEqual([]);
    // 나중에 영국이 처음 등장해도 이미 스파이크여도 기준선만 된다
    const second = ingestPowerGridFlash(
      first.tracker,
      powerPayload([market({ id: "de", alerts: ["spike"] }), market({ alerts: ["spike"] })]),
      NOW + 120_000,
    );
    expect(second.inputs).toEqual([]);
    expect(second.tracker.powerSeen.uk).toEqual(["spike"]);
  });
});

describe("BGP flash 전환 감지", () => {
  it("첫 스냅샷은 기준선으로만 기록한다", () => {
    const tracker = createGridFlashTracker();
    const first = ingestBgpFlash(tracker, bgpPayload([country({ alerts: ["prefix-drop"] })]), NOW);
    expect(first.inputs).toEqual([]);
    expect(first.tracker.bgpSeen.UA).toEqual(["prefix-drop"]);
  });

  it("기준선 이후 새 프리픽스 급락이 생기면 주황색(breaking) 입력을 만든다", () => {
    const tracker = createGridFlashTracker();
    const base = ingestBgpFlash(tracker, bgpPayload([country()]), NOW).tracker;
    const next = ingestBgpFlash(
      base,
      bgpPayload([
        country({
          alerts: ["prefix-drop"],
          v4Change24h: { delta: -500, pct: -4.17 },
          v4Step: { delta: -500, pct: -4.17 },
        }),
      ]),
      NOW + 300_000,
    );
    expect(next.inputs).toHaveLength(1);
    const input = next.inputs[0]!;
    expect(input.kind).toBe("breaking");
    expect(input.title).toBe("우크라이나 BGP 프리픽스 감소 · 24시간 IPv4 -4.2% (-500개)");
    expect(input.source).toBe("RIPEstat");
    expect(input.category).toBe("flash");
    expect(input.lat).toBe(BGP_FOCUS.UA.lat);
    expect(input.lng).toBe(BGP_FOCUS.UA.lng);
    expect(input.physicalAnomaly?.factKo).toContain("우크라텔레콤 데이터센터");
    expect(input.text).toContain("IPv4 11,500");
    expect(input.text).toContain("ASN 1,406");
  });

  it("직전 관측 급감은 '최근 N시간' 문구로 적는다", () => {
    const tracker = createGridFlashTracker();
    const base = ingestBgpFlash(tracker, bgpPayload([country()]), NOW).tracker;
    const next = ingestBgpFlash(
      base,
      bgpPayload([
        country({
          alerts: ["prefix-drop"],
          v4Change24h: { delta: 0, pct: 0 },
          v4Step: { delta: -150, pct: -1.3 },
          stepHours: 1,
        }),
      ]),
      NOW + 300_000,
    );
    expect(next.inputs[0]!.title).toBe("우크라이나 BGP 프리픽스 감소 · 최근 1시간 IPv4 -1.3% (-150개)");
  });

  it("급증과 ASN 변화도 제목을 따로 만든다", () => {
    const tracker = createGridFlashTracker();
    const base = ingestBgpFlash(
      tracker,
      bgpPayload([
        country(),
        country({ code: "TW", nameKo: "대만", nameEn: "Taiwan", lat: BGP_FOCUS.TW.lat, lng: BGP_FOCUS.TW.lng }),
      ]),
      NOW,
    ).tracker;
    const next = ingestBgpFlash(
      base,
      bgpPayload([
        country({ alerts: ["prefix-surge"], v4Change24h: { delta: 520, pct: 6.1 } }),
        country({
          code: "TW",
          nameKo: "대만",
          nameEn: "Taiwan",
          lat: BGP_FOCUS.TW.lat,
          lng: BGP_FOCUS.TW.lng,
          alerts: ["asn-change"],
          asnsChange24h: { delta: -14, pct: -3.2 },
          asnsStep: { delta: -14, pct: -3.2 },
        }),
      ]),
      NOW + 300_000,
    );
    expect(next.inputs.map((i) => i.title)).toEqual([
      "우크라이나 BGP 프리픽스 급증 · 24시간 IPv4 +6.1% (+520개)",
      "대만 BGP ASN 수 변화 · 24시간 ASN -3.2% (-14개)",
    ]);
    expect(next.inputs.every((i) => i.kind === "breaking")).toBe(true);
  });

  it("실패한 스냅샷은 기준선을 유지한다", () => {
    const tracker = createGridFlashTracker();
    const state = ingestBgpFlash(tracker, bgpPayload([country()]), NOW).tracker;
    const failed: BgpRoutingPayload = { ...bgpPayload([]), ok: false, error: "network down" };
    const afterFailure = ingestBgpFlash(state, failed, NOW + 300_000);
    expect(afterFailure.inputs).toEqual([]);
    expect(afterFailure.tracker.bgpSeen.UA).toEqual([]);

    const drop = ingestBgpFlash(
      afterFailure.tracker,
      bgpPayload([country({ alerts: ["prefix-drop"], v4Change24h: { delta: -500, pct: -4.17 } })]),
      NOW + 600_000,
    );
    expect(drop.inputs).toHaveLength(1);
  });
});

describe("시설 초점 좌표 — 도시 도심 대신 실제 인프라", () => {
  it("영국·독일 전력 도매가 초점은 도시 중심이 아니라 실제 발전소다", () => {
    expect(POWER_FOCUS.uk).toMatchObject({ lat: 52.2145, lng: 1.6189, nameKo: "사이즈웰 B 원전" });
    expect(POWER_FOCUS.de).toMatchObject({ lat: 51.0375, lng: 6.6161, nameKo: "노이라트 발전소" });
    // 예전 런던 도심·독일 중앙 좌표가 남아 있지 않다
    expect(POWER_FOCUS.uk).not.toMatchObject({ lat: 51.51, lng: -0.13 });
    expect(POWER_FOCUS.de).not.toMatchObject({ lat: 51.16, lng: 10.45 });
    for (const f of [POWER_FOCUS.uk, POWER_FOCUS.de]) {
      expect(f.nameKo.trim().length).toBeGreaterThan(0);
      expect(f.nameEn.trim().length).toBeGreaterThan(0);
      expect(f.source.trim().length).toBeGreaterThan(0);
    }
  });

  it("BGP 감시 국가 좌표는 각국의 핵심 통신 거점(BGP_FOCUS)과 같다", () => {
    expect(BGP_COUNTRIES).toHaveLength(6);
    for (const c of BGP_COUNTRIES) {
      expect({ lat: c.lat, lng: c.lng }).toEqual({ lat: BGP_FOCUS[c.code].lat, lng: BGP_FOCUS[c.code].lng });
      expect(BGP_FOCUS[c.code].nameKo.trim().length).toBeGreaterThan(0);
      expect(BGP_FOCUS[c.code].source.trim().length).toBeGreaterThan(0);
    }
    // 예전 수도 도심 좌표가 남아 있지 않다
    expect(BGP_FOCUS.UA).not.toMatchObject({ lat: 50.45, lng: 30.52 });
    expect(BGP_FOCUS.IR).not.toMatchObject({ lat: 35.69, lng: 51.39 });
    expect(BGP_FOCUS.TW).not.toMatchObject({ lat: 25.03, lng: 121.56 });
    expect(BGP_FOCUS.IL).not.toMatchObject({ lat: 31.77, lng: 35.21 });
    expect(BGP_FOCUS.RU).not.toMatchObject({ lat: 55.75, lng: 37.62 });
    expect(BGP_FOCUS.PS).not.toMatchObject({ lat: 31.95, lng: 35.23 });
  });
});
