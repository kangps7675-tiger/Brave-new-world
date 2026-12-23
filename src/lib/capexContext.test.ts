import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CAPEX_FOCUS_RULES,
  CAPEX_KIND_FOCUS,
  CAPEX_KIND_TICKERS,
  CAPEX_REFERENCE_LABEL,
  CAPEX_REFERENCE_NOTE,
  capexContextFor,
  capexFocusFor,
  capexReferenceSymbols,
} from "@/lib/capexContext";
import { GROUND_FACILITIES } from "@/data/groundFacilities";
import { STOCK_TICKER_SYMBOLS, TICKER_DISPLAY_NAMES } from "@/lib/stockTickers";
import type { StrategicInvestmentKind } from "@/lib/strategicInvestmentFlash";

const KINDS: StrategicInvestmentKind[] = [
  "data_center",
  "semiconductor",
  "sovereign_fund",
  "energy_grid",
  "defense_industrial",
];

describe("capexContext — 국책투자 동일 산업군 참고 상장사", () => {
  it("다섯 갈래 모두 참고 상장사가 있고 전부 시세 카탈로그에 있다", () => {
    const catalog = new Set(STOCK_TICKER_SYMBOLS.map((s) => s.symbol));
    for (const kind of KINDS) {
      const tickers = CAPEX_KIND_TICKERS[kind];
      expect(tickers.length, kind).toBeGreaterThan(0);
      for (const t of tickers) {
        expect(catalog.has(t.symbol), `${kind}:${t.symbol}`).toBe(true);
        expect(TICKER_DISPLAY_NAMES[t.symbol], `${kind}:${t.symbol}`).toBeDefined();
      }
    }
  });

  it("미국 대표 기업을 분야에 맞게 넣는다 — 전력·원전·SMR·냉각·조선·방산", () => {
    const energy = CAPEX_KIND_TICKERS.energy_grid.map((t) => t.symbol);
    for (const s of ["CEG", "VST", "SMR", "GEV", "ETN", "PWR", "CCJ"]) expect(energy).toContain(s);
    const defense = CAPEX_KIND_TICKERS.defense_industrial.map((t) => t.symbol);
    for (const s of ["LMT", "RTX", "NOC", "GD", "HII", "BWXT", "012450.KS", "047810.KS", "329180.KS", "042660.KS"]) {
      expect(defense).toContain(s);
    }
    expect(CAPEX_KIND_TICKERS.data_center.map((t) => t.symbol)).toContain("VRT");
    expect(CAPEX_KIND_TICKERS.semiconductor.map((t) => t.symbol)).toContain("INTC");
  });

  it("중국 핵심 상장사를 반도체·AI 데이터센터·에너지에 함께 연결한다", () => {
    expect(CAPEX_KIND_TICKERS.semiconductor.map((t) => t.symbol)).toContain("0981.HK");
    expect(CAPEX_KIND_TICKERS.semiconductor.map((t) => t.symbol)).toContain("1211.HK");
    const dc = CAPEX_KIND_TICKERS.data_center.map((t) => t.symbol);
    expect(dc).toContain("BABA");
    expect(dc).toContain("BIDU");
    expect(dc).toContain("0700.HK");
    expect(CAPEX_KIND_TICKERS.energy_grid.map((t) => t.symbol)).toContain("0883.HK");
  });

  it("투자 권유 낱말을 쓰지 않는다 — 중립 표기만", () => {
    const banned = new RegExp("\\uB9E4\\uC218|\\uB9E4\\uB3C4|\\uCD94\\uCC9C|\\uC720\\uB9DD|\\uC218\\uD61C\\uC8FC|\\uC800\\uD3C9\\uAC00|\\uBAA9\\uD45C\\uAC00");
    const text = [
      CAPEX_REFERENCE_LABEL.ko,
      CAPEX_REFERENCE_LABEL.en,
      CAPEX_REFERENCE_NOTE.ko,
      CAPEX_REFERENCE_NOTE.en,
    ].join(" ");
    expect(text).not.toMatch(banned);
    expect(CAPEX_REFERENCE_LABEL.ko).toContain("동일 산업군 참고 상장사");
    expect(CAPEX_REFERENCE_LABEL.ko).toContain("투자 권유 아님");
    expect(CAPEX_REFERENCE_LABEL.en.toLowerCase()).toContain("not investment advice");
  });
});

describe("capexContext — 대표 실존 거점 좌표", () => {
  it("모든 규칙의 좌표·이름·출처가 유효하다", () => {
    const all = [...Object.values(CAPEX_FOCUS_RULES).flat(), ...Object.values(CAPEX_KIND_FOCUS)];
    for (const rule of all) {
      const f = "focus" in rule ? rule.focus : rule;
      expect(Number.isFinite(f.lat)).toBe(true);
      expect(Number.isFinite(f.lng)).toBe(true);
      expect(Math.abs(f.lat)).toBeLessThanOrEqual(85);
      expect(Math.abs(f.lng)).toBeLessThanOrEqual(180);
      expect(f.nameKo.trim().length).toBeGreaterThan(0);
      expect(f.nameEn.trim().length).toBeGreaterThan(0);
      expect(f.source.trim().length).toBeGreaterThan(0);
    }
  });

  it("기본 거점은 저장소의 검증된 시설 좌표와 맞물린다", () => {
    const byId = new Map(GROUND_FACILITIES.map((f) => [f.id, f]));
    const tsmc = byId.get("cn-node:tsmc");
    expect(tsmc).toBeDefined();
    expect(CAPEX_KIND_FOCUS.semiconductor.lat).toBe(tsmc!.lat);
    expect(CAPEX_KIND_FOCUS.semiconductor.lng).toBe(tsmc!.lng);

    const sizewell = byId.get("npp:sizewell-b");
    expect(sizewell).toBeDefined();
    expect(CAPEX_KIND_FOCUS.energy_grid.lat).toBe(sizewell!.lat);
    expect(CAPEX_KIND_FOCUS.energy_grid.lng).toBe(sizewell!.lng);

    const hubs = JSON.parse(
      readFileSync("scripts/data/sigint-converted/ai-data-centers.json", "utf8"),
    ) as Array<{ n: string; la: number; ln: number }>;
    const ashburn = hubs.find((h) => h.n.includes("Ashburn"));
    expect(ashburn).toBeDefined();
    expect(CAPEX_KIND_FOCUS.data_center.lat).toBe(ashburn!.la);
    expect(CAPEX_KIND_FOCUS.data_center.lng).toBe(ashburn!.ln);
  });
});

describe("capexContextFor — 판별 연결과 제목 거점 우선", () => {
  it("국책투자 속보가 아니면 null", () => {
    expect(capexContextFor("호르무즈 해협 통항 중단")).toBeNull();
    expect(capexContextFor("Stocks rise as chipmakers rally")).toBeNull();
  });

  it("데이터센터 착공 — 텍사스가 제목에 있으면 댈러스권 데이터센터 허브로 간다", () => {
    const ctx = capexContextFor("Stargate breaks ground on $500 billion AI gigafactory in Texas");
    expect(ctx).not.toBeNull();
    expect(ctx!.kind).toBe("data_center");
    expect(ctx!.focusFromTitle).toBe(true);
    expect(ctx!.focus.lat).toBeCloseTo(32.78, 2);
    expect(ctx!.focus.lng).toBeCloseTo(-96.82, 2);
    expect(ctx!.tickers).toContain("NVDA");
    expect(ctx!.tickers).toContain("VRT");
    expect(ctx!.tickers).toContain("BABA");
  });

  it("반도체 — SMIC 상하이 증설은 상하이 장장 좌표와 중국 티커로 간다", () => {
    const ctx = capexContextFor("SMIC approves $10 billion fab expansion in Shanghai");
    expect(ctx).not.toBeNull();
    expect(ctx!.kind).toBe("semiconductor");
    expect(ctx!.focus.nameEn).toContain("SMIC Shanghai");
    expect(ctx!.tickers).toContain("0981.HK");
    expect(ctx!.tickers).toContain("TSM");
    expect(ctx!.tickers).toContain("005930.KS");
  });

  it("반도체 — 삼성 평택 투자는 평택 캠퍼스로 간다", () => {
    const ctx = capexContextFor("Samsung approves $20 billion semiconductor line at Pyeongtaek campus");
    expect(ctx).not.toBeNull();
    expect(ctx!.focus.nameEn).toContain("Pyeongtaek");
    expect(ctx!.focus.lat).toBeCloseTo(37.0356, 3);
  });

  it("에너지 — 원전·SMR·전력망은 전력기기·SMR 티커와 원전 좌표를 붙인다", () => {
    const ctx = capexContextFor("UK government approves $25 billion Sizewell C nuclear power plant");
    expect(ctx).not.toBeNull();
    expect(ctx!.kind).toBe("energy_grid");
    expect(ctx!.focus.nameEn).toContain("Sizewell B");
    const tickers = ctx!.tickers;
    for (const s of ["CEG", "VST", "SMR", "GEV", "ETN", "PWR", "CCJ", "0883.HK"]) {
      expect(tickers).toContain(s);
    }
  });

  it("방산·조선 — HD현대중공업 울산 수주는 울산항과 조선 티커로 간다", () => {
    const ctx = capexContextFor(
      "HD Hyundai Heavy Industries signs $3 billion warship contract in Ulsan",
    );
    expect(ctx).not.toBeNull();
    expect(ctx!.kind).toBe("defense_industrial");
    expect(ctx!.focus.nameEn).toContain("Ulsan");
    for (const s of ["HII", "BWXT", "329180.KS", "042660.KS", "LMT"]) {
      expect(ctx!.tickers).toContain(s);
    }
  });

  it("국부펀드 — 사우디 PIF 투자는 리야드로, 걸린 분야의 티커를 함께 싣는다", () => {
    const ctx = capexContextFor("Saudi PIF commits $10 billion to AI data center in Riyadh");
    expect(ctx).not.toBeNull();
    expect(ctx!.kinds).toContain("sovereign_fund");
    expect(ctx!.focus.nameEn).toContain("Riyadh");
    expect(ctx!.tickers).toContain("NVDA");
    expect(ctx!.tickers).toContain("ETN");
  });

  it("제목에 거점이 없으면 본문에서 찾고, 둘 다 없으면 갈래 기본 거점", () => {
    const fromBody = capexFocusFor(
      ["energy_grid"],
      "Reactor deal signed",
      "The plant will be built at Hinkley Point in Somerset",
    );
    expect(fromBody.fromTitle).toBe(false);
    expect(fromBody.focus.nameEn).toContain("Hinkley Point");
    const fallback = capexFocusFor(["defense_industrial"], "Defense ministry signs arms contract", null);
    expect(fallback.focus).toEqual(CAPEX_KIND_FOCUS.defense_industrial);
  });

  it("여러 갈래가 걸리면 참고 상장사를 겹치지 않게 이어 붙인다", () => {
    const symbols = capexReferenceSymbols(["data_center", "sovereign_fund"]);
    expect(new Set(symbols).size).toBe(symbols.length);
    expect(symbols).toContain("NVDA");
    expect(symbols).toContain("VRT");
    expect(symbols).toContain("GEV");
  });
});
