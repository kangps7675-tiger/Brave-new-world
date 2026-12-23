import { beforeEach, describe, expect, it } from "vitest";
import { selectAssetFlashCandidate, buildAssetFlashInput } from "@/lib/assetFlashAlert";
import { pickBannerArrival, type ArrivalItem } from "@/lib/arrivalWatch";
import {
  ENERGY_FLASH_TRIGGER_LABEL,
  TIER1_ENERGY_CHOKE_FACILITIES,
  detectEnergyFlashTrigger,
  evaluateEnergyFlashGate,
  isEnergyFlashSignal,
  isTrustedEnergyFlashSource,
  matchTier1EnergyFacility,
  qualifyingEnergyEvidence,
  type EnergyFlashNewsItem,
  type EnergyFlashTrigger,
} from "@/lib/energyFlashGate";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import { getFlashAlertState, pushFlashAlert, resetFlashAlert } from "@/lib/flashAlert";
import { createGridFlashTracker, ingestPowerGridFlash } from "@/lib/gridBgpFlash";
import { buildMarketSurgeInput, selectMarketSurgeCandidate } from "@/lib/marketSurgeAlert";
import { getPhysicalFlashInbox, resetPhysicalFlashMemory } from "@/lib/physicalFlashMemory";
import { buildEnergyAnomalyFlashInputs } from "@/lib/physicalAnomalyFlash";
import { DEFAULT_POWER_THRESHOLDS, type PowerGridMarket, type PowerGridPayload } from "@/lib/powerGrid";
import type { StockTickerItem } from "@/lib/stockTickers";

const NOW = Date.parse("2026-12-21T01:00:00Z");

beforeEach(() => {
  resetFlashAlert();
  resetPhysicalFlashMemory();
});

function flashNews(title: string, extra: Record<string, unknown> = {}) {
  return {
    kind: "breaking" as const,
    title,
    source: "Reuters",
    url: "https://www.reuters.com/world/test",
    trustTier: 1,
    ...extra,
  };
}

function evidence(over: Partial<EnergyFlashNewsItem> = {}): EnergyFlashNewsItem {
  return {
    title: "Drone strike hits Saudi refinery, fire breaks out",
    source: "Reuters",
    url: "https://www.reuters.com/world/refinery-strike",
    at: NOW - 60_000,
    trustTier: 1,
    ...over,
  };
}

function powerMarket(over: Partial<PowerGridMarket> = {}): PowerGridMarket {
  return {
    id: "uk",
    nameKo: "영국",
    nameEn: "United Kingdom",
    currency: "GBP",
    price: 190,
    unit: "£/MWh",
    observedAt: "2026-12-21T00:30:00.000Z",
    periodLabel: "Settlement period 10",
    change24h: 40,
    change24hPct: 26.4,
    high24h: 195,
    low24h: 120,
    alerts: ["spike"],
    sourceName: "Elexon BMRS",
    sourceUrl: "https://bmrs.elexon.co.uk/",
    attribution: "Elexon",
    ...over,
  };
}

function powerPayload(markets: PowerGridMarket[]): PowerGridPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-21T00:30:00.000Z",
    thresholds: DEFAULT_POWER_THRESHOLDS,
    markets,
    failures: [],
  };
}

function facilityAnomaly(over: Partial<EnergyAnomaly> = {}): EnergyAnomaly {
  // 일반(비 Tier-1) 정유 시설 — 대만 마이랴오
  return {
    id: "thermal:mailiao:firms-1",
    kind: "thermal",
    facilityId: "mailiao",
    facilityName: "Mailiao refinery & port",
    facilityNameKo: "마이랴오 정유·항만",
    facilityType: "refinery",
    countryCode: "TW",
    severity: "critical",
    magnitudeOrFrp: 140,
    distanceKm: 6.2,
    lat: 23.79,
    lng: 120.19,
    eventLat: 23.8,
    eventLng: 120.2,
    occurredAt: "2026-12-21T00:40:00.000Z",
    sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/",
    ...over,
  };
}

function tier1Anomaly(over: Partial<EnergyAnomaly> = {}): EnergyAnomaly {
  // Tier-1 핵심 시설 — 사우디 아브카이크
  return facilityAnomaly({
    id: "thermal:abqaiq:firms-1",
    facilityId: "abqaiq",
    facilityName: "Abqaiq oil processing plant",
    facilityNameKo: "아브카이크 석유처리시설",
    facilityType: "refinery",
    countryCode: "SA",
    lat: 25.9355,
    lng: 49.6776,
    eventLat: 25.94,
    eventLng: 49.68,
    ...over,
  });
}

function ticker(symbol: string, changePercent: number | null, price: number | null = 100): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price,
    changePercent,
    changeBasis: "prev-day",
    asOf: null,
    sparkline: [95, 96, 97, 100],
  };
}

const ALL_TRIGGERS: readonly EnergyFlashTrigger[] = [
  "kinetic-damage",
  "opec-surprise",
  "facility-outage-emergency",
  "central-bank-emergency",
  "subsea-cable-cut",
  "blackout-grid-trip",
  "nuclear-safety-shutdown",
  "labor-blockade",
  "weather-disaster-shutdown",
  "pipeline-valve-leak",
  "tier1-operational",
];

describe("에너지 Flash 게이트 — 허용 트리거 11종", () => {
  it("모든 허용 트리거에 사람이 읽는 이름이 있다", () => {
    for (const trigger of ALL_TRIGGERS) {
      expect(ENERGY_FLASH_TRIGGER_LABEL[trigger]?.ko).toBeTruthy();
      expect(ENERGY_FLASH_TRIGGER_LABEL[trigger]?.en).toBeTruthy();
    }
  });

  it("① 공격·사보타주·폭격·드론/미사일 피격으로 인한 물리적 에너지 피해 → Flash 허용", () => {
    const cases = [
      "Drone strike hits Saudi oil refinery, fire breaks out",
      "Russian missile attack damages Ukraine power plant",
      "Drone struck oil depot in Bryansk",
      "Russian refinery ablaze after drone strike",
      "Sabotage damages power substation in Sweden",
      "드론이 러시아 정유소를 타격해 화재",
    ];
    for (const title of cases) {
      expect(detectEnergyFlashTrigger(title)).toBe("kinetic-damage");
      expect(pushFlashAlert(flashNews(title), NOW)).not.toBeNull();
      resetFlashAlert();
    }
  });

  it("② OPEC+ 깜짝 감산·증산 발표 → Flash 허용", () => {
    const cases = [
      "OPEC+ announces surprise oil output cut",
      "OPEC+ agrees emergency output hike in unscheduled meeting",
      "OPEC+ 전격 감산 발표",
    ];
    for (const title of cases) {
      expect(detectEnergyFlashTrigger(title)).toBe("opec-surprise");
      expect(pushFlashAlert(flashNews(title), NOW)).not.toBeNull();
      resetFlashAlert();
    }
  });

  it("③ 대형 LNG·원전·정유 시설 비계획 긴급 정지 · 국가 단위 에너지 비상·배급제 → Flash 허용", () => {
    expect(detectEnergyFlashTrigger("France LNG terminal reports unplanned outage, shipments halted")).toBe(
      "facility-outage-emergency",
    );
    expect(detectEnergyFlashTrigger("Japan declares national energy emergency, orders power rationing")).toBe(
      "facility-outage-emergency",
    );
    expect(detectEnergyFlashTrigger("Germany raises gas emergency alert level, rationing plan activated")).toBe(
      "facility-outage-emergency",
    );
    for (const title of [
      "France LNG terminal reports unplanned outage, shipments halted",
      "Japan declares national energy emergency, orders power rationing",
    ]) {
      expect(pushFlashAlert(flashNews(title), NOW)).not.toBeNull();
      resetFlashAlert();
    }
  });

  it("④ 중앙은행 긴급 환율 실개입 · 비정례 긴급 금리/유동성 회의 → Flash 허용", () => {
    const cases: Array<[string, EnergyFlashTrigger]> = [
      ["BOJ conducts emergency yen-buying intervention", "central-bank-emergency"],
      ["Japan intervenes in yen market to prop up currency", "central-bank-emergency"],
      ["Fed calls unscheduled emergency meeting after market turmoil", "central-bank-emergency"],
      ["ECB holds emergency rate meeting on liquidity squeeze", "central-bank-emergency"],
      ["일본은행 긴급 유동성 공급·환율 개입", "central-bank-emergency"],
    ];
    for (const [title, trigger] of cases) {
      expect(detectEnergyFlashTrigger(title)).toBe(trigger);
      expect(pushFlashAlert(flashNews(title), NOW)).not.toBeNull();
      resetFlashAlert();
    }
  });

  it("⑤ 해저 통신·전력 케이블 절단(발트해·홍해 등 사보타주 의심 포함) → Flash 허용", () => {
    const cases = [
      "Baltic Sea subsea power cable cut, sabotage suspected",
      "Red Sea undersea telecom cable severed, internet disrupted",
      "Baltic Sea power cable damaged by anchor",
    ];
    for (const title of cases) {
      expect(detectEnergyFlashTrigger(title)).toBe("subsea-cable-cut");
      expect(pushFlashAlert(flashNews(title), NOW)).not.toBeNull();
      resetFlashAlert();
    }
  });

  it("⑥ 대형 정전(블랙아웃) · 송전망 연쇄 트립(권역·국가 단위) → Flash 허용", () => {
    const cases = [
      "Nationwide blackout as power grid collapses in Argentina",
      "Cascading grid failure triggers rolling blackouts across region",
      "송전망 연쇄 트립으로 광역 정전",
    ];
    for (const title of cases) {
      expect(detectEnergyFlashTrigger(title)).toBe("blackout-grid-trip");
      expect(pushFlashAlert(flashNews(title), NOW)).not.toBeNull();
      resetFlashAlert();
    }
  });

  it("⑦ 원전 안전 결함 · 규제기관 강제 정지 명령 → Flash 허용", () => {
    const cases = [
      "Regulator orders forced shutdown of nuclear plant after cooling fault",
      "Crack found at nuclear reactor, unit scrammed",
      "원전 냉각 계통 이상으로 규제기관 호기 정지 명령",
    ];
    for (const title of cases) {
      expect(detectEnergyFlashTrigger(title)).toBe("nuclear-safety-shutdown");
      expect(pushFlashAlert(flashNews(title), NOW)).not.toBeNull();
      resetFlashAlert();
    }
  });

  it("⑧ 정유·LNG·플랫폼 노조 파업·터미널 봉쇄(실제 선적·생산 중단) → Flash 허용", () => {
    const cases = [
      "French refinery workers strike halts production",
      "Union blockade shuts Rotterdam LNG terminal, loadings halted",
      "Norway offshore platforms workers strike cuts output",
    ];
    for (const title of cases) {
      expect(detectEnergyFlashTrigger(title)).toBe("labor-blockade");
      expect(pushFlashAlert(flashNews(title), NOW)).not.toBeNull();
      resetFlashAlert();
    }
  });

  it("⑨ 기상 재난에 의한 강제 셧다운 → Flash 허용", () => {
    const cases = [
      "Hurricane forces evacuation of Gulf oil platforms",
      "Drought curtails hydropower output in Brazil",
      "Typhoon shuts LNG terminal, cargoes suspended",
    ];
    for (const title of cases) {
      expect(detectEnergyFlashTrigger(title)).toBe("weather-disaster-shutdown");
      expect(pushFlashAlert(flashNews(title), NOW)).not.toBeNull();
      resetFlashAlert();
    }
  });

  it("⑩ 국경 송유관·가스관 밸브 잠금 · 대형 누출 사고 → Flash 허용", () => {
    const cases = [
      "Russia closes gas pipeline valve to Europe, flows halt",
      "Druzhba pipeline leak halts crude flows",
      "TurkStream pipeline pressure drop cuts gas supply",
    ];
    for (const title of cases) {
      expect(detectEnergyFlashTrigger(title)).toBe("pipeline-valve-leak");
      expect(pushFlashAlert(flashNews(title), NOW)).not.toBeNull();
      resetFlashAlert();
    }
  });
});

describe("에너지 Flash 게이트 — 단순 가격·재고·정기 점검·일상 기상·수급 이상은 절대 차단", () => {
  it("전력 도매가 급등(단순 가격) → Flash 미발생", () => {
    const [input] = ingestPowerGridFlash(createGridFlashTracker(), powerPayload([powerMarket({ alerts: ["spike"] })]), NOW).inputs;
    // 첫 스냅샷은 기준선이라 입력이 없다 — 기준선을 세운 뒤 새 경보로 만든다
    const base = ingestPowerGridFlash(createGridFlashTracker(), powerPayload([powerMarket({ alerts: [] })]), NOW).tracker;
    const result = ingestPowerGridFlash(base, powerPayload([powerMarket({ alerts: ["spike"] })]), NOW + 120_000);
    expect(input).toBeUndefined();
    expect(result.inputs).toHaveLength(1);
    const powerInput = result.inputs[0]!;
    expect(isEnergyFlashSignal(powerInput)).toBe(true);
    expect(pushFlashAlert(powerInput, NOW + 120_000)).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();
    expect(getFlashAlertState().edge).toBeNull();
    // 수신함(물리 신호 기록)에는 남는다
    expect(getPhysicalFlashInbox().some((item) => item.kind === "power-grid")).toBe(true);
  });

  it("에너지 자산 시세 급등락(CL=F·NG=F) → Flash 미발생, 다른 자산은 그대로", () => {
    const candidate = selectAssetFlashCandidate([ticker("CL=F", 4.2, 83.4)], [], NOW)!;
    const input = buildAssetFlashInput(candidate);
    expect(isEnergyFlashSignal(input)).toBe(true);
    expect(pushFlashAlert(input, NOW)).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();

    const ng = buildAssetFlashInput(selectAssetFlashCandidate([ticker("NG=F", 5.1, 3.4)], [], NOW)!);
    expect(pushFlashAlert(ng, NOW)).toBeNull();

    // 금·반도체 등 비에너지 자산은 게이트 대상이 아니다
    const tsm = buildAssetFlashInput(selectAssetFlashCandidate([ticker("TSM", -4.4, 180)], [], NOW)!);
    expect(isEnergyFlashSignal(tsm)).toBe(false);
    expect(pushFlashAlert(tsm, NOW)).not.toBeNull();
  });

  it("WTI·브렌트 실물시장 급변(단순 가격) → Flash 미발생", () => {
    const candidate = selectMarketSurgeCandidate(
      [ticker("CL=F", -3.8, 80.13), ticker("BZ=F", -5.35, 78.1)],
      new Set(),
      NOW,
    )!;
    const input = buildMarketSurgeInput(candidate, null);
    expect(isEnergyFlashSignal(input)).toBe(true);
    expect(pushFlashAlert(input, NOW)).toBeNull();

    // 금은 에너지가 아니므로 그대로 통과
    const gold = selectMarketSurgeCandidate([ticker("GC=F", 3.1, 3700)], new Set(), NOW)!;
    expect(pushFlashAlert(buildMarketSurgeInput(gold, null), NOW)).not.toBeNull();
  });

  it("가스 저장고 저충전·전력 도매가 조건 규칙(에너지 전용) → Flash 미발생", () => {
    const ruleInput = {
      kind: "breaking" as const,
      category: "rule" as const,
      title: "조건 발동 · EU 가스 바닥 · 영국 전력 급등 — 48.0% / £160",
      text: "EU 가스 충전율 → 48.0% 그리고 영국 전력 도매가 → £160",
      source: "CrossCheckGlobe · 조건 경보",
      ruleKinds: ["gas", "power"],
    };
    expect(isEnergyFlashSignal(ruleInput)).toBe(true);
    expect(pushFlashAlert(ruleInput, NOW)).toBeNull();

    // 에너지가 아닌 다리(시장·해협 등)가 섞인 교차 조건은 막지 않는다
    const mixed = {
      ...ruleInput,
      title: "조건 발동 · 호르무즈 봉쇄 신호 — −41.2% / 58.0%",
      text: "호르무즈 통항 → −41.2% 그리고 이란·호르무즈 마켓 → 58.0%",
      ruleKinds: ["strait", "market"],
    };
    expect(pushFlashAlert(mixed, NOW)).not.toBeNull();
  });

  it("배너 후보에서도 에너지 가격·재고·정상 공급 기사는 빠진다", () => {
    const arrivals: ArrivalItem[] = [
      {
        id: "oil-price",
        title: "Oil jumps 6% as OPEC+ output cuts tighten supply",
        lat: null, lng: null, source: "Reuters",
        trustTier: 1,
      },
      {
        id: "gas-storage",
        title: "EU gas storage falls below 50% as winter demand rises",
        lat: null, lng: null, source: "Reuters",
        trustTier: 1,
      },
      {
        id: "power-demand",
        title: "Heatwave drives UK power demand to record high",
        lat: null, lng: null, source: "Reuters",
        trustTier: 1,
      },
      {
        id: "oil-maintenance",
        title: "Saudi refinery shutdown for planned maintenance, no supply impact",
        lat: null, lng: null, source: "Reuters",
        trustTier: 1,
      },
    ];
    expect(pickBannerArrival(arrivals)).toBeNull();
  });

  it("단순 가격·재고·정기 점검·일상 기상·공급/수요 이상 문구는 트리거가 없다", () => {
    const blocked = [
      "Oil prices rise 3% on stronger demand",
      "UK wholesale power prices jump on cold weather",
      "EU gas storage falls to 48%",
      "Saudi refinery shuts down for planned maintenance",
      "Power grid operator schedules maintenance at substation",
      "Cold snap lifts European gas demand",
      "Heatwave drives power demand to record high",
      "OPEC+ expected to cut output next month",
      "OPEC+ keeps output unchanged at monthly meeting",
      "BOJ warns of yen intervention",
      "Japan threatens yen intervention",
      "Baltic Sea cable maintenance scheduled for next week",
      "Nuclear plant offline for planned refueling",
      "Gas pipeline shutdown for scheduled maintenance",
      "Power outage hits 200 homes in local neighborhood",
      "Refinery workers strike enters second week without output impact",
      "Drone strike drills at refinery",
      "Oil depot strike threat sparks price rally",
      "Hurricane warning issued for Gulf coast",
    ];
    for (const title of blocked) {
      expect(detectEnergyFlashTrigger(title), title).toBeNull();
      const input = flashNews(title);
      // 에너지 신호면 Flash 게이트가 막고, 비에너지(중앙은행 구두 개입 등)면 도착 감시가 배너 후보로 올리지 않는다
      if (isEnergyFlashSignal(input)) {
        expect(pushFlashAlert(input, NOW), title).toBeNull();
        resetFlashAlert();
      } else {
        expect(
          pickBannerArrival([{ id: "x", title, lat: null, lng: null, source: "Reuters", trustTier: 1 }]),
          title,
        ).toBeNull();
      }
    }
  });
});

describe("에너지 Flash 게이트 — 신뢰 출처·키워드 엄격성", () => {
  it("출처를 모르는 글(블로그·소셜)은 키워드가 맞아도 거른다", () => {
    const untrusted = {
      kind: "breaking" as const,
      title: "Drone strike hits oil refinery, fire breaks out",
      source: "Random Blog",
      url: "https://random-blog.example/post",
    };
    const gate = evaluateEnergyFlashGate(untrusted, NOW);
    expect(gate.isEnergySignal).toBe(true);
    expect(gate.allowed).toBe(false);
    expect(gate.reason).toBe("blocked-untrusted-source");
    expect(pushFlashAlert(untrusted, NOW)).toBeNull();

    // 소셜 주소는 등급을 줘도 막는다
    expect(
      isTrustedEnergyFlashSource({ source: "x", url: "https://x.com/random/status/1", trustTier: 1 }),
    ).toBe(false);
  });

  it("1차 기관·주요 와이어·데스크 확인 매체는 신뢰 출처로 인정한다", () => {
    expect(isTrustedEnergyFlashSource({ source: "Reuters", url: "https://www.reuters.com/x" })).toBe(true);
    expect(isTrustedEnergyFlashSource({ source: "OPEC", url: "https://www.opec.org/x" })).toBe(true);
    expect(isTrustedEnergyFlashSource({ source: "EIA", url: "https://www.eia.gov/x" })).toBe(true);
    expect(isTrustedEnergyFlashSource({ source: "Bank of Japan", url: "https://www.boj.or.jp/x" })).toBe(true);
    expect(isTrustedEnergyFlashSource({ source: "연합뉴스", url: "" })).toBe(true);
    expect(isTrustedEnergyFlashSource({ source: "Unknown outlet", url: "", trustTier: 1 })).toBe(true);
    expect(isTrustedEnergyFlashSource({ source: "Unknown outlet", url: "", trustTier: 3 })).toBe(false);
    expect(isTrustedEnergyFlashSource({ source: "", url: "" })).toBe(false);
  });
});

describe("에너지 Flash 게이트 — Tier-1 핵심 에너지 시설 2단 구조", () => {
  it("Tier-1 목록에 요구된 핵심 시설이 모두 있다", () => {
    const ids = new Set(TIER1_ENERGY_CHOKE_FACILITIES.map((f) => f.id));
    for (const id of [
      "abqaiq",
      "ras-tanura",
      "novorossiysk",
      "ust-luga",
      "basra",
      "ras-laffan",
      "freeport-lng",
      "sabine-pass",
      "gorgon",
      "rotterdam",
      "zeebrugge",
      "petroline",
      "adcop",
      "cpc",
      "turkstream",
      "druzhba",
      "kirkuk-ceyhan",
      "zaporizhzhia-npp",
      "sizewell-b",
      "north-sea-interconnector",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
    expect(matchTier1EnergyFacility("Fire at Saudi Abqaiq oil processing plant")?.id).toBe("abqaiq");
    expect(matchTier1EnergyFacility("부산 정유공장 화재")).toBeNull();
    expect(matchTier1EnergyFacility("우스트루가 석유터미널 화재")?.id).toBe("ust-luga");
    expect(matchTier1EnergyFacility("지브뤼헤 LNG 터미널 가동 중단")?.id).toBe("zeebrugge");
  });

  it("Tier-1 핵심 시설은 주요 운영 이상(화재·정전·강제 정지·선적 중단)만으로 Flash 허용", () => {
    const cases = [
      "Fire breaks out at Saudi Abqaiq oil processing plant",
      "Loading halted at Ras Laffan LNG terminal after power outage",
      "제이한 키르쿠크-제이한 송유관 선적 중단",
      "Rotterdam LNG terminal shipments suspended",
    ];
    for (const title of cases) {
      const trigger = detectEnergyFlashTrigger(title);
      expect(["tier1-operational", "facility-outage-emergency", "pipeline-valve-leak"], title).toContain(trigger);
      expect(pushFlashAlert(flashNews(title), NOW), title).not.toBeNull();
      resetFlashAlert();
    }
  });

  it("일반 에너지 시설은 «주요 운영 이상만»으로는 Flash하지 않는다 — 공격·공급 컷 시나리오는 허용", () => {
    const generalFire = "Fire breaks out at regional refinery in Taiwan";
    expect(matchTier1EnergyFacility(generalFire)).toBeNull();
    expect(detectEnergyFlashTrigger(generalFire)).toBeNull();
    expect(pushFlashAlert(flashNews(generalFire), NOW)).toBeNull();

    const generalStrike = "Drone strike hits regional refinery in Taiwan, fire breaks out";
    expect(detectEnergyFlashTrigger(generalStrike)).toBe("kinetic-damage");
    expect(pushFlashAlert(flashNews(generalStrike), NOW)).not.toBeNull();
  });

  it("Tier-1 시설이라도 정기 점검·계획 정지는 Flash하지 않는다", () => {
    const maintenance = "Abqaiq oil processing plant shutdown for planned maintenance";
    expect(detectEnergyFlashTrigger(maintenance)).toBeNull();
    expect(pushFlashAlert(flashNews(maintenance), NOW)).toBeNull();
  });

  it("센서 입력: Tier-1 시설의 위성 열점은 동반 속보 없이도 Flash, 일반 시설은 동반 속보가 있어야 Flash", () => {
    // Tier-1 — 아브카이크 위성 열점 140MW
    const [tier1] = buildEnergyAnomalyFlashInputs({ ok: true, anomalies: [tier1Anomaly()] }, NOW);
    expect(tier1?.physicalAnomaly?.kind).toBe("firms-thermal");
    expect(matchTier1EnergyFacility(`${tier1!.title} ${tier1!.text ?? ""}`)?.id).toBe("abqaiq");
    expect(pushFlashAlert(tier1!, NOW)).not.toBeNull();

    // 일반 시설 — 마이랴오 위성 열점은 동반 속보가 없으면 막힌다(수신함에는 남는다)
    resetFlashAlert();
    const [general] = buildEnergyAnomalyFlashInputs({ ok: true, anomalies: [facilityAnomaly()] }, NOW);
    expect(pushFlashAlert(general!, NOW + 5_000)).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();
    expect(getPhysicalFlashInbox().some((item) => item.kind === "firms-thermal")).toBe(true);

    // 같은 일반 시설 이상이라도 확인된 공격 속보가 동반되면 Flash로 선다
    resetFlashAlert();
    const [withEvidence] = buildEnergyAnomalyFlashInputs(
      { ok: true, anomalies: [facilityAnomaly()] },
      NOW + 10_000,
      { evidenceNews: [evidence({ at: NOW + 5_000 })] },
    );
    const pushed = pushFlashAlert(withEvidence!, NOW + 10_000);
    expect(pushed).not.toBeNull();
    expect(pushed?.physicalAnomaly?.factKo).toContain("마이랴오");
  });
});

describe("에너지 Flash 게이트 — 센서·시세의 «동반 트리거 속보» 연결", () => {
  it("전력 도매가 급등은 동반 속보(공격·Tier-1 운영 이상)가 있을 때만 통과한다", () => {
    const base = ingestPowerGridFlash(createGridFlashTracker(), powerPayload([powerMarket({ alerts: [] })]), NOW).tracker;
    const withoutEvidence = ingestPowerGridFlash(
      base,
      powerPayload([powerMarket({ alerts: ["spike"] })]),
      NOW + 120_000,
    );
    expect(pushFlashAlert(withoutEvidence.inputs[0]!, NOW + 120_000)).toBeNull();

    const [powerInput] = ingestPowerGridFlash(
      base,
      powerPayload([powerMarket({ alerts: ["spike"] })]),
      NOW + 120_000,
      { evidenceNews: [evidence({ at: NOW + 100_000 })] },
    ).inputs;
    expect(pushFlashAlert(powerInput!, NOW + 120_000)).not.toBeNull();
  });

  it("에너지 자산 시세 급등도 동반 속보가 있으면 Flash, 단순 가격은 막는다", () => {
    const candidate = selectAssetFlashCandidate([ticker("BZ=F", 4.0, 84.2)], [], NOW)!;
    const plain = buildAssetFlashInput(candidate);
    expect(pushFlashAlert(plain, NOW)).toBeNull();

    const withEvidence = buildAssetFlashInput(candidate, null, { evidence: [evidence()] });
    expect(pushFlashAlert(withEvidence, NOW)).not.toBeNull();
  });

  it("동반 속보가 출처 불명이거나 오래됐으면 동반으로 치지 않는다", () => {
    const old = evidence({ at: NOW - 24 * 3_600_000 });
    const untrusted = evidence({ source: "Random Blog", url: "https://random-blog.example/x", trustTier: null });

    const [generalOld] = buildEnergyAnomalyFlashInputs(
      { ok: true, anomalies: [facilityAnomaly()] },
      NOW,
      { evidenceNews: [old] },
    );
    expect(pushFlashAlert(generalOld!, NOW)).toBeNull();

    resetFlashAlert();
    const [generalUntrusted] = buildEnergyAnomalyFlashInputs(
      { ok: true, anomalies: [facilityAnomaly()] },
      NOW,
      { evidenceNews: [untrusted] },
    );
    expect(pushFlashAlert(generalUntrusted!, NOW)).toBeNull();

    expect(qualifyingEnergyEvidence([old, untrusted], NOW)).toEqual([]);
    expect(qualifyingEnergyEvidence([evidence()], NOW)).toHaveLength(1);
  });

  it("동반 속보가 비에너지 일반 속보여도 트리거만 맞으면 인정된다 (중앙은행 긴급 개입 등)", () => {
    const [input] = buildEnergyAnomalyFlashInputs(
      { ok: true, anomalies: [facilityAnomaly()] },
      NOW,
      {
        evidenceNews: [
          evidence({
            title: "Fed calls emergency rate meeting after market turmoil",
            source: "Reuters",
            url: "https://www.reuters.com/markets/fed-emergency",
            at: NOW - 30_000,
          }),
        ],
      },
    );
    expect(pushFlashAlert(input!, NOW)).not.toBeNull();
  });

  it("allowEnergy:false 면 에너지 자산 후보를 건너뛰고 다른 자산을 고른다", () => {
    // TSM은 핵심 기업 주식이라 일간 |1d| ≥ 4.0%일 때만 후보(equityMoveFilter)
    const asset = selectAssetFlashCandidate(
      [ticker("CL=F", 9.0, 90), ticker("TSM", -4.3, 180)],
      [],
      NOW,
      {},
      { allowEnergy: false },
    );
    expect(asset?.symbol).toBe("TSM");

    const surge = selectMarketSurgeCandidate(
      [ticker("CL=F", 6.0, 90), ticker("GC=F", 2.6, 3700)],
      new Set(),
      NOW,
      { allowEnergy: false },
    );
    expect(surge?.symbol).toBe("GC=F");
  });
});

describe("에너지 Flash 게이트 — 배너 후보(도착 감시) 연결", () => {
  it("확인된 에너지 트리거 속보는 심각도를 올려 배너 후보가 된다", () => {
    const opec = pickBannerArrival([
      {
        id: "opec-surprise",
        title: "OPEC+ announces surprise oil output cut",
        lat: null, lng: null, source: "Reuters",
        trustTier: 1,
        text: "OPEC+ announces surprise oil output cut",
      },
    ]);
    expect(opec?.item.id).toBe("opec-surprise");

    const cbank = pickBannerArrival([
      {
        id: "boj-intervention",
        title: "BOJ conducts emergency yen-buying intervention",
        lat: null, lng: null, source: "Reuters",
        trustTier: 1,
      },
    ]);
    expect(cbank?.item.id).toBe("boj-intervention");

    const strike = pickBannerArrival([
      {
        id: "refinery-strike",
        title: "Drone strike hits Saudi oil refinery, fire breaks out",
        lat: null, lng: null, source: "Reuters",
        trustTier: 1,
      },
    ]);
    expect(strike?.item.id).toBe("refinery-strike");
  });

  it("비에너지 일반 지정학 속보는 기존대로 배너 후보가 된다", () => {
    const hit = pickBannerArrival([
      { id: "kyiv", title: "Russian missile strike hits Kyiv apartment block", lat: null, lng: null, source: "Reuters", trustTier: 1 },
    ]);
    expect(hit?.item.id).toBe("kyiv");
  });
});
