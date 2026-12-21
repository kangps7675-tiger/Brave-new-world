import { describe, expect, it } from "vitest";
import {
  INDIA_OSINT_AS_OF,
  INDIA_OSINT_AXES,
  INDIA_OSINT_COUNTRY,
  INDIA_OSINT_DISCLAIMER,
  INDIA_OSINT_FACTS,
  INDIA_OSINT_HUB_BY_ID,
  INDIA_OSINT_HUBS,
  INDIA_OSINT_LABEL,
  INDIA_OSINT_LEDGER_NOTE,
  INDIA_OSINT_SOURCES,
  INDIA_OSINT_SYMBOLS,
} from "./indiaDeepOsint";

const allText = [
  ...INDIA_OSINT_AXES.flatMap((a) => [
    a.titleKo,
    a.titleEn,
    a.summaryKo,
    a.summaryEn,
    ...a.items.flatMap((s) => [s.ko, s.en]),
  ]),
  ...INDIA_OSINT_FACTS.flatMap((f) => [f.labelKo, f.labelEn, f.valueKo, f.valueEn]),
  ...INDIA_OSINT_HUBS.flatMap((h) => [h.nameKo, h.nameEn, h.noteKo, h.noteEn]),
  ...INDIA_OSINT_SOURCES.flatMap((s) => [s.labelKo, s.labelEn]),
].join("\n");

describe("🇮🇳 인도 (글로벌 사우스) 심층 OSINT 자료", () => {
  it("5개 심층 축이 계획한 6대 축의 ①~⑤를 모두 덮는다", () => {
    expect(INDIA_OSINT_AXES.map((a) => a.id)).toEqual([
      "autonomy",
      "energy",
      "defense",
      "frontline",
      "supplyChain",
    ]);
    expect(INDIA_OSINT_AXES.map((a) => a.glyph)).toEqual(["①", "②", "③", "④", "⑤"]);
    for (const axis of INDIA_OSINT_AXES) {
      expect(axis.items.length, axis.id).toBeGreaterThanOrEqual(4);
      expect(axis.summaryKo.trim().length, axis.id).toBeGreaterThan(30);
      expect(axis.summaryEn.trim().length, axis.id).toBeGreaterThan(30);
      for (const item of axis.items) {
        expect(item.ko.trim().length, axis.id).toBeGreaterThan(40);
        expect(item.en.trim().length, axis.id).toBeGreaterThan(40);
      }
    }
  });

  it("6번째 축 — 지구본 핵심 거점은 인도 본토와 차바하르를 덮고 좌표가 유효하다", () => {
    expect(INDIA_OSINT_HUBS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(INDIA_OSINT_HUBS.map((h) => h.id)).size).toBe(INDIA_OSINT_HUBS.length);
    for (const hub of INDIA_OSINT_HUBS) {
      expect(hub.nameKo.trim().length, hub.id).toBeGreaterThan(1);
      expect(hub.nameEn.trim().length, hub.id).toBeGreaterThan(1);
      expect(hub.kindKo.trim().length, hub.id).toBeGreaterThan(1);
      expect(hub.kindEn.trim().length, hub.id).toBeGreaterThan(1);
      expect(hub.noteKo.trim().length, hub.id).toBeGreaterThan(15);
      expect(hub.noteEn.trim().length, hub.id).toBeGreaterThan(15);
      // 인도 본토(북위 6~36, 동경 68~98) + 차바하르(이란, 동경 60.6)
      expect(hub.lat, hub.id).toBeGreaterThan(5);
      expect(hub.lat, hub.id).toBeLessThan(38);
      expect(hub.lng, hub.id).toBeGreaterThan(58);
      expect(hub.lng, hub.id).toBeLessThan(98);
      expect(INDIA_OSINT_HUB_BY_ID[hub.id]?.nameKo, hub.id).toBe(hub.nameKo);
    }
    // 계획에 명시된 거점이 모두 있다
    for (const id of [
      "new-delhi",
      "jamnagar",
      "vadinar",
      "karwar",
      "visakhapatnam",
      "leh",
      "tawang",
      "port-blair",
      "campbell-bay",
      "dholera",
      "sanand",
      "chabahar",
    ]) {
      expect(INDIA_OSINT_HUB_BY_ID[id], id).toBeTruthy();
    }
    // 인도 대표 좌표(뉴델리)는 국가 항목과 같다
    expect(INDIA_OSINT_HUB_BY_ID["new-delhi"]?.lat).toBe(INDIA_OSINT_COUNTRY.lat);
    expect(INDIA_OSINT_HUB_BY_ID["new-delhi"]?.lng).toBe(INDIA_OSINT_COUNTRY.lng);
  });

  it("핵심 수치·연관 참고 심볼이 채워져 있고 심볼 형식이 시장 표기다", () => {
    expect(INDIA_OSINT_FACTS.length).toBeGreaterThanOrEqual(10);
    for (const fact of INDIA_OSINT_FACTS) {
      expect(fact.labelKo.trim().length).toBeGreaterThan(1);
      expect(fact.labelEn.trim().length).toBeGreaterThan(1);
      expect(fact.valueKo.trim().length).toBeGreaterThan(5);
      expect(fact.valueEn.trim().length).toBeGreaterThan(5);
    }
    const symbols = INDIA_OSINT_SYMBOLS.map((s) => s.symbol);
    expect(symbols).toEqual(["INDA", "INR=X", "^NSEI", "BZ=F"]);
    expect(new Set(symbols).size).toBe(symbols.length);
    for (const s of INDIA_OSINT_SYMBOLS) {
      expect(s.symbol).toMatch(/^[A-Z0-9^.=]+$/);
      expect(["etf", "fx", "index", "future"]).toContain(s.kind);
      expect(s.labelKo.trim().length).toBeGreaterThan(1);
      expect(s.labelEn.trim().length).toBeGreaterThan(1);
    }
  });

  it("출처는 https만 쓰고 중복이 없으며, 공식(official) 출처가 8건 이상이다", () => {
    expect(INDIA_OSINT_SOURCES.length).toBeGreaterThanOrEqual(30);
    const urls = INDIA_OSINT_SOURCES.map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const s of INDIA_OSINT_SOURCES) {
      expect(s.url.startsWith("https://"), s.url).toBe(true);
      expect(s.labelKo.trim().length, s.url).toBeGreaterThan(4);
      expect(s.labelEn.trim().length, s.url).toBeGreaterThan(4);
      expect(["official", "primary", "reliable"]).toContain(s.kind);
    }
    expect(INDIA_OSINT_SOURCES.filter((s) => s.kind === "official").length).toBeGreaterThanOrEqual(8);
    expect(INDIA_OSINT_SOURCES.filter((s) => s.kind === "primary").length).toBeGreaterThanOrEqual(5);
    // 계획에 적힌 1차·공식 출처가 실제로 들어 있다
    for (const host of [
      "pmindia.gov.in",
      "pib.gov.in",
      "rbi.org.in",
      "sansad.in",
      "indiannavy.gov.in",
      "sipri.org",
      "carnegieendowment.org",
      "orfonline.org",
    ]) {
      expect(urls.some((u) => u.includes(host)), host).toBe(true);
    }
  });

  it("확인 시점과 안내·면책 문구가 계획대로 고정돼 있다", () => {
    expect(INDIA_OSINT_AS_OF).toBe("2026-12");
    expect(INDIA_OSINT_LABEL.ko).toBe("인도 (글로벌 사우스)");
    expect(INDIA_OSINT_LABEL.en).toBe("India (Global South)");
    expect(INDIA_OSINT_LEDGER_NOTE.ko).toContain("말 vs 돈 이중 장부");
    expect(INDIA_OSINT_LEDGER_NOTE.ko).toContain("유엔 표결");
    expect(INDIA_OSINT_LEDGER_NOTE.en).toContain("Words vs Money");
    expect(INDIA_OSINT_LEDGER_NOTE.en).toContain("UN votes");
    expect(INDIA_OSINT_DISCLAIMER.ko).toContain("매수·매도 의견이 아닙니다");
    expect(INDIA_OSINT_DISCLAIMER.en).toContain("not buy/sell advice");
  });

  it("투자 권유·매수/매도 의견 표현이 없다 — 참고용 고지만 있다", () => {
    const forbidden = [
      /(매수|매도)\s*(추천|권유|하세요|하라|의견\s*:)/,
      /목표\s*주가/,
      /strong\s+buy/i,
      /strong\s+sell/i,
      /price\s+target/i,
      /buy\s+rating/i,
      /sell\s+rating/i,
    ];
    for (const re of forbidden) expect(allText, String(re)).not.toMatch(re);
    // 계획의 핵심 키워드가 빠지지 않았다(팩트 존재 확인)
    for (const kw of ["QUAD", "SCO", "iCET", "TRUST", "S-400", "브라모스", "도레라", "사난드", "디르함"]) {
      expect(allText, kw).toContain(kw);
    }
    for (const kw of ["LAC", "안다만", "차바하르", "INSTC", "IMEC", "희토류", "API"]) {
      expect(allText, kw).toContain(kw);
    }
  });
});
