import { describe, expect, it } from "vitest";
import {
  bgpHeadline,
  euGasHeadline,
  mobileOfficialRecordsOrder,
  powerGridAlertCount,
  powerGridHeadline,
  selectMobileCapexSignals,
  signedPctPt,
} from "@/lib/mobileApp/signalStrip";
import type { StackItem } from "@/lib/incidentStack/build";
import type { EuGasStoragePayload } from "@/lib/euGasStorage";
import type { PowerGridPayload } from "@/lib/powerGrid";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { OfficialRecord } from "@/lib/officialRecords";

function gasPayload(over: Partial<EuGasStoragePayload> = {}): EuGasStoragePayload {
  return {
    ok: true,
    available: true,
    fetchedAt: "2026-12-19T03:00:00.000Z",
    gasDay: "2026-12-18",
    eu: {
      ok: true,
      gasDay: "2026-12-18",
      fillPct: 72.43,
      fillChangePctPt: 0.34,
      previousGasDay: "2026-12-17",
      previousFillPct: 72.09,
      gasInStorageTwh: 800.1,
      workingGasVolumeTwh: 1104.9,
      injectionGwhD: 100,
      withdrawalGwhD: 50,
      netWithdrawalGwhD: -50,
      status: "E",
      updatedAt: null,
    },
    countries: [],
    notes: [],
    ...over,
  } as EuGasStoragePayload;
}

function powerMarket(
  id: "uk" | "de",
  price: number,
  alerts: PowerGridPayload["markets"][number]["alerts"] = [],
): PowerGridPayload["markets"][number] {
  return {
    id,
    nameKo: id === "uk" ? "영국" : "독일",
    nameEn: id === "uk" ? "UK" : "Germany",
    currency: id === "uk" ? "GBP" : "EUR",
    price,
    unit: id === "uk" ? "£/MWh" : "€/MWh",
    observedAt: "2026-12-19T02:00:00.000Z",
    periodLabel: "",
    change24h: 1,
    change24hPct: 1.2,
    high24h: null,
    low24h: null,
    alerts,
    sourceName: "",
    sourceUrl: "",
    attribution: "",
  };
}

function powerPayload(markets: PowerGridPayload["markets"]): PowerGridPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-19T03:00:00.000Z",
    thresholds: { ukSpikeGbp: 150, deSpikeEur: 150, change24hPct: 20 },
    markets,
    failures: [],
  };
}

function bgpPayload(alertCount: number, countries: Array<{ code: string; nameKo: string; nameEn: string; alerts: string[] }>): BgpRoutingPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-19T03:00:00.000Z",
    countries: countries.map((c) => ({
      code: c.code,
      nameKo: c.nameKo,
      nameEn: c.nameEn,
      lat: 0,
      lng: 0,
      observedAt: "2026-12-19T02:00:00.000Z",
      stepHours: 1,
      v4: 100,
      v6: 10,
      asns: 5,
      v4Step: null,
      asnsStep: null,
      v4Change24h: null,
      v6Change24h: null,
      asnsChange24h: null,
      alerts: c.alerts as BgpRoutingPayload["countries"][number]["alerts"],
      sourceUrl: "",
    })),
    failures: [],
    alertCount,
    thresholds: {} as BgpRoutingPayload["thresholds"],
    sourceUrl: "",
    attribution: "",
    commercialNote: "",
  } as BgpRoutingPayload;
}

function item(over: Partial<StackItem> = {}): StackItem {
  return {
    id: "s1",
    source: "rss",
    at: Date.parse("2026-12-19T02:00:00Z"),
    title: "",
    place: "",
    lat: 0,
    lng: 0,
    sea: null,
    ...over,
  };
}

describe("폰 핵심 신호 — 한 줄 요약", () => {
  it("EU 가스 저장고: 충전율과 하루 변화를 원문 기관 이름 없이 숫자만 적는다", () => {
    expect(euGasHeadline(gasPayload())).toBe("EU 72.4% (+0.3%p)");
    expect(euGasHeadline(gasPayload({ ok: false }))).toBeNull();
    expect(euGasHeadline(null)).toBeNull();
  });

  it("변화가 거의 없으면 0.0%p로 적는다", () => {
    expect(signedPctPt(0.01)).toBe("0.0%p");
    expect(signedPctPt(-0.24)).toBe("-0.2%p");
    expect(signedPctPt(null)).toBe("");
  });

  it("영국·독일 도매가: 받은 시장만 한 줄로, 경보 시장 수를 센다", () => {
    const payload = powerPayload([
      powerMarket("uk", 92.1),
      powerMarket("de", 104.2, ["spike"]),
    ]);
    expect(powerGridHeadline(payload, false)).toBe("영국 £92.10/MWh · 독일 €104.20/MWh");
    expect(powerGridHeadline(payload, true)).toBe("UK £92.10/MWh · Germany €104.20/MWh");
    expect(powerGridAlertCount(payload)).toBe(1);
    expect(powerGridHeadline(powerPayload([]), false)).toBeNull();
  });

  it("BGP: 경보가 있으면 건수와 국가를, 없으면 기준 초과 없음으로 적는다", () => {
    const alerted = bgpPayload(3, [
      { code: "UA", nameKo: "우크라이나", nameEn: "Ukraine", alerts: ["prefix-drop", "asn-change"] },
      { code: "TW", nameKo: "대만", nameEn: "Taiwan", alerts: ["prefix-drop"] },
    ]);
    expect(bgpHeadline(alerted, false)).toBe("경보 3건 · 우크라이나 2, 대만 1");
    const calm = bgpPayload(0, [{ code: "UA", nameKo: "우크라이나", nameEn: "Ukraine", alerts: [] }]);
    expect(bgpHeadline(calm, false)).toBe("최근 48시간, 기준을 넘은 변화 없음");
    expect(bgpHeadline(null, false)).toBeNull();
  });
});

describe("국책·데이터센터 투자 고르기", () => {
  it("확정된 대형 투자만 최신순으로 고른다 — 전망·루머는 뺀다", () => {
    const items = [
      item({ id: "old", at: 1, title: "미 상무부, TSMC 애리조나 팹에 66억달러 반도체 보조금 지급 확정" }),
      item({ id: "new", at: 3, title: "Microsoft breaks ground on $10 billion AI data center in Wisconsin" }),
      item({ id: "rumor", at: 4, title: "반도체 공장 투자 검토 중" }),
    ];
    const picked = selectMobileCapexSignals(items, true, 2);
    expect(picked.map((p) => p.id)).toEqual(["new", "old"]);
    expect(picked[0].kind).toBe("data_center");
    expect(picked[0].kindLabel).toBe("Data center · AI");
    expect(picked[0].referenceTickers).toContain("NVDA");
    expect(picked[0].referenceTickers).toContain("VRT");
    expect(picked[0].referenceTickers).toContain("BABA");
    expect(picked[1].kind).toBe("semiconductor");
    expect(picked[1].referenceTickers).toContain("TSM");
    expect(picked[1].referenceTickers).toContain("0981.HK");
    // 반도체 — 제목의 애리조나가 거점을 정한다
    expect(picked[1].focusName).toContain("Arizona");
    expect(picked[0].focusName).toContain("Ashburn");
  });

  it("국책 투자가 없으면 빈 목록", () => {
    expect(selectMobileCapexSignals([item({ title: "회의가 열렸다" })], false)).toEqual([]);
  });
});

describe("1차 공식 원문 A4 순서", () => {
  const rec = (over: Partial<OfficialRecord>): OfficialRecord =>
    ({
      id: "r",
      docNumber: "D",
      agency: "",
      source: "Federal Register",
      sourceId: "federal-register",
      publishedAt: "2026-12-18T00:00:00Z",
      tier: 1,
      importanceTier: 1,
      title: "t",
      summary: "",
      excerpt: "",
      sourceUrl: "https://example.org",
      countries: [],
      matchedKeywords: [],
      ...over,
    }) as OfficialRecord;

  it("BIS 수출통제 → 급한 항목 → 국방부 조달·UN·IAEA → 일반 관보 순, 2등급은 뺀다", () => {
    const ordered = mobileOfficialRecordsOrder([
      rec({ id: "fr", publishedAt: "2026-12-19T00:00:00Z" }),
      rec({ id: "iaea", sourceId: "iaea", publishedAt: "2026-12-18T00:00:00Z" }),
      rec({ id: "urgent", sourceId: "dod-contracts", urgent: true, publishedAt: "2026-12-17T00:00:00Z" }),
      rec({ id: "bis", sourceId: "federal-register", bisExportControl: { matched: true } as OfficialRecord["bisExportControl"], publishedAt: "2026-12-16T00:00:00Z" }),
      rec({ id: "tier2", tier: 2, importanceTier: 2 }),
    ]);
    expect(ordered.map((r) => r.id)).toEqual(["bis", "urgent", "iaea", "fr"]);
  });
});
