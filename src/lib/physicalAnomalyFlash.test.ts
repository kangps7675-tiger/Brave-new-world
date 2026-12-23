import { beforeEach, describe, expect, it } from "vitest";
import { assetsLinkedToSubjects } from "@/lib/assetSignalLink";
import {
  FLASH_EDGE_SOFT,
  FLASH_EDGE_STRONG,
  flashTone,
  getFlashAlertState,
  pushFlashAlert,
  resetFlashAlert,
} from "@/lib/flashAlert";
import {
  PHYSICAL_ASSET_CAVEAT,
  PHYSICAL_SIGNAL_CAVEAT,
  buildAdsbEmergencyFlashInputs,
  buildBgpPhysicalInfo,
  buildEnergyAnomalyFlashInputs,
  buildGpsJamFlashInputs,
  buildPowerPhysicalInfo,
  isShallowQuakeFlashCandidate,
  passesThermalGuard,
  subjectsForPoint,
} from "@/lib/physicalAnomalyFlash";
import {
  PHYSICAL_KIND_COOLDOWN_MS,
  getPhysicalFlashInbox,
  resetPhysicalFlashMemory,
} from "@/lib/physicalFlashMemory";
import type { EnergyAnomaly, UsgsQuake } from "@/lib/energyAnomaly";
import { DEFAULT_POWER_THRESHOLDS, type PowerGridMarket } from "@/lib/powerGrid";
import type { BgpCountrySnapshot } from "@/lib/bgpRouting";

const NOW = Date.parse("2026-12-20T01:00:00Z");

beforeEach(() => {
  resetFlashAlert();
  resetPhysicalFlashMemory();
});

function zone(over: Record<string, unknown> = {}) {
  return {
    id: "zone-hormuz",
    hex: "85283473fffffff",
    name: "이란",
    nameEn: "Iran",
    lat: 26.6,
    lng: 56.3,
    deltaPp: 32,
    ratio: 0.41,
    baselineRatio: 0.09,
    total: 18,
    bad: 9,
    cells: 3,
    ...over,
  };
}

function facilityAnomaly(over: Partial<EnergyAnomaly> = {}): EnergyAnomaly {
  return {
    id: "thermal:abqaiq:firms-1",
    kind: "thermal",
    facilityId: "abqaiq",
    facilityName: "Abqaiq oil processing plant",
    facilityNameKo: "아브카이크 석유처리시설",
    facilityType: "refinery",
    countryCode: "SA",
    severity: "critical",
    magnitudeOrFrp: 140,
    distanceKm: 6.2,
    lat: 25.9355,
    lng: 49.6776,
    eventLat: 25.94,
    eventLng: 49.68,
    occurredAt: "2026-12-20T00:40:00.000Z",
    sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/",
    ...over,
  };
}

function quake(over: Partial<UsgsQuake> = {}): UsgsQuake {
  return {
    id: "us6000abcd",
    mag: 4.6,
    place: "12 km E of Hualien, Taiwan",
    timeMs: NOW - 20 * 60_000,
    lat: 23.98,
    lng: 121.72,
    depthKm: 4.2,
    url: "https://earthquake.usgs.gov/earthquakes/eventpage/us6000abcd",
    type: "earthquake",
    tsunami: false,
    ...over,
  };
}

describe("물리 신호 — GPS 재밍 급증", () => {
  it("급증 권역을 연한 주황 물리 신호로 만들고, 구조적으로 닿는 자산만 붙인다", () => {
    const inputs = buildGpsJamFlashInputs({ surgeZones: [zone()] }, NOW);
    expect(inputs).toHaveLength(1);
    const input = inputs[0]!;
    expect(input.kind).toBe("breaking");
    expect(input.title).toContain("원인 미확인 · 물리 신호 급증");
    expect(input.title).toContain("GPS 재밍 급증");
    expect(input.physicalAnomaly?.kind).toBe("gps-jam");
    expect(input.physicalAnomaly?.dedupKey).toBe("gpsjam:85283473fffffff");
    expect(input.physicalAnomaly?.factKo).toContain("미확인");
    // 호르무즈·이란 → 원유·가스(+ assetSignalLink 표에서 이란에 직접 닿는 방산·셰켈)
    // «어디에나 걸리는» 와일드카드(frontlineSubjects ["*"]: 금·VIX)는 붙지 않는다
    expect(input.physicalAnomaly?.relatedAssets).toEqual(expect.arrayContaining(["CL=F", "NG=F"]));
    expect(input.physicalAnomaly?.relatedAssets).not.toContain("GC=F");
    expect(input.physicalAnomaly?.relatedAssets).not.toContain("^VIX");
  });

  it("표본이 적거나 상승폭이 문턱 아래면 오탐으로 거른다", () => {
    expect(buildGpsJamFlashInputs({ surgeZones: [zone({ total: 3 })] }, NOW)).toEqual([]);
    expect(buildGpsJamFlashInputs({ surgeZones: [zone({ deltaPp: 12 })] }, NOW)).toEqual([]);
    expect(buildGpsJamFlashInputs({ surgeZones: [] }, NOW)).toEqual([]);
    expect(buildGpsJamFlashInputs(null, NOW)).toEqual([]);
  });

  it("대만해협 권역이면 TSMC·반도체가 참고 자산으로 붙는다", () => {
    const subjects = subjectsForPoint(24.5, 119.5, null);
    const symbols = assetsLinkedToSubjects(subjects, { max: 4 }).map((l) => l.symbol);
    expect(symbols).toContain("TSM");
  });

  it("한반도 권역이면 방산·코스피·원/달러가 참고 자산으로 붙는다", () => {
    const subjects = subjectsForPoint(37.5, 127.0, null);
    const symbols = assetsLinkedToSubjects(subjects, { max: 4 }).map((l) => l.symbol);
    expect(symbols).toEqual(expect.arrayContaining(["KRW=X"]));
    expect(symbols.some((s) => ["012450.KS", "047810.KS", "ITA", "LMT", "RTX", "NOC", "GD"].includes(s))).toBe(true);
  });
});

describe("물리 신호 — 위성 열점(FIRMS)·에너지 시설", () => {
  it("FRP 100MW 이상 열점만 올린다 — 평시 플레어·산업 열원은 거른다", () => {
    expect(passesThermalGuard(facilityAnomaly({ magnitudeOrFrp: 30 }))).toBe(false);
    expect(passesThermalGuard(facilityAnomaly({ magnitudeOrFrp: 100 }))).toBe(true);
    expect(passesThermalGuard(facilityAnomaly({ facilityType: "subsea-cable", magnitudeOrFrp: 500 }))).toBe(false);

    const low = buildEnergyAnomalyFlashInputs({ ok: true, anomalies: [facilityAnomaly({ magnitudeOrFrp: 40 })] }, NOW);
    expect(low).toEqual([]);
  });

  it("정유 시설 열점이면 원유 자산만, LNG면 가스 자산만 붙인다", () => {
    const [oil] = buildEnergyAnomalyFlashInputs({ ok: true, anomalies: [facilityAnomaly()] }, NOW);
    expect(oil?.physicalAnomaly?.kind).toBe("firms-thermal");
    expect(oil?.physicalAnomaly?.relatedAssets).toContain("CL=F");
    expect(oil?.physicalAnomaly?.relatedAssets).not.toContain("NG=F");

    const [gas] = buildEnergyAnomalyFlashInputs(
      {
        ok: true,
        anomalies: [
          facilityAnomaly({
            id: "thermal:ras-laffan:firms-2",
            facilityId: "ras-laffan",
            facilityName: "Ras Laffan LNG",
            facilityNameKo: "라스 라판 LNG",
            facilityType: "lng-terminal",
            countryCode: "QA",
          }),
        ],
      },
      NOW,
    );
    expect(gas?.physicalAnomaly?.relatedAssets).toContain("NG=F");
    expect(gas?.physicalAnomaly?.relatedAssets).not.toContain("CL=F");
  });

  it("원전·해저케이블은 직접 닿는 거래 자산이 없어 자산을 붙이지 않는다", () => {
    const [nuclear] = buildEnergyAnomalyFlashInputs(
      {
        ok: true,
        anomalies: [
          facilityAnomaly({
            id: "thermal:zaporizhzhia-npp:firms-3",
            facilityId: "zaporizhzhia-npp",
            facilityName: "Zaporizhzhia NPP",
            facilityNameKo: "자포리자 원전",
            facilityType: "nuclear",
            countryCode: "UA",
          }),
        ],
      },
      NOW,
    );
    expect(nuclear?.physicalAnomaly?.relatedAssets).toEqual([]);
  });

  it("응답이 실패면 아무것도 만들지 않는다", () => {
    expect(buildEnergyAnomalyFlashInputs({ ok: false, anomalies: [facilityAnomaly()] }, NOW)).toEqual([]);
  });

  it("열점 문구에 실제 관측 시각(occurredAt)을 적는다", () => {
    const [oil] = buildEnergyAnomalyFlashInputs({ ok: true, anomalies: [facilityAnomaly()] }, NOW);
    expect(oil?.physicalAnomaly?.factKo).toContain("2026-12-20 00:40 UTC");
    expect(oil?.physicalAnomaly?.factEn).toContain("observed 2026-12-20 00:40 UTC");
  });

  it("24시간 넘게 묵은 FIRMS 화소는 「방금 발생한 속보」로 울리지 않는다", () => {
    const old = facilityAnomaly({ occurredAt: "2026-12-18T17:53:00.000Z" });
    expect(buildEnergyAnomalyFlashInputs({ ok: true, anomalies: [old] }, NOW)).toEqual([]);
    // 시각을 읽을 수 없는 화소도 울리지 않는다
    expect(
      buildEnergyAnomalyFlashInputs({ ok: true, anomalies: [facilityAnomaly({ occurredAt: "bad" })] }, NOW),
    ).toEqual([]);
    // 24시간 안이면 울린다
    expect(
      buildEnergyAnomalyFlashInputs(
        { ok: true, anomalies: [facilityAnomaly({ occurredAt: "2026-12-19T07:00:00.000Z" })] },
        NOW,
      ),
    ).toHaveLength(1);
  });
});

describe("물리 신호 — 0~5km 천층 지진(USGS)", () => {
  it("깊이 0~5km·규모 4.0 이상 지진만 후보", () => {
    expect(isShallowQuakeFlashCandidate(quake())).toBe(true);
    expect(isShallowQuakeFlashCandidate(quake({ depthKm: 10 }))).toBe(false);
    expect(isShallowQuakeFlashCandidate(quake({ mag: 3.5 }))).toBe(false);
    expect(isShallowQuakeFlashCandidate(quake({ type: "quarry blast" }))).toBe(false);
    expect(isShallowQuakeFlashCandidate(quake({ depthKm: null }))).toBe(false);
  });

  it("천층 지진 Flash를 만들고 대만 권역이면 반도체 자산이 참고로 붙는다", () => {
    const inputs = buildEnergyAnomalyFlashInputs({ ok: true, shallowQuakes: [quake()] }, NOW);
    expect(inputs).toHaveLength(1);
    const input = inputs[0]!;
    expect(input.physicalAnomaly?.kind).toBe("shallow-quake");
    expect(input.physicalAnomaly?.dedupKey).toBe("usgs-quake:us6000abcd");
    expect(input.physicalAnomaly?.factKo).toContain("천층 지진");
    expect(input.physicalAnomaly?.factKo).toContain("미확인");
    expect(input.physicalAnomaly?.relatedAssets).toContain("TSM");
  });

  it("핵실험장 인근 깊이 0~2km·규모 4.0+ 지진은 「지진파 포착 · 핵실험 여부 공식 확인 대기」 신호로 올린다", () => {
    const inputs = buildEnergyAnomalyFlashInputs(
      {
        ok: true,
        shallowQuakes: [
          quake({ id: "us-punggye", lat: 41.295, lng: 129.09, depthKm: 1.2, mag: 4.6, place: "Punggye-ri, North Korea" }),
        ],
      },
      NOW,
    );
    expect(inputs).toHaveLength(1);
    const input = inputs[0]!;
    expect(input.physicalAnomaly?.kind).toBe("nuclear-site-seismic");
    expect(input.physicalAnomaly?.dedupKey).toBe("usgs-nuclear-site:punggye-ri:us-punggye");
    expect(input.title).toContain("지진파 포착 · 핵실험 여부 공식 확인 대기");
    expect(input.physicalAnomaly?.factKo).toContain("지진파 포착 · 핵실험 여부 공식 확인 대기");
    expect(input.physicalAnomaly?.factKo).toContain("미확인");
    expect(input.physicalAnomaly?.factKo).not.toMatch(/핵실험이다|핵실험을 했다/);
  });

  it("핵실험장 인근이라도 깊이 2km 초과·규모 4.0 미만이면 일반 천층 지진 규칙으로 돌아간다", () => {
    const deep = buildEnergyAnomalyFlashInputs(
      { ok: true, shallowQuakes: [quake({ id: "us-deep", lat: 41.295, lng: 129.09, depthKm: 3.5, mag: 4.6 })] },
      NOW,
    );
    expect(deep[0]?.physicalAnomaly?.kind).toBe("shallow-quake");
    const small = buildEnergyAnomalyFlashInputs(
      { ok: true, shallowQuakes: [quake({ id: "us-small", lat: 41.295, lng: 129.09, depthKm: 1.0, mag: 3.6 })] },
      NOW,
    );
    expect(small).toHaveLength(0);
  });
});

describe("물리 신호 — 항공기 비상 스쿽(7700/7600)", () => {
  it("7700·7600만 올리고 일반 코드·좌표 없는 기체는 거른다", () => {
    const inputs = buildAdsbEmergencyFlashInputs(
      {
        aircraft: [
          { hex: "abc123", callsign: "KAL001", squawk: "7700", lat: 36.2, lng: 128.1, altitude: 31000 },
          { hex: "def456", callsign: null, squawk: "7600", lat: 50.1, lng: 30.2 },
          { hex: "ghi789", squawk: "1200", lat: 10, lng: 10 },
          { hex: "jkl000", squawk: "7700", lat: null, lng: null },
        ],
      },
      NOW,
    );
    expect(inputs).toHaveLength(2);
    expect(inputs[0]!.title).toContain("7700");
    expect(inputs[0]!.physicalAnomaly?.dedupKey).toBe("squawk:abc123:7700");
    expect(inputs[1]!.title).toContain("7600");
    expect(inputs[0]!.physicalAnomaly?.factKo).toContain("사유는 코드에 담기지 않아 미확인");
  });
});

describe("물리 신호 — 전력망·BGP", () => {
  it("전력 도매가 급등은 천연가스·유로·파운드 같은 전력 프로필 자산만 붙인다(방산주는 붙이지 않는다)", () => {
    const market: PowerGridMarket = {
      id: "uk",
      nameKo: "영국",
      nameEn: "United Kingdom",
      currency: "GBP",
      price: 190,
      unit: "£/MWh",
      observedAt: "2026-12-20T00:30:00.000Z",
      periodLabel: "Settlement period 10",
      change24h: 40,
      change24hPct: 26.4,
      high24h: 195,
      low24h: 120,
      alerts: ["spike"],
      sourceName: "Elexon BMRS",
      sourceUrl: "https://bmrs.elexon.co.uk/",
      attribution: "Elexon",
    };
    const info = buildPowerPhysicalInfo(market, "spike", DEFAULT_POWER_THRESHOLDS);
    expect(info.kind).toBe("power-grid");
    expect(info.dedupKey).toBe("power:uk:spike");
    expect(info.relatedAssets).toEqual(expect.arrayContaining(["NG=F", "GBPUSD=X"]));
    // 전력망 장애에는 사이버보안 산업군 참고 티커가 함께 붙는다
    expect(info.relatedAssets.some((s) => ["CRWD", "PANW"].includes(s))).toBe(true);
    expect(info.relatedAssets.some((s) => ["ITA", "LMT", "RTX"].includes(s))).toBe(false);
  });

  it("BGP 이상은 국가에 직접 닿는 원자재·환율만 붙이고 방산주는 붙이지 않는다", () => {
    const snapshot: BgpCountrySnapshot = {
      code: "UA",
      nameKo: "우크라이나",
      nameEn: "Ukraine",
      lat: 50.45,
      lng: 30.52,
      observedAt: "2026-12-20T00:00:00.000Z",
      stepHours: 1,
      v4: 11500,
      v6: 969,
      asns: 1406,
      v4Step: { delta: 0, pct: 0 },
      asnsStep: { delta: 0, pct: 0 },
      v4Change24h: { delta: -500, pct: -4 },
      v6Change24h: { delta: 0, pct: 0 },
      asnsChange24h: { delta: 0, pct: 0 },
      alerts: ["prefix-drop"],
      sourceUrl: "https://stat.ripe.net/",
    };
    const info = buildBgpPhysicalInfo(snapshot, "prefix-drop");
    expect(info.kind).toBe("bgp");
    expect(info.dedupKey).toBe("bgp:UA:prefix-drop");
    expect(info.relatedAssets.length).toBeGreaterThan(0);
    // BGP 라우팅 이상에는 사이버보안 산업군 참고 티커가 함께 붙는다
    expect(info.relatedAssets.some((s) => ["CRWD", "PANW"].includes(s))).toBe(true);
    expect(info.relatedAssets.some((s) => ["ITA", "LMT", "RTX", "TSM"].includes(s))).toBe(false);
  });
});

describe("물리 신호 — 중복 차단·색·수신함", () => {
  function gpsInput(over: Record<string, unknown> = {}) {
    return buildGpsJamFlashInputs({ surgeZones: [zone(over)] }, NOW)[0]!;
  }

  it("같은 지역·센서 이상은 영속 키로 한 번만 울린다", () => {
    const first = pushFlashAlert(gpsInput(), NOW);
    expect(first).not.toBeNull();
    expect(pushFlashAlert(gpsInput(), NOW + 2 * 60_000)).toBeNull();
  });

  it("같은 종류는 쿨다운 안에 다른 권역이 와도 삼킨다", () => {
    const first = pushFlashAlert(gpsInput(), NOW);
    expect(first).not.toBeNull();
    const other = gpsInput({ hex: "8528347fffffff", name: "오만", lat: 21, lng: 57 });
    expect(pushFlashAlert(other, NOW + 2 * 60_000)).toBeNull();
    expect(pushFlashAlert(other, NOW + PHYSICAL_KIND_COOLDOWN_MS["gps-jam"] + 1)).not.toBeNull();
  });

  it("물리 신호는 연한 주황(orange-300 계열) 톤이고 기존 색과 다르다", () => {
    const alert = getFlashAlertState();
    pushFlashAlert(gpsInput(), NOW);
    const banner = getFlashAlertState().banner!;
    expect(flashTone(banner)).toBe("physical");
    expect(FLASH_EDGE_STRONG.physical).toBe("#fb923c");
    expect(FLASH_EDGE_SOFT.physical).toBe("#fdba74");
    expect(alert.banner).toBeNull();
  });

  it("실제로 뜬 물리 신호는 속보수신함 기록에 남는다", () => {
    pushFlashAlert(gpsInput(), NOW);
    const inbox = getPhysicalFlashInbox();
    expect(inbox).toHaveLength(1);
    expect(inbox[0]!.title).toContain(PHYSICAL_SIGNAL_CAVEAT.ko);
    expect(inbox[0]!.kind).toBe("gps-jam");
    expect(inbox[0]!.relatedAssets).toContain("CL=F");
  });

  it("권역의 평시 대비 배수를 Flash 정보와 수신함에 그대로 싣는다", () => {
    const baseline = {
      status: "ok" as const,
      multiple: 2.8,
      zScore: 3.1,
      mean: 0.06,
      median: 0.05,
      stdDev: 0.02,
      current: 0.17,
      sampleCount: 7,
      windowDays: 7,
      minSamples: 5,
      level: "extreme" as const,
    };
    pushFlashAlert(gpsInput({ baseline }), NOW);
    const banner = getFlashAlertState().banner!;
    expect(banner.physicalAnomaly?.baseline).toMatchObject({
      status: "ok",
      multiple: 2.8,
      zScore: 3.1,
      windowDays: 7,
    });
    const inbox = getPhysicalFlashInbox();
    expect(inbox[0]!.baseline).toMatchObject({ status: "ok", multiple: 2.8 });
  });

  it("에너지 시설 열점의 평시 대비 배수가 Flash 정보로 이어진다", () => {
    const baseline = {
      status: "collecting" as const,
      sampleCount: 3,
      minSamples: 7,
      windowDays: 14,
    };
    const [input] = buildEnergyAnomalyFlashInputs(
      { ok: true, anomalies: [facilityAnomaly({ baseline })] },
      NOW,
    );
    expect(input?.physicalAnomaly?.baseline).toEqual(baseline);
  });

  it("참고 노출 자산 문구는 인과를 단정하지 않는다", () => {
    expect(PHYSICAL_ASSET_CAVEAT.ko).toBe("참고 노출 자산 · 직접 인과 미확인");
    expect(PHYSICAL_SIGNAL_CAVEAT.ko).toBe("원인 미확인 · 물리 신호 급증");
  });
});
