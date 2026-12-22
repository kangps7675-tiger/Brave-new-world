import { describe, expect, it } from "vitest";
import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { InternetOutageAlert } from "@/lib/internetOutages";
import {
  buildPreConflictConvergence,
  emptyPreConflictSnapshot,
  type PreConflictSnapshot,
} from "@/lib/preConflictConvergence";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import {
  BASELINE_MISSING_LABEL,
  SVP_BASELINE_WINDOW_DAYS,
  SVP_LABELS,
  baselineIndicatorText,
  buildStatementVsPhysics,
  chokepointBaseline,
  matchStatementTone,
  statementVsPhysicsReasonLabel,
  statementVsPhysicsStatusLabel,
  thirtyDayBaseline,
  type BaselineIndicator,
  type StatementDoc,
  type StatementVsPhysicsSnapshot,
} from "@/lib/statementVsPhysics";

const NOW = Date.parse("2026-12-22T06:00:00Z");

function ac(lat: number, lng: number, callsign: string): MilitaryAircraft {
  return { id: callsign, hex: "ae0001", callsign, lat, lng } as unknown as MilitaryAircraft;
}

function vessel(lat: number, lng: number, category: AisVessel["category"], shipName: string): AisVessel {
  return { id: shipName, mmsi: "123456789", shipName, lat, lng, category, timestamp: "2026-12-22T05:00:00Z" } as unknown as AisVessel;
}

function calmTaiwanDoc(over: Partial<StatementDoc> = {}): StatementDoc {
  return {
    id: "doc-tw-1",
    issuerId: "cn",
    kind: "statement",
    title: "Defence Ministry: drills near Taiwan Strait are routine and normal",
    url: "https://www.mod.gov.cn/example",
    publishedAt: "2026-12-22T03:00:00Z",
    summary: "The ministry said the patrol is a regular exercise and there is no escalation.",
    tags: "taiwan",
    agency: "Ministry of National Defense",
    ...over,
  };
}

function bgpAllClear(): BgpRoutingPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-22T05:00:00Z",
    countries: [
      {
        code: "TW",
        nameKo: "대만",
        nameEn: "Taiwan",
        lat: 23.7,
        lng: 121,
        observedAt: "2026-12-22T05:00:00Z",
        stepHours: 1,
        v4: 0,
        v6: 0,
        asns: 0,
        v4Step: null,
        asnsStep: null,
        v4Change24h: null,
        v6Change24h: null,
        asnsChange24h: null,
        alerts: [],
        sourceUrl: "https://stat.ripe.net/",
      },
    ],
    failures: [],
    alertCount: 0,
    thresholds: {},
    sourceUrl: "https://stat.ripe.net/",
    attribution: "RIPE NCC RIPEstat",
    commercialNote: "",
  } as unknown as BgpRoutingPayload;
}

/** 기본 물리 스냅숏 — 아무 자료도 받지 않은 상태(모든 축 unknown) */
function physicsSnapshot(over: Partial<PreConflictSnapshot> = {}): PreConflictSnapshot {
  return { ...emptyPreConflictSnapshot(NOW), ...over };
}

/** 타이완해협만 지금 막 활성(군용기)이고 나머지 자료가 비어 있는 레이더 */
function radarWithTaiwanAir() {
  return buildPreConflictConvergence(
    physicsSnapshot({
      adsbMil: { aircraft: [ac(24.5, 119.5, "J-16")], observedAt: "2026-12-22T05:50:00Z" },
    }),
  );
}

/** 타이완해협 물리 축이 모두 「수신했고 신호 없음」인 레이더 */
function radarAllClearForTaiwan() {
  return buildPreConflictConvergence(
    physicsSnapshot({
      adsbMil: { aircraft: [], observedAt: "2026-12-22T05:50:00Z" },
      adsbEmergency: { aircraft: [], observedAt: "2026-12-22T05:50:00Z" },
      gpsJam: { date: "2026-12-21", cells: [] },
      exercises: [],
      navarea: [],
      bgpRouting: bgpAllClear(),
      energyAnomalies: [],
    }),
  );
}

function snapshot(over: Partial<StatementVsPhysicsSnapshot> = {}): StatementVsPhysicsSnapshot {
  return {
    now: NOW,
    radar: radarWithTaiwanAir(),
    officialDocs: [calmTaiwanDoc()],
    ...over,
  };
}

function rowFor(board: ReturnType<typeof buildStatementVsPhysics>, id: string) {
  const row = board.rows.find((r) => r.flashpointId === id);
  if (!row) throw new Error(`missing row ${id}`);
  return row;
}

describe("발표 vs 물리 — 어긋남 판정", () => {
  it("양쪽 데이터가 있으면 괴리 관측으로 판정하고 발표 원문 링크와 물리 수치를 함께 남긴다", () => {
    const board = buildStatementVsPhysics(snapshot());
    const row = rowFor(board, "fp-taiwan-strait");
    expect(row.status).toBe("divergence");
    expect(row.unavailableReason).toBeNull();
    expect(row.statements).toHaveLength(1);
    expect(row.statements[0]!.url).toBe("https://www.mod.gov.cn/example");
    expect(row.statements[0]!.tone).toBe("calm");
    expect(row.statements[0]!.sourceKo).toBe("중국");
    expect(row.physicalActive.map((a) => a.id)).toContain("military-air");
    expect(row.physicalActive[0]!.evidence.length).toBeGreaterThan(0);
    expect(board.counts.divergence).toBe(1);
    expect(statementVsPhysicsStatusLabel(row.status, "ko")).toBe("괴리 관측");
    // 괴리 관측 행이 맨 앞
    expect(board.rows[0]!.flashpointId).toBe("fp-taiwan-strait");
  });

  it("발표 자료 자체가 미수신이면 괴리 판정을 만들지 않고 대조 불가 · 데이터 미수신으로 둔다", () => {
    const board = buildStatementVsPhysics(snapshot({ officialDocs: null }));
    const row = rowFor(board, "fp-taiwan-strait");
    expect(row.status).toBe("unavailable");
    expect(row.unavailableReason).toBe("statement-feed-missing");
    expect(row.statements).toHaveLength(0);
    // 물리 활성은 있지만 어긋남 판정으로 올리지 않는다
    expect(row.physicalActive.length).toBeGreaterThan(0);
    expect(statementVsPhysicsStatusLabel(row.status, "ko")).toBe("대조 불가 · 데이터 미수신");
    expect(statementVsPhysicsReasonLabel(row.unavailableReason, "ko")).toBe("발표 자료(공식 문서) 미수신");
  });

  it("발표 자료는 받았지만 완화·부인·정상 주장 발표가 없으면 대조 불가(no-statement)", () => {
    const board = buildStatementVsPhysics(snapshot({ officialDocs: [] }));
    const row = rowFor(board, "fp-taiwan-strait");
    expect(row.status).toBe("unavailable");
    expect(row.unavailableReason).toBe("no-statement");
    expect(board.statementsReceived).toBe(true);
  });

  it("물리 축이 전부 확인 불가면 대조 불가(physical-feed-missing)", () => {
    const board = buildStatementVsPhysics(
      snapshot({
        radar: buildPreConflictConvergence(emptyPreConflictSnapshot(NOW)),
        ukmto: null,
        internetOutages: null,
        ais: null,
      }),
    );
    const row = rowFor(board, "fp-taiwan-strait");
    expect(row.status).toBe("unavailable");
    expect(row.unavailableReason).toBe("physical-feed-missing");
    expect(row.statements).toHaveLength(1);
  });

  it("발표와 물리 축이 모두 대조 가능하고 물리 활성 신호가 없으면 괴리 미관측", () => {
    const board = buildStatementVsPhysics(
      snapshot({
        radar: radarAllClearForTaiwan(),
        ukmto: [],
        internetOutages: [],
        ais: { "fp-taiwan-strait": [vessel(24.4, 119.4, "commercial", "EVER GIVEN"), vessel(24.6, 119.6, "commercial", "MSC")] },
        aisStale: {},
      }),
    );
    const row = rowFor(board, "fp-taiwan-strait");
    expect(row.status).toBe("no-divergence");
    expect(row.physicalActive).toHaveLength(0);
    expect(row.physicalClearCount).toBeGreaterThanOrEqual(4);
    expect(statementVsPhysicsStatusLabel(row.status, "ko")).toBe("괴리 미관측");
  });

  it("물리 축 하나라도 확인 불가가 남아 있으면 활성 0을 괴리 미관측으로 단정하지 않는다", () => {
    const board = buildStatementVsPhysics(
      snapshot({
        radar: radarAllClearForTaiwan(),
        ukmto: [],
        internetOutages: null, // IODA 미수신
        ais: { "fp-taiwan-strait": [vessel(24.4, 119.4, "commercial", "ONE"), vessel(24.6, 119.6, "commercial", "TWO")] },
        aisStale: {},
      }),
    );
    const row = rowFor(board, "fp-taiwan-strait");
    expect(row.status).toBe("unavailable");
    expect(row.unavailableReason).toBe("physical-feed-missing");
    expect(row.physicalUnknown.map((u) => u.id)).toContain("internet-outage");
  });

  it("원문 링크가 없거나, 시간 창(48시간) 밖이거나, 발표 갈래가 아니면 발표 측으로 세지 않는다", () => {
    const noUrl = calmTaiwanDoc({ id: "doc-nourl", url: "" });
    expect(
      rowFor(buildStatementVsPhysics(snapshot({ officialDocs: [noUrl] })), "fp-taiwan-strait").unavailableReason,
    ).toBe("no-statement");

    const old = calmTaiwanDoc({ id: "doc-old", publishedAt: "2026-12-20T05:00:00Z" });
    expect(
      rowFor(buildStatementVsPhysics(snapshot({ officialDocs: [old] })), "fp-taiwan-strait").unavailableReason,
    ).toBe("no-statement");

    const treaty = calmTaiwanDoc({ id: "doc-treaty", kind: "treaty" });
    expect(
      rowFor(buildStatementVsPhysics(snapshot({ officialDocs: [treaty] })), "fp-taiwan-strait").unavailableReason,
    ).toBe("no-statement");

    const gazette = calmTaiwanDoc({ id: "doc-gazette", kind: "gazette" });
    expect(
      rowFor(buildStatementVsPhysics(snapshot({ officialDocs: [gazette] })), "fp-taiwan-strait").unavailableReason,
    ).toBe("no-statement");
  });

  it("격화 발언(완화·부인·정상 주장 문구가 없는 성명)은 발표 측으로 잡지 않는다", () => {
    const escalation = calmTaiwanDoc({
      id: "doc-esc",
      title: "Ministry says PLA will strike any intruder near Taiwan Strait",
      summary: "The armed forces remain on high alert.",
    });
    expect(matchStatementTone("Ministry says PLA will strike any intruder near Taiwan")).toBeNull();
    const board = buildStatementVsPhysics(snapshot({ officialDocs: [escalation] }));
    expect(rowFor(board, "fp-taiwan-strait").unavailableReason).toBe("no-statement");
  });

  it("부인 문구와 완화 문구를 결정론적으로 가른다", () => {
    expect(matchStatementTone("China denies reports of military activity near Taiwan")).toMatchObject({
      tone: "denial",
      term: "denies",
    });
    expect(matchStatementTone("The ministry said the exercise was routine")).toMatchObject({ tone: "calm" });
    expect(matchStatementTone("중국 국방부는 관련 보도를 사실무근이라고 부인했다")).toMatchObject({ tone: "denial" });
    expect(matchStatementTone("긴장 완화를 위한 조치라고 밝혔다")).toMatchObject({ tone: "calm" });
    // «정상회담»은 정상 주장 문구가 아니다
    expect(matchStatementTone("양국은 다음 달 정상회담을 연다")).toBeNull();
  });

  it("당사자 발표 문서는 partyOnly를 그대로 붙인다", () => {
    const doc = calmTaiwanDoc({ id: "doc-party", partyOnly: true, partyVerdict: "unverified_claim", partySide: "china" });
    const row = rowFor(buildStatementVsPhysics(snapshot({ officialDocs: [doc] })), "fp-taiwan-strait");
    expect(row.statements[0]!.partyOnly).toBe(true);
  });

  it("화약고 밖 문서(다른 키워드)는 그 화약고 발표로 잡지 않는다", () => {
    const doc = calmTaiwanDoc({ id: "doc-other", title: "Ministry: situation on Korean Peninsula is normal", tags: "korea" });
    const board = buildStatementVsPhysics(snapshot({ officialDocs: [doc] }));
    expect(rowFor(board, "fp-taiwan-strait").statements).toHaveLength(0);
    expect(rowFor(board, "fp-korea-nll").statements).toHaveLength(1);
  });
});

describe("평시 30일 대비 배수", () => {
  it("30일 표본의 평균·중앙값으로 배수를 만든다", () => {
    const b = thirtyDayBaseline(10, [4, 5, 6, 5, 4, 5, 6]);
    expect(b).not.toBeNull();
    expect(b!.status).toBe("ok");
    if (b!.status !== "ok") return;
    expect(b!.multiple).toBe(2);
    expect(b!.mean).toBe(5);
    expect(b!.median).toBe(5);
    expect(b!.windowDays).toBe(SVP_BASELINE_WINDOW_DAYS);
    expect(b!.sampleCount).toBe(7);
    expect(baselineIndicatorText({ id: "energy-thermal", labelKo: "열점", labelEn: "Thermal", baseline: b, noteKo: "", noteEn: "" }, "ko")).toBe(
      "×2.0 · 30일 기준",
    );
  });

  it("표본이 부족하거나 기준선이 0이면 숫자를 만들지 않고 기준선 미확보로 비운다", () => {
    expect(thirtyDayBaseline(10, [])).toBeNull();
    expect(thirtyDayBaseline(10, [4, 5, 6])).toBeNull();
    expect(thirtyDayBaseline(10, Array(30).fill(0))).toBeNull();

    const missing: BaselineIndicator = {
      id: "gps-jam",
      labelKo: "GPS 재밍",
      labelEn: "GPS jamming",
      baseline: null,
      noteKo: "30일 일별 이력 없음",
      noteEn: "no 30-day daily history",
    };
    expect(baselineIndicatorText(missing, "ko")).toBe(BASELINE_MISSING_LABEL.ko);
    expect(baselineIndicatorText(missing, "ko")).toBe("기준선 미확보");
    expect(baselineIndicatorText(missing, "en")).toBe(BASELINE_MISSING_LABEL.en);
  });

  it("해협 통항량은 최근 7일 평균 ÷ 30일 평균(PortWatch)으로 배수를 만든다", () => {
    const ok = chokepointBaseline(
      {
        transits: { "choke-taiwan": { recentAvg: 40, baselineAvg: 50, latestDate: "2026-12-20" } },
        latestDate: "2026-12-20",
        latestAgeDays: 2,
      },
      "choke-taiwan",
    );
    expect(ok.baseline?.status).toBe("ok");
    if (ok.baseline?.status === "ok") expect(ok.baseline.multiple).toBe(0.8);
    expect(ok.noteKo).toContain("최근 7일 평균 40.0척 ÷ 30일 평균 50.0척");

    // 관측이 7일 넘게 오래됐으면 «최근 관측»으로 쓰지 않는다
    const stale = chokepointBaseline(
      {
        transits: { "choke-taiwan": { recentAvg: 40, baselineAvg: 50, latestDate: "2026-08-23" } },
        latestDate: "2026-08-23",
        latestAgeDays: 120,
      },
      "choke-taiwan",
    );
    expect(stale.baseline).toBeNull();
    expect(stale.noteKo).toContain("최근 관측 없음");

    expect(chokepointBaseline(null, "choke-taiwan").baseline).toBeNull();
    expect(chokepointBaseline({ transits: {} }, "choke-taiwan").baseline).toBeNull();
  });

  it("카드 행에는 해협 통항량(30일)과, 30일 시계열이 없는 활성 물리 축의 기준선 미확보가 함께 붙는다", () => {
    const board = buildStatementVsPhysics(
      snapshot({
        portwatch: {
          transits: { "choke-taiwan": { recentAvg: 40, baselineAvg: 50, latestDate: "2026-12-20" } },
          latestDate: "2026-12-20",
          latestAgeDays: 2,
        },
      }),
    );
    const row = rowFor(board, "fp-taiwan-strait");
    const choke = row.baselines.find((b) => b.id === "chokepoint-transit");
    expect(choke?.baseline?.status).toBe("ok");
    const air = row.baselines.find((b) => b.id === "military-air");
    expect(air).toBeDefined();
    expect(air!.baseline).toBeNull();
    expect(baselineIndicatorText(air!, "ko")).toBe("기준선 미확보");
    // 초크포인트 매핑이 없는 화약고에는 해협 통항량 배지가 없다
    const korea = rowFor(board, "fp-korea-nll");
    expect(korea.baselines.find((b) => b.id === "chokepoint-transit")).toBeUndefined();
    expect(board.counts.baselineOk).toBeGreaterThanOrEqual(1);
    expect(board.counts.baselineMissing).toBeGreaterThanOrEqual(1);
  });

  it("에너지 열점은 30일 창 기준선이 있을 때만 배수로 쓰고, 표본이 모자라면 기준선 미확보(수집 중)로 둔다", () => {
    const thermal = (baseline: EnergyAnomaly["baseline"]): EnergyAnomaly =>
      ({
        id: "en-1",
        kind: "thermal",
        facilityId: "fac-1",
        facilityName: "Test Plant",
        facilityNameKo: "테스트 플랜트",
        facilityType: "refinery",
        countryCode: "TW",
        severity: "critical",
        magnitudeOrFrp: 120,
        distanceKm: 2,
        lat: 24.5,
        lng: 119.6,
        eventLat: 24.5,
        eventLng: 119.6,
        occurredAt: "2026-12-22T05:00:00Z",
        sourceUrl: "https://firms.modaps.eosdis.nasa.gov/",
        baseline,
      }) as unknown as EnergyAnomaly;

    const okBaseline = thirtyDayBaseline(120, [20, 22, 24, 21, 23, 22, 25])!;
    const with30 = rowFor(
      buildStatementVsPhysics(snapshot({ energyAnomalies: [thermal(okBaseline)] })),
      "fp-taiwan-strait",
    ).baselines.find((b) => b.id === "energy-thermal");
    expect(with30?.baseline?.status).toBe("ok");

    const collecting = {
      status: "collecting" as const,
      sampleCount: 2,
      minSamples: 7,
      windowDays: 30,
    };
    const withCollecting = rowFor(
      buildStatementVsPhysics(snapshot({ energyAnomalies: [thermal(collecting)] })),
      "fp-taiwan-strait",
    ).baselines.find((b) => b.id === "energy-thermal");
    expect(withCollecting?.baseline).toBeNull();
    expect(withCollecting?.noteKo).toContain("기준선 수집 중 (2/7일)");
    expect(baselineIndicatorText(withCollecting!, "ko")).toBe("기준선 미확보");

    // 14일 창 기준선은 30일 기준선이 아니므로 쓰지 않는다
    const shortWindow = thirtyDayBaseline(120, [20, 22, 24, 21, 23, 22, 25])!;
    const with14 = rowFor(
      buildStatementVsPhysics(
        snapshot({ energyAnomalies: [thermal({ ...shortWindow, windowDays: 14 })] }),
      ),
      "fp-taiwan-strait",
    ).baselines.find((b) => b.id === "energy-thermal");
    expect(with14?.baseline).toBeNull();
    expect(baselineIndicatorText(with14!, "ko")).toBe("기준선 미확보");
  });
});

describe("UKMTO·IODA·AIS 물리 축", () => {
  it("구역 안 UKMTO 사건·IODA 인터넷 차단·AIS 군함(3척 이상)을 활성 물리 축으로 센다", () => {
    const ukmto: UkmtoIncidentPoint[] = [
      {
        id: "u1",
        incidentNumber: 1,
        incidentTypeName: "ATTACK",
        pinColour: null,
        lat: 24.4,
        lng: 119.4,
        region: "Red Sea",
        place: "Taiwan Strait",
        vesselName: null,
        vesselType: null,
        detail: null,
        utcDateOfIncident: "2026-12-21T10:00:00Z",
      } as unknown as UkmtoIncidentPoint,
    ];
    const outage: InternetOutageAlert = {
      id: "ioda-TW-1",
      countryCode: "TW",
      countryName: "Taiwan",
      severity: "warning",
      level: "warning",
      startTime: "2026-12-21T08:00:00Z",
      lastSeenTime: "2026-12-21T12:00:00Z",
      sources: ["bgp"],
      condition: null,
      observedValue: null,
      baselineValue: null,
      url: "https://ioda.inetintel.cc.gatech.edu/",
    };
    const ais = {
      "fp-taiwan-strait": [
        vessel(24.4, 119.5, "military", "PLAN 052D"),
        vessel(24.5, 119.4, "military", "PLAN 054A"),
        vessel(24.6, 119.5, "military", "PLAN 071"),
        vessel(24.7, 119.6, "commercial", "EVER GREEN"),
      ],
    };
    const board = buildStatementVsPhysics(snapshot({ ukmto, internetOutages: [outage], ais, aisStale: {} }));
    const row = rowFor(board, "fp-taiwan-strait");
    const activeIds = row.physicalActive.map((a) => a.id);
    expect(activeIds).toContain("ukmto");
    expect(activeIds).toContain("internet-outage");
    expect(activeIds).toContain("ais-naval");
    expect(row.status).toBe("divergence");
  });

  it("AIS가 음영(0~1척)이면 군함 수를 확인 불가로 둔다", () => {
    const board = buildStatementVsPhysics(
      snapshot({
        ukmto: [],
        internetOutages: [],
        ais: { "fp-taiwan-strait": [vessel(24.4, 119.5, "commercial", "ONE")] },
        aisStale: {},
      }),
    );
    const row = rowFor(board, "fp-taiwan-strait");
    expect(row.physicalUnknown.map((u) => u.id)).toContain("ais-naval");
  });

  it("내륙 화약고(몰도바)에는 AIS 축을 붙이지 않는다", () => {
    const board = buildStatementVsPhysics(
      snapshot({
        officialDocs: [],
        ukmto: [],
        internetOutages: [],
        ais: {},
        aisStale: {},
      }),
    );
    const row = rowFor(board, "fp-moldova");
    expect(row.physicalUnknown.map((u) => u.id)).not.toContain("ais-naval");
  });
});

describe("문구 규칙 — 단정·음모론·매매 표현 금지", () => {
  it("괴리 서술은 「괴리 관측」 수준으로만 쓰고 금지 표현이 없다", () => {
    const blob = JSON.stringify(SVP_LABELS);
    expect(SVP_LABELS.definition.ko).toBe("공개 발표 문구와 동시간대 물리 지표 간 괴리 관측");
    const banned = ["거짓말", "음모", "조작", "숨겼", "속였", "매수", "매도", "추천", "확실", "입증", "증명", "틀림없", "확률"];
    for (const word of banned) expect(blob).not.toContain(word);
  });
});
