import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MobileSignalStripView,
  type MobileSignalStripViewProps,
} from "@/components/mobile/MobileSignalStrip";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { EuGasStoragePayload } from "@/lib/euGasStorage";
import type { PowerGridPayload } from "@/lib/powerGrid";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { MobileCapexSignal } from "@/lib/mobileApp/signalStrip";

const record: OfficialRecord = {
  id: "unsc:1",
  docNumber: "S/2026/1",
  agency: "UN Security Council",
  source: "UN Security Council",
  sourceId: "unsc",
  publishedAt: "2026-12-19T00:00:00.000Z",
  tier: 1,
  importanceTier: 1,
  title: "Statement on the Strait of Hormuz",
  summary: "",
  excerpt: "",
  sourceUrl: "https://example.org/unsc",
  countries: ["IR"],
  matchedKeywords: ["hormuz"],
};

const gasOk = {
  kind: "ok" as const,
  payload: {
    ok: true,
    available: true,
    eu: { ok: true, fillPct: 72.43, fillChangePctPt: 0.34 },
    countries: [],
  } as unknown as EuGasStoragePayload,
};
const powerOk = {
  kind: "ok" as const,
  payload: {
    ok: true,
    markets: [
      { id: "uk", currency: "GBP", unit: "£/MWh", price: 92.1, alerts: [] },
      { id: "de", currency: "EUR", unit: "€/MWh", price: 104.2, alerts: ["spike"] },
    ],
  } as unknown as PowerGridPayload,
};
const bgpOk = {
  kind: "ok" as const,
  payload: {
    ok: true,
    alertCount: 2,
    countries: [
      { code: "UA", nameKo: "우크라이나", nameEn: "Ukraine", alerts: ["prefix-drop", "asn-change"] },
    ],
  } as unknown as BgpRoutingPayload,
};

const capex: MobileCapexSignal = {
  id: "capex-1",
  title: "Microsoft breaks ground on $10 billion AI data center in Wisconsin",
  kind: "data_center",
  kindLabel: "데이터센터·AI",
  scale: true,
  at: Date.now(),
  referenceTickers: ["NVDA", "VRT", "ETN", "PWR", "BABA"],
  focusName: "북버지니아 데이터센터 허브 (애시번)",
};

function view(over: Partial<MobileSignalStripViewProps> = {}): string {
  return renderToStaticMarkup(
    createElement(MobileSignalStripView, {
      en: false,
      tier1: [record],
      gas: gasOk,
      power: powerOk,
      bgp: bgpOk,
      capex: [capex],
      onOpenA4: () => {},
      onOpenSheet: () => {},
      onOpenCase: () => {},
      ...over,
    }),
  );
}

describe("폰 「핵심 신호」 줄", () => {
  it("공식 원문 A4·에너지/전력/가스·BGP·공시·싱크탱크·국책 투자를 한 줄씩 그린다", () => {
    const html = view();
    expect(html).toContain('data-mobile-signal="official-a4"');
    expect(html).toContain("1차 공식 원문 · A4 한글 번역");
    expect(html).toContain("Statement on the Strait of Hormuz");
    expect(html).toContain('data-mobile-signal="energy"');
    expect(html).toContain("에너지·전력·가스");
    expect(html).toContain("EU 72.4% (+0.3%p)");
    expect(html).toContain("영국 £92.10/MWh · 독일 €104.20/MWh");
    expect(html).toContain('data-mobile-signal-alert="power"');
    expect(html).toContain("경보 1");
    expect(html).toContain('data-mobile-signal="bgp"');
    expect(html).toContain("경보 2건 · 우크라이나 2");
    expect(html).toContain('data-mobile-signal="filings"');
    expect(html).toContain("긴급공시·무기수출");
    expect(html).toContain("미 상장사 긴급공시 · 미 해외 무기수출 공고");
    expect(html).toContain('data-mobile-signal="thinktank"');
    expect(html).toContain('data-mobile-signal="capex"');
    expect(html).toContain('data-mobile-capex-kind="data_center"');
    expect(html).toContain("국책 투자 · 데이터센터·AI");
    expect(html).toContain("동일 산업군 참고 상장사 · 투자 권유 아님");
    expect(html).toContain("엔비디아(NVDA)");
    expect(html).toContain("알리바바(BABA)");
    expect(html).toContain("대표 거점");
    expect(html).toContain("북버지니아 데이터센터 허브 (애시번)");
  });

  it("자료가 없는 갈래는 줄을 그리지 않는다 — 0으로 채우지 않는다", () => {
    const html = view({ tier1: [], gas: { kind: "error" }, power: { kind: "error" }, bgp: { kind: "error" }, capex: [] });
    expect(html).toContain('data-mobile-signal="filings"');
    expect(html).toContain('data-mobile-signal="thinktank"');
    expect(html).not.toContain('data-mobile-signal="official-a4"');
    expect(html).not.toContain('data-mobile-signal="energy"');
    expect(html).not.toContain('data-mobile-signal="bgp"');
    expect(html).not.toContain('data-mobile-signal="capex"');
  });

  it("영어 화면에는 한국어가 새지 않는다", () => {
    const html = view({
      en: true,
      capex: [
        {
          ...capex,
          kindLabel: "Data center · AI",
          referenceTickers: ["NVDA", "VRT", "ETN", "PWR", "BABA"],
          focusName: "Northern Virginia data center hub (Ashburn)",
        },
      ],
    });
    expect(html).toContain("Primary official records · A4");
    expect(html).toContain("Energy · power · gas");
    expect(html).toContain("Filings · Arms sales");
    expect(html).toContain("US corporate filings · US arms sales notices");
    expect(html).toContain("Think tank analysis");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
