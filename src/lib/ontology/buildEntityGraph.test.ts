import { describe, expect, it } from "vitest";
import { buildEntityGraph, type OntologyBuildInput } from "@/lib/ontology/buildEntityGraph";
import { haversineKm } from "@/lib/conflictEvents/geo";

const NOW = Date.UTC(2027, 0, 1, 12, 0, 0);

function input(overrides: Partial<OntologyBuildInput> = {}): OntologyBuildInput {
  return {
    now: NOW,
    countries: [{ name: "Iran", nameLong: "Islamic Republic of Iran", isoA3: "IRN" }],
    infra: [
      {
        id: "choke-hormuz",
        kind: "chokepoint",
        name: "호르무즈 해협",
        lat: 26.58,
        lng: 56.25,
        tier: 1,
        meta: {
          nameEn: "Strait of Hormuz",
          relatedTickers: "Brent · WTI · VIX",
          riskNote: "걸프 원유 수출 관문",
        },
      },
      {
        id: "port-jebel-ali",
        kind: "port",
        name: "Jebel Ali",
        lat: 25.0,
        lng: 55.05,
        tier: 1,
        meta: { nameEn: "Port of Jebel Ali" },
      },
    ],
    breaking: [
      {
        id: "b1",
        title: "Tanker seized near Strait of Hormuz",
        lat: 26.6,
        lng: 56.3,
        at: NOW - 3_600_000,
        source: "liveua",
        detail: "Iranian forces boarded the tanker near Hormuz",
        place: "Hormuz",
      },
    ],
    events: [
      {
        id: "e1",
        title: "Clashes in southern Iran near Hormuz",
        lat: 26.5,
        lng: 56.0,
        country: "Iran",
        actor1Country: "IRN",
        createdAt: new Date(NOW - 20 * 3_600_000).toISOString(),
        severity: 20,
        tensionScore: 70,
        category: "Battles",
        eventTier: "war",
      },
      {
        id: "e2",
        title: "Iran threatens to close Strait of Hormuz after tanker seizure",
        lat: 35.0,
        lng: 51.0,
        country: "Iran",
        createdAt: new Date(NOW - 2 * 3_600_000).toISOString(),
        severity: 8,
        tensionScore: 55,
        category: "Strategic developments",
      },
      {
        id: "e3",
        title: "Air defense drill reported",
        lat: 32.0,
        lng: 53.0,
        country: "Iran",
        createdAt: new Date(NOW - 30 * 3_600_000).toISOString(),
        severity: 3,
        tensionScore: 30,
        category: "Strategic developments",
      },
    ],
    cables: [
      {
        id: "cable-1",
        name: "Falcon submarine cable",
        kind: "submarine-cable",
        points: [
          { lat: 26.6, lng: 56.3 },
          { lat: 26.0, lng: 56.1 },
          { lat: 25.8, lng: 56.0 },
        ],
      },
    ],
    markets: [
      {
        id: "m1",
        question: "Will Iran close the Strait of Hormuz in 2027?",
        probability: 0.34,
        change24h: 0.05,
        topic: "maritime",
        focus: { lat: 26.5, lng: 56.3, labelKo: "호르무즈", labelEn: "Hormuz" },
        subjects: { ko: ["이란"], en: ["Iran"] },
        url: "https://polymarket.com/event/example",
      },
    ],
    marketLinks: new Map([
      ["b1", { marketId: "m1", matched: ["hormuz"], probability: 0.34 }],
    ]),
    tickers: new Map([
      ["BZ=F", 1.8],
      ["CL=F", null],
    ]),
    ...overrides,
  };
}

describe("buildEntityGraph — 실제 데이터만 결정론적으로 연결", () => {
  it("사건·속보·인프라·케이블·예측시장·티커를 모두 노드로 만든다", () => {
    const g = buildEntityGraph(input());
    expect(g.counts).toEqual({ event: 3, breaking: 1, convergence: 0, infra: 2, cable: 1, market: 1, ticker: 3 });
    const ids = g.nodes.map((n) => n.id);
    for (const id of [
      "event:e1",
      "breaking:b1",
      "infra:choke-hormuz",
      "cable:cable-1",
      "market:m1",
      "ticker:BZ=F",
    ]) {
      expect(ids).toContain(id);
    }
    // 티커는 좌표가 없다
    const ticker = g.nodes.find((n) => n.id === "ticker:BZ=F")!;
    expect(ticker.lat).toBeUndefined();
    expect(ticker.summary).toContain("+1.80%");
    const noQuote = g.nodes.find((n) => n.id === "ticker:CL=F")!;
    expect(noQuote.summary).toContain("시세 스냅샷 없음");
  });

  it("좌표 근접은 실제 haversine 거리로 근거를 남긴다(지어낸 수치 없음)", () => {
    const g = buildEntityGraph(input());
    const edge = g.edges.find((e) => e.id === "e:breaking:b1|infra:choke-hormuz");
    expect(edge).toBeTruthy();
    expect(edge!.kind).toBe("proximity");
    const km = Math.round(
      haversineKm({ lat: 26.6, lng: 56.3 }, { lat: 26.58, lng: 56.25 }),
    );
    expect(edge!.distanceKm).toBe(km);
    expect(edge!.evidence).toContain(`${km}km`);
    expect(edge!.evidenceShort).toBe(`근접 ${km}km`);
  });

  it("공통 키워드·국가 코드·예측시장·티커·케이블 연결이 규칙대로 생긴다", () => {
    const g = buildEntityGraph(input());
    const kinds = new Set(g.edges.map((e) => e.kind));
    expect(kinds.has("keyword")).toBe(true);
    expect(kinds.has("country")).toBe(true);
    expect(kinds.has("market")).toBe(true);
    expect(kinds.has("ticker")).toBe(true);
    expect(kinds.has("cable")).toBe(true);

    // 호르무즈·유조선 공통어로 속보와 서울 이벤트(멀리 떨어진)가 이어진다
    const kw = g.edges.find((e) => e.id === "e:breaking:b1|event:e2");
    expect(kw?.kind).toBe("keyword");
    expect(kw?.evidence).toContain("공통어");

    // 나라 이름( Iran )은 countries 별칭표로 ISO3 코드가 된다
    const country = g.edges.find((e) => e.kind === "country" && e.evidence.includes("IRN"));
    expect(country).toBeTruthy();

    // 수신함 속보 ↔ 예측시장 실제 연결(확률 34%)
    const market = g.edges.find((e) => e.id === "e:breaking:b1|market:m1");
    expect(market?.kind).toBe("market");
    expect(market?.evidence).toContain("34%");
    expect(market?.evidence).toContain("hormuz");

    // 초크포인트 relatedTickers → 야후 심볼
    const ticker = g.edges.find((e) => e.id === "e:infra:choke-hormuz|ticker:BZ=F");
    expect(ticker?.kind).toBe("ticker");
    expect(ticker?.evidence).toContain("relatedTickers");
    expect(ticker?.evidence).toContain("+1.80%");

    // 케이블 경로에서 가까운 인프라
    const cable = g.edges.find((e) => e.id?.startsWith("e:cable:cable-1|infra:"));
    expect(cable?.kind).toBe("cable");
    expect(cable?.distanceKm).not.toBeNull();
  });

  it("같은 입력이면 언제나 같은 그래프(결정론적 정렬)", () => {
    const a = buildEntityGraph(input());
    const b = buildEntityGraph(input());
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const nodeIds = a.nodes.map((n) => n.id);
    expect([...nodeIds].sort()).toEqual(nodeIds);
  });

  it("타임라인용 at — 엣지는 양 끝 중 늦은 시각, 시각 없는 인프라는 null", () => {
    const g = buildEntityGraph(input());
    const breaking = g.nodes.find((n) => n.id === "breaking:b1")!;
    expect(breaking.at).toBe(NOW - 3_600_000);
    const infra = g.nodes.find((n) => n.id === "infra:choke-hormuz")!;
    expect(infra.at).toBeNull();
    const proximity = g.edges.find((e) => e.id === "e:breaking:b1|infra:choke-hormuz")!;
    expect(proximity.at).toBe(NOW - 3_600_000);
  });

  it("입력 상한(limits)을 지키고 좌표 없는 항목은 버린다", () => {
    const g = buildEntityGraph(
      input({
        limits: { events: 1, infra: 1, breaking: 0 },
        breaking: [
          { id: "nan", title: "No location", lat: Number.NaN, lng: 0, at: NOW },
          ...input().breaking!,
        ],
      }),
    );
    expect(g.counts.event).toBe(1);
    expect(g.counts.infra).toBe(1);
    expect(g.counts.breaking).toBe(0);
    expect(g.nodes.some((n) => n.id === "breaking:nan")).toBe(false);
  });
});
