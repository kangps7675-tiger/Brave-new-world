import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { PowerGridPayload } from "@/lib/powerGrid";
import type { CentralBankItem } from "@/lib/centralBankFeed";
import type { SecFilingItem } from "@/lib/secFilings";
import type { DscaFmsItem } from "@/lib/dscaFms";
import type { EuGasStoragePayload } from "@/lib/euGasStorage";
import {
  NON_COORD_SNAPSHOT_WINDOW_DAYS,
  nonCoordCountryIso2s,
  nonCoordPrimarySignals,
  needsNonCoordSignalSources,
} from "@/lib/dossier/nonCoordEvidence";

const T0 = Date.parse("2026-12-06T12:00:00Z");
const DAY = 86_400_000;

function item(patch: Partial<StackItem> = {}): StackItem {
  return {
    id: "rss:noncoord-1",
    source: "rss",
    at: T0,
    title: "이란, 사이버 공격으로 통신망 장애",
    place: "",
    lat: NaN,
    lng: NaN,
    sea: null,
    ...patch,
  };
}

function bgpCountry(patch: Record<string, unknown> = {}) {
  return {
    code: "IR" as const,
    nameKo: "이란",
    nameEn: "Iran",
    lat: 35.7,
    lng: 51.4,
    observedAt: new Date(T0).toISOString(),
    stepHours: 1,
    v4: 9000,
    v6: 500,
    asns: 900,
    v4Step: { delta: -300, pct: -3.2 },
    asnsStep: null,
    v4Change24h: null,
    v6Change24h: null,
    asnsChange24h: null,
    alerts: ["prefix-drop" as const],
    sourceUrl: "https://stat.ripe.net/data/country-resource-stats/data.json?resource=IR&resolution=1h",
    ...patch,
  };
}

function bgpPayload(countries = [bgpCountry()]): BgpRoutingPayload {
  return {
    ok: true,
    fetchedAt: new Date(T0).toISOString(),
    countries,
    failures: [],
    alertCount: countries.reduce((n, c) => n + c.alerts.length, 0),
    thresholds: {} as BgpRoutingPayload["thresholds"],
    sourceUrl: "https://stat.ripe.net/",
    attribution: "RIPE NCC (RIPEstat)",
    commercialNote: "",
  };
}

function powerPayload(): PowerGridPayload {
  return {
    ok: true,
    fetchedAt: new Date(T0).toISOString(),
    thresholds: { ukSpikeGbp: 150, deSpikeEur: 150, change24hPct: 20 },
    markets: [
      {
        id: "de",
        nameKo: "독일",
        nameEn: "Germany",
        currency: "EUR",
        price: 185.5,
        unit: "€/MWh",
        observedAt: new Date(T0).toISOString(),
        periodLabel: "Hour 12",
        change24h: 40,
        change24hPct: 27.5,
        high24h: 185.5,
        low24h: 120,
        alerts: ["spike"],
        sourceName: "SMARD",
        sourceUrl: "https://www.smard.de/home/marktdaten",
        attribution: "Bundesnetzagentur | SMARD.de · CC BY 4.0",
      },
    ],
    failures: [],
  };
}

function cbItem(patch: Partial<CentralBankItem> = {}): CentralBankItem {
  return {
    id: "fed-1",
    bank: "FED",
    bankName: "Federal Reserve",
    title: "Federal Reserve issues FOMC statement",
    summary: "",
    publishedAt: "2026-12-05T19:00:00Z",
    tier: "high",
    keywords: ["rate-decision", "fomc"],
    sourceUrl: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261205a.htm",
    lat: 38.8921,
    lng: -77.044,
    ...patch,
  };
}

function secFiling(patch: Partial<SecFilingItem> = {}): SecFilingItem {
  return {
    id: "0000936468-26-000001",
    ticker: "LMT",
    company: "Lockheed Martin",
    sector: "defense",
    form: "8-K",
    filingDate: "2026-12-05",
    reportDate: "2026-12-04",
    acceptanceDateTime: "2026-12-05T10:00:00.000Z",
    accessionNumber: "0000936468-26-000001",
    items: ["1.01", "9.01"],
    primaryDocument: "lmt-8k.htm",
    documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/000093646826000001/lmt-8k.htm",
    filingIndexUrl: "https://www.sec.gov/Archives/edgar/data/936468/000093646826000001/",
    ...patch,
  };
}

function dscaItem(patch: Partial<DscaFmsItem> = {}): DscaFmsItem {
  return {
    id: "2026-12345",
    documentNumber: "2026-12345",
    transmittalNo: "26-103",
    kind: "proposed",
    purchaser: "Government of Australia",
    country: "Australia",
    title: "Australia--Tomahawk Capability Development",
    system: "Tomahawk Capability Development",
    valueUsd: 300_000_000,
    valueText: "$300 million",
    congressNotified: "December 4, 2026",
    summary: "",
    publishedDate: "2026-12-05",
    sourceUrl: "https://www.federalregister.gov/documents/2026/12/05/2026-12345/arms-sales-notification",
    ...patch,
  };
}

function euGasPayload(): EuGasStoragePayload {
  const snap = {
    ok: true,
    gasDay: "2026-12-05",
    fillPct: 62.4,
    fillChangePctPt: -0.3,
    previousGasDay: "2026-12-04",
    previousFillPct: 62.7,
    gasInStorageTwh: 700,
    workingGasVolumeTwh: 1100,
    injectionGwhD: 100,
    withdrawalGwhD: 900,
    netWithdrawalGwhD: 800,
    status: "C" as const,
    updatedAt: "2026-12-06T06:00:00Z",
  };
  return {
    ok: true,
    available: true,
    fetchedAt: new Date(T0).toISOString(),
    gasDay: "2026-12-05",
    eu: snap,
    countries: [{ code: "DE", nameKo: "독일", nameEn: "Germany", ...snap }],
    notes: [],
  };
}

describe("비좌표 1차 신호 — 나라·사안·시간창이 모두 맞을 때만", () => {
  it("좌표 없는 한국어 사이버 단신은 같은 나라 BGP 경보가 시간창 안에 있을 때 연결된다", () => {
    const rows = nonCoordPrimarySignals({
      item: item(),
      en: false,
      bgpRouting: bgpPayload(),
    });
    expect(rows.map((r) => r.id)).toEqual(["nc:bgp:IR"]);
    expect(rows[0].title).toContain("이란");
    expect(rows[0].title).toContain("프리픽스 감소");
    expect(rows[0].kindLabel).toContain("BGP");
    expect(rows[0].note).toContain("직접 인과는 미확인");
    expect(rows[0].href).toContain("stat.ripe.net");
  });

  it("시간창 밖이거나 글이 다른 나라를 말하거나 좌표가 있으면 BGP는 붙지 않는다", () => {
    const old = bgpPayload([
      bgpCountry({ observedAt: new Date(T0 - (NON_COORD_SNAPSHOT_WINDOW_DAYS + 1) * DAY).toISOString() }),
    ]);
    expect(nonCoordPrimarySignals({ item: item(), en: false, bgpRouting: old })).toEqual([]);
    expect(
      nonCoordPrimarySignals({ item: item({ title: "러시아, 사이버 공격으로 통신망 장애" }), en: false, bgpRouting: bgpPayload() }),
    ).toEqual([]);
    expect(
      nonCoordPrimarySignals({ item: item({ lat: 35.7, lng: 51.4 }), en: false, bgpRouting: bgpPayload() }),
    ).toEqual([]);
  });

  it("한국어 거시 단신은 중앙은행 발표와 핵심어가 맞을 때만 연결된다", () => {
    const rows = nonCoordPrimarySignals({
      item: item({ title: "연준, 기준금리 25bp 인하" }),
      en: false,
      centralBank: [cbItem()],
    });
    expect(rows.map((r) => r.id)).toEqual(["nc:cb:fed-1"]);
    expect(rows[0].title).toContain("발표");
    expect(rows[0].note).toContain("직접 인과는 미확인");

    // 다른 중앙은행
    const ecb = cbItem({ id: "ecb-1", bank: "ECB", bankName: "European Central Bank", title: "ECB rate decision" });
    expect(
      nonCoordPrimarySignals({ item: item({ title: "연준, 기준금리 동결" }), en: false, centralBank: [ecb] }),
    ).toEqual([]);
    // 사안 핵심어가 다름(고용 지표 vs 금리 결정)
    expect(
      nonCoordPrimarySignals({ item: item({ title: "연준, 고용 지표 호조" }), en: false, centralBank: [cbItem()] }),
    ).toEqual([]);
    // 30일 창 밖
    const old = cbItem({ publishedAt: "2026-10-01T19:00:00Z" });
    expect(
      nonCoordPrimarySignals({ item: item({ title: "연준, 기준금리 동결" }), en: false, centralBank: [old] }),
    ).toEqual([]);
  });

  it("독일 전력·가스와 미국 방산 공시, 호주 무기수출 공고가 사안·나라·시간창이 맞으면 붙는다", () => {
    const power = nonCoordPrimarySignals({
      item: item({ title: "독일 전력 도매가 급등" }),
      en: false,
      powerGrid: powerPayload(),
    });
    expect(power.map((r) => r.id)).toEqual(["nc:power:de"]);
    expect(power[0].title).toContain("스파이크");

    const gas = nonCoordPrimarySignals({
      item: item({ title: "독일 가스 저장고 충전율 하락" }),
      en: false,
      euGas: euGasPayload(),
    });
    expect(gas.map((r) => r.id)).toEqual(["nc:gas:DE"]);
    expect(gas[0].title).toContain("62.4%");

    const dsca = nonCoordPrimarySignals({
      item: item({ title: "호주, 토마호크 미사일 구매" }),
      en: false,
      dscaFms: [dscaItem()],
    });
    expect(dsca.map((r) => r.id)).toEqual(["nc:dsca:2026-12345"]);
    expect(dsca[0].title).toContain("Tomahawk");

    const sec = nonCoordPrimarySignals({
      item: item({ title: "미국 방산업체, 미사일 계약 공시" }),
      en: false,
      secFilings: [secFiling()],
    });
    expect(sec.map((r) => r.id)).toEqual(["nc:sec:0000936468-26-000001"]);
    expect(sec[0].title).toContain("Lockheed Martin");
    // 시리아 사건에 미국 방산 공시는 붙지 않는다
    expect(
      nonCoordPrimarySignals({
        item: item({ title: "시리아 방산업체, 미사일 계약" }),
        en: false,
        secFilings: [secFiling()],
      }),
    ).toEqual([]);
  });

  it("사건 글이 가리킨 나라 코드를 읽는다 — 한국어 이름과 대문자 US", () => {
    expect(nonCoordCountryIso2s("미국, 이란 석유 제재")).toEqual(expect.arrayContaining(["US", "IR"]));
    expect(nonCoordCountryIso2s("인도네시아와 일본이 자카르타에서 회담")).not.toContain("IN");
    expect(nonCoordCountryIso2s("US adds Chinese firms to entity list")).toEqual(expect.arrayContaining(["US", "CN"]));
    expect(nonCoordCountryIso2s("제주 시내 버스 노선 변경")).toEqual([]);
  });

  it("센서를 읽을 만한 사안인지 가른다", () => {
    expect(needsNonCoordSignalSources("미국, 이란 석유 제재")).toBe(true);
    expect(needsNonCoordSignalSources("이란, 사이버 공격으로 통신망 장애")).toBe(true);
    expect(needsNonCoordSignalSources("연준, 기준금리 동결")).toBe(true);
    expect(needsNonCoordSignalSources("제주 시내 버스 노선이 새로 바뀌었다")).toBe(false);
  });
});

describe("EASA 분쟁지역 공지", () => {
  const notice = {
    number: "CZIB-2026-10",
    subject: "Airspace of Cuba",
    countries: ["CU"],
    countryNames: ["Cuba"],
    airspace: "All altitudes/flight levels in the airspace of FIR Habana (MUFH).",
    issuedOn: "2026-12-28",
    validUntil: "2027-01-04",
    revision: null,
    url: "https://www.easa.europa.eu/en/domains/air-operations/czibs/czib-2026-10",
  };
  const payload = (items = [notice]) => ({
    ok: true,
    fetchedAt: new Date(T0).toISOString(),
    items,
    sourceUrl: "https://www.easa.europa.eu/en/domains/air-operations/czibs",
  });
  const cubaAt = Date.parse("2026-12-28T15:00:00Z");
  const cuba = (patch: Partial<StackItem> = {}) =>
    item({ at: cubaAt, title: "US strikes military targets in Cuba, airspace warning issued", ...patch });

  it("나라가 글에 나오고 군사·공역 사안이면 공지를 근거 줄로 올린다", () => {
    const rows = nonCoordPrimarySignals({ item: cuba(), en: true, easaCzib: payload() });
    const row = rows.find((r) => r.id === "nc:easa:CZIB-2026-10");
    expect(row).toBeTruthy();
    expect(row!.issuer).toBe("EASA");
    expect(row!.href).toBe(notice.url);
    expect(row!.note).toContain("not a closure");
    expect(row!.note).toContain("No causal link confirmed");
  });

  it("한국어 줄은 폐쇄가 아니라 위험 경고라고 적고 인과 미확인을 밝힌다", () => {
    const rows = nonCoordPrimarySignals({
      item: cuba({ title: "미국, 쿠바 군사 표적 공습" }),
      en: false,
      easaCzib: payload(),
    });
    const row = rows.find((r) => r.id.startsWith("nc:easa:"))!;
    expect(row.note).toContain("공역 폐쇄가 아닙니다");
    expect(row.note).toContain("직접 인과는 미확인");
  });

  it("다른 나라 공지·사안이 안 맞는 글·만료된 공지는 붙이지 않는다", () => {
    const other = { ...notice, countries: ["IR"], countryNames: ["Iran"], number: "X-1" };
    expect(
      nonCoordPrimarySignals({ item: cuba(), en: true, easaCzib: payload([other]) }).some((r) => r.id.startsWith("nc:easa:")),
    ).toBe(false);
    expect(
      nonCoordPrimarySignals({
        item: cuba({ title: "Cuba to host sugar trade fair" }),
        en: true,
        easaCzib: payload(),
      }).some((r) => r.id.startsWith("nc:easa:")),
    ).toBe(false);
    const expired = { ...notice, validUntil: "2026-12-20" };
    expect(
      nonCoordPrimarySignals({ item: cuba(), en: true, easaCzib: payload([expired]) }).some((r) => r.id.startsWith("nc:easa:")),
    ).toBe(false);
  });

  it("사건보다 7일 넘게 뒤에 낸 공지는 붙이지 않고, 뒤에 낸 공지에는 그렇다고 적는다", () => {
    const late = { ...notice, issuedOn: "2027-01-10" };
    expect(
      nonCoordPrimarySignals({ item: cuba(), en: true, easaCzib: payload([late]) }).some((r) => r.id.startsWith("nc:easa:")),
    ).toBe(false);
    const soon = { ...notice, issuedOn: "2026-12-30" };
    const row = nonCoordPrimarySignals({ item: cuba(), en: true, easaCzib: payload([soon]) }).find((r) =>
      r.id.startsWith("nc:easa:"),
    )!;
    expect(row.note).toContain("issued after the event");
  });

  it("좌표가 있는 사건과 ok:false 자료에는 붙이지 않는다", () => {
    expect(nonCoordPrimarySignals({ item: cuba({ lat: 23.1, lng: -82.4 }), en: true, easaCzib: payload() })).toEqual([]);
    expect(
      nonCoordPrimarySignals({
        item: cuba(),
        en: true,
        easaCzib: { ...payload(), ok: false, items: [] },
      }).some((r) => r.id.startsWith("nc:easa:")),
    ).toBe(false);
  });

  it("공역·군사 사안이면 센서 읽기 관문이 열린다", () => {
    expect(needsNonCoordSignalSources("US strikes military targets in Cuba")).toBe(true);
    expect(needsNonCoordSignalSources("Cuba to host sugar trade fair")).toBe(false);
  });
});

describe("공역 폐쇄 보도 근거", () => {
  const at = Date.parse("2026-12-28T15:00:00Z");
  const hit = (patch: Record<string, unknown> = {}) => ({
    kind: "closed" as const,
    countries: ["QA"],
    phrase: "closes airspace",
    id: "rss:closure-1",
    title: "Qatar closes airspace after missile attack",
    source: "Reuters",
    link: "https://example.com/qatar",
    at: at + 2 * 3_600_000,
    ...patch,
  });
  const ev = (patch: Partial<StackItem> = {}) =>
    item({ id: "rss:own", at, title: "Missile attack on Qatar base, flights diverted", ...patch });

  it("사건 글이 그 나라를 부르고 24시간 안 보도가 있으면 «보도» 근거로 올린다", () => {
    const rows = nonCoordPrimarySignals({ item: ev(), en: true, airspaceClosures: [hit()] });
    const row = rows.find((r) => r.id === "nc:closure:QA:closed");
    expect(row).toBeTruthy();
    expect(row!.href).toBe("https://example.com/qatar");
    expect(row!.note).toContain("not a NOTAM");
  });

  it("한국어 줄은 NOTAM 확인이 아니라고 밝힌다", () => {
    const rows = nonCoordPrimarySignals({ item: ev({ title: "카타르 기지 미사일 공격" }), en: false, airspaceClosures: [hit()] });
    expect(rows.find((r) => r.id.startsWith("nc:closure:"))!.note).toContain("NOTAM 확인이 아니며");
  });

  it("다른 나라·하루 넘게 벌어진 보도·사건 자신의 기사는 붙이지 않는다", () => {
    const has = (closures: unknown[]) =>
      nonCoordPrimarySignals({ item: ev(), en: true, airspaceClosures: closures as never }).some((r) =>
        r.id.startsWith("nc:closure:"),
      );
    expect(has([hit({ countries: ["IR"] })])).toBe(false);
    expect(has([hit({ at: at + 3 * 86_400_000 })])).toBe(false);
    expect(has([hit({ id: "rss:own" })])).toBe(false);
  });

  it("러시아는 RU로 읽는다(옛 코드 SU로 새지 않는다)", () => {
    expect(nonCoordCountryIso2s("Russia bans EU airlines")).toContain("RU");
    expect(nonCoordCountryIso2s("Russia bans EU airlines")).not.toContain("SU");
  });
});
