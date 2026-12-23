import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  SWING_BLOC_AS_OF,
  SWING_BLOC_COUNTRIES,
  SWING_BLOC_DISCLAIMER,
  SWING_BLOC_INDIA_SPLIT_NOTE,
  SWING_BLOC_LEDGER_IDS,
  SWING_BLOC_LEDGER_NOTE,
  SWING_BLOC_ISOS,
  SWING_BLOC_TAB_COUNTRIES,
  swingBlocCountryById,
  swingBlocCountryByIso,
} from "./swingBlocs";

const readPublic = (rel: string) => readFileSync(new URL(`../../public/${rel}`, import.meta.url), "utf8");

const allText = SWING_BLOC_COUNTRIES.flatMap((c) => [
  ...c.tagsKo,
  ...c.tagsEn,
  ...Object.values(c.deep).flatMap((list) => list.flatMap((s) => [s.ko, s.en])),
  ...c.facts.flatMap((f) => [f.labelKo, f.labelEn, f.valueKo, f.valueEn]),
  ...c.sources.flatMap((s) => [s.labelKo, s.labelEn]),
]);

describe("스윙 · BRICS+ 핵심국 데이터", () => {
  it("대상은 8개 핵심국 — 인도·사우디·UAE·튀르키예·브라질·인도네시아·남아공·이집트", () => {
    expect(SWING_BLOC_COUNTRIES.map((c) => c.iso)).toEqual([
      "IND",
      "SAU",
      "ARE",
      "TUR",
      "BRA",
      "IDN",
      "ZAF",
      "EGY",
    ]);
    expect(SWING_BLOC_COUNTRIES).toHaveLength(8);
    expect(new Set(SWING_BLOC_ISOS).size).toBe(8);
    expect(new Set(SWING_BLOC_COUNTRIES.map((c) => c.id)).size).toBe(8);
  });

  it("국토 폴리곤(전체·라이트)과 gzip 사이드카가 대상 8개국과 일치한다", () => {
    for (const profile of ["full", "lite"]) {
      const fc = JSON.parse(readPublic(`data/${profile}/swing-bloc-countries.json`)) as {
        type: string;
        features: Array<{ properties: { iso: string; name: string }; geometry: unknown }>;
      };
      expect(fc.type).toBe("FeatureCollection");
      expect(fc.features.map((f) => f.properties.iso)).toEqual([...SWING_BLOC_ISOS]);
      for (const f of fc.features) {
        expect(f.properties.name.length).toBeGreaterThan(1);
        expect(f.geometry).toBeTruthy();
      }
      expect(
        existsSync(new URL(`../../public/data/${profile}/swing-bloc-countries.json.gz`, import.meta.url)),
        profile,
      ).toBe(true);
    }
  });

  it("빌드 스크립트의 ISO 목록과 자료가 어긋나지 않는다", () => {
    const script = readFileSync(
      new URL("../../scripts/build-swing-bloc-countries.js", import.meta.url),
      "utf8",
    );
    const match = script.match(/SWING_ISOS\s*=\s*\[([^\]]+)\]/);
    const scriptIsos = match
      ? match[1]
          .split(",")
          .map((s) => s.trim().replace(/["']/g, ""))
          .filter(Boolean)
      : [];
    expect(scriptIsos).toEqual([...SWING_BLOC_ISOS]);
  });

  it("국가별 필드(정체성·제재·방산·지렛대·수치·심볼·출처)가 빠짐없이 채워져 있다", () => {
    for (const c of SWING_BLOC_COUNTRIES) {
      expect(c.iso, c.id).toMatch(/^[A-Z]{3}$/);
      expect(c.flag.length).toBeGreaterThan(0);
      expect(c.tagsKo.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.tagsKo.length, c.id).toBe(c.tagsEn.length);
      for (const key of ["stance", "sanctions", "defense", "leverage"] as const) {
        expect(c.deep[key].length, `${c.id}.${key}`).toBeGreaterThanOrEqual(1);
        for (const s of c.deep[key]) {
          expect(s.ko.trim().length, `${c.id}.${key}`).toBeGreaterThan(20);
          expect(s.en.trim().length, `${c.id}.${key}`).toBeGreaterThan(20);
        }
      }
      expect(c.facts.length, c.id).toBeGreaterThanOrEqual(5);
      expect(c.sources.length, c.id).toBeGreaterThanOrEqual(5);
      expect(c.symbols.length, c.id).toBeGreaterThanOrEqual(2);
      expect(c.asOf).toBe(SWING_BLOC_AS_OF);
      expect(c.lat).toBeGreaterThan(-90);
      expect(c.lat).toBeLessThan(90);
      expect(c.lng).toBeGreaterThan(-180);
      expect(c.lng).toBeLessThan(180);
      expect(Math.abs(c.lat) + Math.abs(c.lng), c.id).toBeGreaterThan(1);
    }
  });

  it("출처는 https만 쓰고, 나라마다 공식(official) 출처가 최소 1건 있다", () => {
    for (const c of SWING_BLOC_COUNTRIES) {
      const urls = c.sources.map((s) => s.url);
      expect(new Set(urls).size, c.id).toBe(urls.length);
      for (const s of c.sources) {
        expect(s.url.startsWith("https://"), `${c.id} ${s.url}`).toBe(true);
        expect(s.labelKo.trim().length, c.id).toBeGreaterThan(4);
        expect(s.labelEn.trim().length, c.id).toBeGreaterThan(4);
        expect(["official", "primary", "reliable"]).toContain(s.kind);
      }
      expect(c.sources.some((s) => s.kind === "official"), `${c.id} official`).toBe(true);
    }
  });

  it("참고 심볼은 중복이 없고 시장 심볼 형식이다", () => {
    for (const c of SWING_BLOC_COUNTRIES) {
      const symbols = c.symbols.map((s) => s.symbol);
      expect(new Set(symbols).size, c.id).toBe(symbols.length);
      for (const s of c.symbols) expect(s.symbol, c.id).toMatch(/^[A-Z0-9^.=]+$/);
    }
  });

  it("투자 권유·매수/매도 의견 표현이 없다 — 참고용 고지만 있다", () => {
    const text = allText.join("\n");
    const forbidden = [
      /(매수|매도)\s*(추천|권유|하세요|하라|의견\s*:)/,
      /목표\s*주가/,
      /strong\s+buy/i,
      /strong\s+sell/i,
      /price\s+target/i,
      /buy\s+rating/i,
      /sell\s+rating/i,
    ];
    for (const re of forbidden) expect(text, String(re)).not.toMatch(re);
    expect(SWING_BLOC_DISCLAIMER.ko).toContain("매수·매도 의견이 아닙니다");
    expect(SWING_BLOC_DISCLAIMER.en).toContain("not buy/sell advice");
  });

  it("ISO·id 조회가 같은 나라를 돌려준다", () => {
    expect(swingBlocCountryByIso("IND")?.id).toBe("ind");
    expect(swingBlocCountryByIso("ind")?.iso).toBe("IND");
    expect(swingBlocCountryById("egy")?.nameKo).toBe("이집트");
    expect(swingBlocCountryByIso("USA")).toBeNull();
    expect(swingBlocCountryById("zzz")).toBeNull();
  });

  it("상황실 스윙 탭 목록은 인도를 뺀 7개국이고, 안내 문구에 인도 분리를 적는다", () => {
    expect(SWING_BLOC_TAB_COUNTRIES).toHaveLength(7);
    expect(SWING_BLOC_TAB_COUNTRIES.map((c) => c.iso)).toEqual([
      "SAU",
      "ARE",
      "TUR",
      "BRA",
      "IDN",
      "ZAF",
      "EGY",
    ]);
    expect(SWING_BLOC_TAB_COUNTRIES.some((c) => c.id === "ind")).toBe(false);
    // 지구본 폴리곤·호버 카드는 계속 8개국을 쓴다
    expect(SWING_BLOC_COUNTRIES).toHaveLength(8);
    expect(SWING_BLOC_INDIA_SPLIT_NOTE.ko).toContain("인도는 전용 탭으로 분리됨");
    expect(SWING_BLOC_INDIA_SPLIT_NOTE.en).toContain("India has moved to its own tab");
  });

  it("「말 vs 돈 이중 장부」 탭 연결 안내와 5개국 id(인도·사우디·UAE·튀르키예·브라질)를 내보낸다", () => {
    expect(SWING_BLOC_LEDGER_NOTE.ko).toContain("말 vs 돈 이중 장부");
    expect(SWING_BLOC_LEDGER_NOTE.en).toContain("Words vs Money");
    expect([...SWING_BLOC_LEDGER_IDS]).toEqual(["ind", "sau", "are", "tur", "bra"]);
    for (const id of SWING_BLOC_LEDGER_IDS) {
      expect(swingBlocCountryById(id), id).toBeTruthy();
    }
  });
});
