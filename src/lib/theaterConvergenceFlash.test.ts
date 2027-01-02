import { afterEach, describe, expect, it } from "vitest";
import { latLngToCell } from "h3-js";
import { emitTheaterConvergenceFlashes } from "@/lib/emitTheaterConvergenceFlashes";
import type { MilitaryAircraft } from "@/data/geoTypes";
import { isEnergyFlashSignal } from "@/lib/energyFlashGate";
import {
  flashTone,
  getFlashAlertState,
  pushFlashAlert,
  resetFlashAlert,
} from "@/lib/flashAlert";
import type { InternetOutageAlert } from "@/lib/internetOutages";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import {
  emptyPrepositioningSnapshot,
} from "@/lib/militaryPrepositioning";
import type { NewsStreamItem } from "@/lib/news/types";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { PolymarketListPayload } from "@/lib/polymarket/types";
import {
  PRECONFLICT_AXES,
  PRECONFLICT_FLASHPOINTS,
  buildPreConflictConvergence,
} from "@/lib/preConflictConvergence";
import type { StockTickerItem } from "@/lib/stockTickers";
import {
  THEATER_CONVERGENCE_COOLDOWN_MS,
  THEATER_CONVERGENCE_PROFILES,
  buildTheaterConvergenceDecisions,
  canEmitTheaterConvergence,
  collectTheaterAxisHits,
  rememberTheaterConvergence,
  resetTheaterConvergenceMemoryForTests,
  theaterConvergenceFlashInput,
  theaterConvergenceTierForAxisCount,
  type TheaterConvergenceSnapshot,
} from "@/lib/theaterConvergenceFlash";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";

const NOW = Date.parse("2026-12-20T06:00:00Z");

function ac(lat: number, lng: number, callsign: string, extra: Partial<MilitaryAircraft> = {}): MilitaryAircraft {
  return { id: callsign, hex: "ae0001", callsign, lat, lng, ...extra } as unknown as MilitaryAircraft;
}

function exercise(lat: number, lng: number, title: string, active = true): MilitaryExercise {
  return {
    id: `ex-${title}`,
    title,
    summary: null,
    locationLabel: null,
    actors: ["cn"],
    coalition: null,
    theater: "china-taiwan",
    lat,
    lng,
    geojson: null,
    startsAt: "2026-12-19T00:00:00Z",
    endsAt: null,
    announcedAt: "2026-12-18T00:00:00Z",
    confidence: "announced",
    sources: [{ name: "공식 발표", url: "https://example.org/ex" }],
    rfGapNote: null,
    active,
    ingestedAt: "2026-12-19T00:00:00Z",
  } as unknown as MilitaryExercise;
}

function navarea(lat: number, lng: number, hint: string): NavareaFeaturePoint {
  return {
    id: `nav-${hint}`,
    region: "XI",
    source: "jhod",
    date: "2026-12-19",
    areaHint: hint,
    description: `NAVAREA warning ${hint}`,
    geometryType: "Point",
    radiusNm: 10,
    lat,
    lng,
    geometry: { type: "Point", coordinates: [lng, lat] },
  } as unknown as NavareaFeaturePoint;
}

function polyMarket(id: string, question: string, change24h: number | null, probability = 0.4) {
  return {
    id,
    eventId: `ev-${id}`,
    eventSlug: `ev-${id}`,
    eventTitle: question,
    question,
    tags: "geopolitics",
    topic: "conflict",
    probability,
    change24h,
    change1w: null,
    volume24h: 100_000,
    liquidity: 50_000,
    endDate: "2027-06-30T00:00:00Z",
    daysToClose: 190,
    tokenId: `tok-${id}`,
    noTokenId: null,
    conditionId: null,
    url: `https://polymarket.com/event/${id}`,
    focus: null,
    theater: "china-taiwan",
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
  };
}

function polymarketPayload(markets: ReturnType<typeof polyMarket>[]): PolymarketListPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-20T05:30:00Z",
    source: "cache",
    markets,
    counts: {
      events: markets.length,
      liveMarkets: markets.length,
      shown: markets.length,
      byTopic: { maritime: 0, conflict: markets.length, leadership: 0, other: 0 },
    },
    notes: [],
  } as unknown as PolymarketListPayload;
}

function newsItem(over: Partial<NewsStreamItem> & { id: string; title: string }): NewsStreamItem {
  return {
    link: `https://example.org/${over.id}`,
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-19T20:00:00Z",
    theater: "china-taiwan",
    trustTier: 1,
    ...over,
  } as NewsStreamItem;
}

function ukmtoIncident(lat: number, lng: number, type: string, date: string): UkmtoIncidentPoint {
  return {
    id: `ukmto-${type}`,
    incidentNumber: 1,
    incidentTypeName: type,
    pinColour: null,
    lat,
    lng,
    region: "Red Sea",
    place: "Bab el-Mandeb",
    vesselName: null,
    vesselType: null,
    detail: null,
    utcDateOfIncident: date,
    utcDateCreated: date,
  } as unknown as UkmtoIncidentPoint;
}

function stockItem(symbol: string, changePercent: number | null, stale = false): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price: 70,
    changePercent,
    changeBasis: "prev-day",
    asOf: "2026-12-19",
    quoteSource: "yahoo",
    marketState: "CLOSED",
    exchangeDataDelayedBy: 0,
    quoteTime: "2026-12-19T21:00:00Z",
    stale,
    sparkline: [],
  } as unknown as StockTickerItem;
}

function iodaAlert(
  countryCode: string,
  countryName: string,
  severity: "critical" | "warning",
  lastSeenTime = "2026-12-20T04:00:00Z",
): InternetOutageAlert {
  return {
    id: `ioda-${countryCode}`,
    countryCode,
    countryName,
    severity,
    level: severity,
    startTime: "2026-12-19T12:00:00Z",
    lastSeenTime,
    sources: ["bgp"],
    condition: "< 0.25",
    observedValue: 0.1,
    baselineValue: 1,
    url: `https://ioda.inetintel.cc.gatech.edu/country/${countryCode}`,
  } as InternetOutageAlert;
}

/** 대만해협 기본 — 군용기·예측시장·공식발표 3축 활성 */
function taiwanThreeAxisSnapshot(
  over: Partial<TheaterConvergenceSnapshot> = {},
): TheaterConvergenceSnapshot {
  return {
    ...emptyPrepositioningSnapshot(NOW),
    now: NOW,
    adsbMil: { aircraft: [ac(24.6, 119.8, "RCH123")], observedAt: "2026-12-20T05:40:00Z" },
    adsbEmergency: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
    gpsJam: { date: "2026-12-19", cells: [] },
    exercises: [],
    navarea: [],
    bgpRouting: null,
    energyAnomalies: [],
    polymarket: polymarketPayload([
      polyMarket("tw-1", "Will China blockade Taiwan in 2027?", 0.08),
    ]),
    kalshi: null,
    notam: null,
    news: [
      newsItem({
        id: "n1",
        title: "US embassy urges citizens to leave Taiwan as airspace closed",
        trustTier: 1,
      }),
    ],
    ...over,
  };
}

/** 대만해협 4축 — 기본 3축 + GPS 재밍 */
function taiwanFourAxisSnapshot(): TheaterConvergenceSnapshot {
  const hex = latLngToCell(24.5, 119.5, 4);
  return taiwanThreeAxisSnapshot({
    gpsJam: { date: "2026-12-19", cells: [{ hex, ratio: 0.2, level: "high", total: 15 }] },
  });
}

afterEach(() => {
  resetFlashAlert();
  resetTheaterConvergenceMemoryForTests();
});

describe("theaterConvergenceFlash — 전선별 3~4축 동시 수렴 Flash", () => {
  it("화약고 21곳 모두 전선 프로필(짧은 이름·축 이름)을 갖는다", () => {
    expect(Object.keys(THEATER_CONVERGENCE_PROFILES)).toHaveLength(21);
    for (const [id, profile] of Object.entries(THEATER_CONVERGENCE_PROFILES)) {
      expect(profile.flashpointId, id).toBe(id);
      expect(profile.shortKo.length, id).toBeGreaterThan(1);
      expect(profile.shortEn.length, id).toBeGreaterThan(1);
      expect(profile.labels["official-alert"]?.ko, id).toBe("공식발표");
    }
    // 한반도는 「항공 · 공식발표 · 항행경보」 축 이름을 쓴다
    expect(THEATER_CONVERGENCE_PROFILES["fp-korea-nll"]!.labels["military-air"]?.ko).toBe("항공");
    expect(THEATER_CONVERGENCE_PROFILES["fp-korea-nll"]!.labels["exercise-navarea"]?.ko).toBe("항행경보");
    expect(THEATER_CONVERGENCE_PROFILES["fp-korea-nll"]!.labels["official-alert"]?.ko).toBe("공식발표");
    // 홍해는 UKMTO·선물 시세 보완 축을 켠다
    expect(THEATER_CONVERGENCE_PROFILES["fp-red-sea-bab-el-mandeb"]!.supplemental).toContain("ukmto");
    expect(THEATER_CONVERGENCE_PROFILES["fp-red-sea-bab-el-mandeb"]!.supplemental).toContain("oil-futures");
    // 육상 전선은 인터넷 단절·전선 타격 보완 축을 켠다
    expect(THEATER_CONVERGENCE_PROFILES["fp-belarus-north"]!.supplemental).toContain("internet-outage");
    expect(THEATER_CONVERGENCE_PROFILES["fp-belarus-north"]!.supplemental).toContain("frontline-strike");
  });

  it("단일 축 소음 — 정찰기 1대만 있으면 Flash가 없다", () => {
    const snap = taiwanThreeAxisSnapshot({
      polymarket: null,
      news: [],
    });
    expect(buildTheaterConvergenceDecisions(snap)).toEqual([]);
  });

  it("2개 축만 활성이면 Flash가 없다 — 군용기 + 공식발표, 예측시장 없음", () => {
    const snap = taiwanThreeAxisSnapshot({
      polymarket: polymarketPayload([polyMarket("tw-2", "Will Taiwan and China meet before 2027?", 0.01)]),
    });
    expect(buildTheaterConvergenceDecisions(snap)).toEqual([]);
  });

  it("3개 독립 축이 같은 화약고에서 활성이면 elevated Flash — 활성 축 이름을 그대로 나열한다", () => {
    const decisions = buildTheaterConvergenceDecisions(taiwanThreeAxisSnapshot());
    expect(decisions).toHaveLength(1);
    const d = decisions[0]!;
    expect(d.flashpointId).toBe("fp-taiwan-strait");
    expect(d.tier).toBe("elevated");
    expect(d.axisCount).toBe(3);
    expect(d.axes.map((a) => a.id)).toEqual(["military-air", "market-move", "official-alert"]);
    expect(d.axes.map((a) => a.labelKo)).toEqual(["항공·해상", "예측시장", "공식발표"]);
    expect(d.titleKo).toBe(
      "[대만해협 · 수렴 경보] 3개 독립 축 동시 이상 (항공·해상 · 예측시장 · 공식발표)",
    );
    expect(d.titleEn).toBe(
      "[Taiwan Strait · Convergence alert] 3 independent axes active (Air·sea · Prediction market · Official)",
    );
  });

  it("4개 이상 독립 축이면 critical Flash", () => {
    const decisions = buildTheaterConvergenceDecisions(taiwanFourAxisSnapshot());
    expect(decisions).toHaveLength(1);
    const d = decisions[0]!;
    expect(d.tier).toBe("critical");
    expect(d.axisCount).toBe(4);
    expect(d.axes.map((a) => a.labelKo)).toEqual(["항공·해상", "GPS", "예측시장", "공식발표"]);
    expect(d.titleKo).toContain("4개 독립 축 동시 이상");
    expect(theaterConvergenceTierForAxisCount(2)).toBeNull();
    expect(theaterConvergenceTierForAxisCount(3)).toBe("elevated");
    expect(theaterConvergenceTierForAxisCount(4)).toBe("critical");
    expect(theaterConvergenceTierForAxisCount(6)).toBe("critical");
  });

  it("같은 축의 사건이 여러 건이어도 하나의 축으로만 센다", () => {
    const snap = taiwanThreeAxisSnapshot({
      adsbMil: {
        aircraft: ["RCH1", "RCH2", "RCH3", "RCH4", "RCH5"].map((c) => ac(24.6, 119.8, c)),
        observedAt: "2026-12-20T05:40:00Z",
      },
      adsbEmergency: {
        aircraft: [ac(24.2, 119.1, "EMG1", { squawk: "7700" }), ac(24.3, 119.2, "EMG2", { squawk: "7600" })],
        observedAt: "2026-12-20T05:40:00Z",
      },
      // 예측시장은 변동 없음(활성 아님), 공식발표 보도만 3건
      polymarket: polymarketPayload([polyMarket("tw-2", "Will China blockade Taiwan in 2027?", 0.01)]),
      news: [
        newsItem({ id: "n1", title: "US embassy urges citizens to leave Taiwan as airspace closed" }),
        newsItem({ id: "n2", title: "Taiwan airspace closed; embassy tells citizens to leave" }),
        newsItem({ id: "n3", title: "Evacuation ordered in Taiwan as military alert is issued" }),
      ],
    });
    const radar = buildPreConflictConvergence(snap);
    const row = radar.rows.find((r) => r.id === "fp-taiwan-strait")!;
    const fp = PRECONFLICT_FLASHPOINTS.find((f) => f.id === "fp-taiwan-strait")!;
    const hits = collectTheaterAxisHits(row, fp, snap);
    // 군용기 1축(사건 8건) · 공식발표 1축(보도 3건) → 정확히 2축
    expect(hits.map((h) => h.id)).toEqual(["military-air", "official-alert"]);
    expect(hits).toHaveLength(2);
    expect(hits[0]!.evidenceCount).toBeGreaterThanOrEqual(2);
    expect(hits[1]!.evidenceCount).toBe(3);
    // 2축이므로 수렴 Flash는 없다
    expect(buildTheaterConvergenceDecisions(snap)).toEqual([]);
    expect(PRECONFLICT_AXES).toHaveLength(6);
  });

  it("collectTheaterAxisHits는 활성 축만 한 번씩 모은다", () => {
    const snap = taiwanThreeAxisSnapshot();
    const row = buildPreConflictConvergence(snap).rows.find((r) => r.id === "fp-taiwan-strait")!;
    const fp = PRECONFLICT_FLASHPOINTS.find((f) => f.id === "fp-taiwan-strait")!;
    const hits = collectTheaterAxisHits(row, fp, snap);
    expect(hits.map((h) => h.id)).toEqual(["military-air", "market-move", "official-alert"]);
    expect(new Set(hits.map((h) => h.id)).size).toBe(hits.length);
  });

  it("홍해 — UKMTO·항행경보·선물 시세 보완 축이 3축이면 elevated", () => {
    const snap: TheaterConvergenceSnapshot = {
      ...emptyPrepositioningSnapshot(NOW),
      now: NOW,
      adsbMil: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
      adsbEmergency: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
      gpsJam: { date: "2026-12-19", cells: [] },
      exercises: [exercise(14, 42.5, "Red Sea live-fire exercise")],
      navarea: [navarea(14.2, 42.4, "RED SEA firing warning")],
      bgpRouting: null,
      energyAnomalies: [],
      polymarket: null,
      kalshi: null,
      notam: null,
      news: [],
      ukmto: [ukmtoIncident(14.5, 42.0, "Attack", "2026-12-19T12:00:00Z")],
      stocks: [stockItem("BZ=F", 4.2), stockItem("CL=F", 3.4)],
    };
    const decisions = buildTheaterConvergenceDecisions(snap).filter((d) => d.flashpointId === "fp-red-sea-bab-el-mandeb");
    expect(decisions).toHaveLength(1);
    const d = decisions[0]!;
    expect(d.tier).toBe("elevated");
    expect(d.axes.map((a) => a.id)).toEqual(["exercise-navarea", "ukmto", "oil-futures"]);
    expect(d.axes.map((a) => a.labelKo)).toEqual(["항행경보", "UKMTO·선박", "선물 시세"]);
    expect(d.titleKo).toBe("[홍해 · 수렴 경보] 3개 독립 축 동시 이상 (항행경보 · UKMTO·선박 · 선물 시세)");
    // 임계 ±3% 미만이거나 stale인 시세는 축을 켜지 않는다
    const quiet = buildTheaterConvergenceDecisions({
      ...snap,
      stocks: [stockItem("BZ=F", 1.2), stockItem("CL=F", 5, true)],
    }).filter((x) => x.flashpointId === "fp-red-sea-bab-el-mandeb");
    expect(quiet).toEqual([]);
  });

  it("우크라이나 북부 — 공식발표·IODA 인터넷 단절·전선 타격 3축이면 elevated", () => {
    const snap: TheaterConvergenceSnapshot = {
      ...emptyPrepositioningSnapshot(NOW),
      now: NOW,
      adsbMil: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
      adsbEmergency: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
      gpsJam: { date: "2026-12-19", cells: [] },
      exercises: [],
      navarea: [],
      bgpRouting: null,
      energyAnomalies: [],
      polymarket: null,
      kalshi: null,
      notam: null,
      news: [
        newsItem({
          id: "official",
          title: "Belarus defense ministry says troops moved near northern Ukraine border; airspace closed",
          trustTier: 1,
        }),
        newsItem({
          id: "strike",
          title: "Russian airstrike hits Sumy as northern Ukraine frontline clashes continue",
          trustTier: 1,
        }),
      ],
      internetOutages: [iodaAlert("UA", "Ukraine", "critical")],
    };
    const decisions = buildTheaterConvergenceDecisions(snap).filter((d) => d.flashpointId === "fp-belarus-north");
    expect(decisions).toHaveLength(1);
    const d = decisions[0]!;
    expect(d.tier).toBe("elevated");
    expect(d.axes.map((a) => a.id)).toEqual(["official-alert", "internet-outage", "frontline-strike"]);
    expect(d.axes.map((a) => a.labelKo)).toEqual(["공식발표", "인터넷 단절", "전선 타격"]);
  });

  it("같은 화약고는 6시간 쿨다운 안에 다시 울리지 않는다", () => {
    const snap = taiwanThreeAxisSnapshot();
    const fired = emitTheaterConvergenceFlashes(snap, NOW);
    expect(fired).toHaveLength(1);
    expect(fired[0]!.theaterConvergence?.tier).toBe("elevated");
    expect(getFlashAlertState().banner?.theaterConvergence?.flashpointId).toBe("fp-taiwan-strait");
    expect(canEmitTheaterConvergence("fp-taiwan-strait", NOW + 1)).toBe(false);

    // 1시간 뒤 — 같은 화약고가 여전히 3축이어도 쿨다운 안이라 다시 울리지 않는다
    resetFlashAlert();
    const within = emitTheaterConvergenceFlashes({ ...snap, now: NOW + 3_600_000 }, NOW + 3_600_000);
    expect(within).toEqual([]);

    // 6시간이 지나면 다시 울릴 수 있다
    resetFlashAlert();
    const later = NOW + THEATER_CONVERGENCE_COOLDOWN_MS + 1_000;
    const again = emitTheaterConvergenceFlashes({ ...snap, now: later }, later);
    expect(again).toHaveLength(1);

    // 직접 기록·확인 함수도 같은 경계를 지킨다
    resetTheaterConvergenceMemoryForTests();
    expect(canEmitTheaterConvergence("fp-korea-nll", NOW)).toBe(true);
    rememberTheaterConvergence("fp-korea-nll", NOW);
    expect(canEmitTheaterConvergence("fp-korea-nll", NOW + THEATER_CONVERGENCE_COOLDOWN_MS - 1)).toBe(false);
    expect(canEmitTheaterConvergence("fp-korea-nll", NOW + THEATER_CONVERGENCE_COOLDOWN_MS)).toBe(true);
    expect(canEmitTheaterConvergence("fp-taiwan-strait", NOW)).toBe(true);
  });

  it("Flash 입력은 pushFlashAlert 저장소에 실리고 등급별 톤이 갈린다", () => {
    resetFlashAlert();
    const [elevated] = buildTheaterConvergenceDecisions(taiwanThreeAxisSnapshot());
    const input = theaterConvergenceFlashInput(elevated!, NOW);
    expect(input.category).toBe("convergence");
    expect(input.kind).toBe("breaking");
    expect(input.theaterConvergence?.axisLabelsKo).toEqual(["항공·해상", "예측시장", "공식발표"]);
    expect(input.theaterConvergence?.axisCount).toBe(3);
    const alert = pushFlashAlert(input, NOW);
    expect(alert).not.toBeNull();
    expect(alert!.theaterConvergence?.tier).toBe("elevated");
    expect(alert!.theaterConvergence?.flashpointId).toBe("fp-taiwan-strait");
    expect(flashTone(alert!)).toBe("breaking");
    expect(getFlashAlertState().banner?.id).toBe(alert!.id);

    resetFlashAlert();
    const [critical] = buildTheaterConvergenceDecisions(taiwanFourAxisSnapshot());
    const criticalAlert = pushFlashAlert(theaterConvergenceFlashInput(critical!, NOW), NOW);
    expect(criticalAlert!.theaterConvergence?.tier).toBe("critical");
    expect(flashTone(criticalAlert!)).toBe("drop");
  });

  it("문구에 예측·확률·매매 의견이 없고, 에너지 Flash 게이트에 걸리지 않는다", () => {
    const banned = ["전쟁 확률", "확률", "임박", "매수", "매도"];
    const snaps = [
      taiwanThreeAxisSnapshot(),
      taiwanFourAxisSnapshot(),
      (() => {
        const snap: TheaterConvergenceSnapshot = {
          ...emptyPrepositioningSnapshot(NOW),
          now: NOW,
          adsbMil: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
          adsbEmergency: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
          gpsJam: { date: "2026-12-19", cells: [] },
          exercises: [exercise(14, 42.5, "Red Sea live-fire exercise")],
          navarea: [navarea(14.2, 42.4, "RED SEA firing warning")],
          bgpRouting: null,
          energyAnomalies: [],
          polymarket: null,
          kalshi: null,
          notam: null,
          news: [],
          ukmto: [ukmtoIncident(14.5, 42.0, "Attack", "2026-12-19T12:00:00Z")],
          stocks: [stockItem("BZ=F", 4.2)],
        };
        return snap;
      })(),
    ];
    let checked = 0;
    for (const snap of snaps) {
      for (const d of buildTheaterConvergenceDecisions(snap)) {
        checked += 1;
        const texts = [
          d.titleKo,
          d.titleEn,
          d.textKo,
          d.textEn,
          d.factKo,
          d.factEn,
          ...d.axes.flatMap((a) => [a.labelKo, a.labelEn, a.detailKo, a.detailEn]),
        ];
        for (const text of texts) {
          for (const word of banned) {
            expect(text, `${d.flashpointId}: ${word}`).not.toContain(word);
          }
        }
        const input = theaterConvergenceFlashInput(d, NOW);
        expect(isEnergyFlashSignal(input), d.flashpointId).toBe(false);
        expect(input.title, d.flashpointId).not.toMatch(/임박|매수|매도|전쟁 확률/);
      }
    }
    expect(checked).toBe(3);
  });
});
