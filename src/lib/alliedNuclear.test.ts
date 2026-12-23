import { describe, expect, it } from "vitest";
import {
  ALLIED_NUCLEAR_CAVEAT,
  ALLIED_NUCLEAR_COUNTRIES,
  ALLIED_NUCLEAR_SOURCES,
  ALLIED_NUCLEAR_STAGE_LABEL,
  ALLIED_NUCLEAR_VERIFIED_AT,
  alliedNuclearAxisLinks,
  alliedNuclearCountriesForMatch,
  alliedNuclearEvidenceRows,
  alliedNuclearIssueBasis,
  alliedNuclearMatch,
  alliedNuclearNewsMatch,
  alliedNuclearResearchItemsForText,
  alliedNuclearSourcesForText,
  pickAlliedNuclearNews,
} from "@/lib/alliedNuclear";

describe("동맹국 핵 임계 감시 데이터", () => {
  it("한국·일본·폴란드·독일/EU·사우디·대만 6개국을 모두 담는다", () => {
    expect(ALLIED_NUCLEAR_COUNTRIES.map((c) => c.id)).toEqual(["kr", "jp", "pl", "de", "sa", "tw"]);
    for (const country of ALLIED_NUCLEAR_COUNTRIES) {
      expect(country.nameKo.trim().length).toBeGreaterThan(0);
      expect(country.nameEn.trim().length).toBeGreaterThan(0);
      expect(country.items.length).toBeGreaterThanOrEqual(2);
    }
    const kr = ALLIED_NUCLEAR_COUNTRIES.find((c) => c.id === "kr")!;
    expect(kr.items.some((item) => item.topics.includes("reprocessing"))).toBe(true);
    expect(kr.items.some((item) => item.topics.includes("ncg"))).toBe(true);
    const jp = ALLIED_NUCLEAR_COUNTRIES.find((c) => c.id === "jp")!;
    expect(jp.items.some((item) => item.topics.includes("plutonium"))).toBe(true);
    expect(jp.items.some((item) => item.topics.includes("nuclear-powered-submarine"))).toBe(true);
    const pl = ALLIED_NUCLEAR_COUNTRIES.find((c) => c.id === "pl")!;
    expect(pl.items.some((item) => item.topics.includes("nuclear-sharing"))).toBe(true);
    const de = ALLIED_NUCLEAR_COUNTRIES.find((c) => c.id === "de")!;
    expect(de.items.some((item) => item.topics.includes("french-deterrence"))).toBe(true);
    const sa = ALLIED_NUCLEAR_COUNTRIES.find((c) => c.id === "sa")!;
    expect(sa.items.some((item) => item.topics.includes("enrichment"))).toBe(true);
    const tw = ALLIED_NUCLEAR_COUNTRIES.find((c) => c.id === "tw")!;
    expect(tw.items.some((item) => item.topics.includes("nuclear-latency"))).toBe(true);
  });

  it("모든 항목에 직접 확인한 https 원문 링크가 붙어 있다", () => {
    for (const country of ALLIED_NUCLEAR_COUNTRIES) {
      for (const item of country.items) {
        expect(item.sources.length, item.id).toBeGreaterThan(0);
        expect(item.summaryKo.trim().length, item.id).toBeGreaterThan(0);
        expect(item.summaryEn.trim().length, item.id).toBeGreaterThan(0);
        for (const source of item.sources) {
          expect(source.url.startsWith("https://"), `${item.id} ${source.url}`).toBe(true);
          expect(source.url).not.toContain("example.");
          expect(source.title.trim().length, source.id).toBeGreaterThan(0);
          expect(source.publisher.trim().length, source.id).toBeGreaterThan(0);
          expect(source.noteKo.trim().length, source.id).toBeGreaterThan(0);
          expect(source.noteEn.trim().length, source.id).toBeGreaterThan(0);
        }
      }
    }
    const urls = ALLIED_NUCLEAR_SOURCES.map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(ALLIED_NUCLEAR_SOURCES.length).toBeGreaterThanOrEqual(20);
  });

  it("추구 확정으로 단정하지 않고 논의·시그널·임계점 어조를 쓴다", () => {
    expect(ALLIED_NUCLEAR_VERIFIED_AT).toBe("2026-12-20");
    expect(ALLIED_NUCLEAR_CAVEAT.ko).toContain("직접 인과는 미확인");
    expect(ALLIED_NUCLEAR_CAVEAT.ko).toContain("확정한 것으로 적지 않습니다");
    expect(ALLIED_NUCLEAR_CAVEAT.en).toContain("no direct causal link is confirmed");
    expect(Object.keys(ALLIED_NUCLEAR_STAGE_LABEL)).toEqual(["debate", "signal", "threshold"]);
    expect(ALLIED_NUCLEAR_STAGE_LABEL.threshold.ko).toBe("임계점");
    const basis = alliedNuclearIssueBasis();
    expect(basis.length).toBeGreaterThanOrEqual(4);
    for (const row of basis) expect(row.url.startsWith("https://")).toBe(true);
  });

  it("영어 문구에는 한글이 섞이지 않는다", () => {
    const enTexts = [
      ALLIED_NUCLEAR_CAVEAT.en,
      ...ALLIED_NUCLEAR_COUNTRIES.flatMap((c) => [
        c.nameEn,
        c.watchNoteEn,
        ...c.items.flatMap((item) => [item.titleEn, item.summaryEn, ...item.sources.map((s) => s.noteEn)]),
      ]),
    ];
    for (const text of enTexts) expect(text, text).not.toMatch(/[가-힣]/);
  });
});

describe("동맹국 핵 문맥 매칭", () => {
  it("CRINK 핵·미사일 도발은 특정 동맹국이 없어도 전체 감시 대상 문맥으로 본다", () => {
    const match = alliedNuclearMatch("North Korea fires an ICBM in a ballistic missile test");
    expect(match.matched).toBe(true);
    expect(match.triggers.crink).toBe(true);
    expect(match.countries).toEqual([]);
    expect(alliedNuclearCountriesForMatch(match)).toHaveLength(6);
  });

  it("확장억제·핵공유·핵연료주기 논의는 해당 동맹국을 집는다", () => {
    const kr = alliedNuclearMatch("Doubts over US extended deterrence grow in South Korea");
    expect(kr.matched).toBe(true);
    expect(kr.triggers.extendedDeterrence).toBe(true);
    expect(kr.countries).toContain("kr");

    const pl = alliedNuclearMatch("Poland seeks NATO nuclear sharing");
    expect(pl.matched).toBe(true);
    expect(pl.triggers.allied).toBe(true);
    expect(pl.countries).toContain("pl");

    const jp = alliedNuclearMatch("Japan reviews three non-nuclear principles and Rokkasho plutonium");
    expect(jp.matched).toBe(true);
    expect(jp.countries).toContain("jp");
  });

  it("핵과 무관한 사건 글에는 붙지 않는다", () => {
    expect(alliedNuclearMatch("Airstrike hits ammunition depot near Homs").matched).toBe(false);
    expect(alliedNuclearMatch("South Korea exports semiconductors at record pace").matched).toBe(false);
    expect(alliedNuclearNewsMatch("Poland weather forecast")).toBe(false);
  });

  it("매칭된 글에 검증 원문 링크와 근거 행을 만든다", () => {
    const text = "Poland seeks NATO nuclear sharing and a French nuclear umbrella";
    const sources = alliedNuclearSourcesForText(text, 6);
    expect(sources.length).toBeGreaterThanOrEqual(3);
    expect(sources.every((s) => s.url.startsWith("https://"))).toBe(true);
    expect(sources.some((s) => s.url.includes("pap.pl"))).toBe(true);

    const links = alliedNuclearAxisLinks(alliedNuclearMatch(text));
    expect(links.length).toBeGreaterThanOrEqual(2);
    expect(links.find((l) => l.label.includes("Poland"))?.url).toContain("pap.pl");
    expect(links.every((l) => l.url.startsWith("https://"))).toBe(true);

    const rows = alliedNuclearEvidenceRows(text, false, 4);
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.href.startsWith("https://") && r.supports)).toBe(true);

    const items = alliedNuclearResearchItemsForText(text, true, 3);
    expect(items).toHaveLength(3);
    expect(items.every((r) => r.url.startsWith("https://") && r.bodySeen === false)).toBe(true);
  });

  it("최신 관련 보도는 제목 낱말이 맞는 것만 최신순으로 고른다", () => {
    const picked = pickAlliedNuclearNews(
      [
        { id: "old", title: "Japan reviews non-nuclear principles", pubDate: "2026-12-18T00:00:00Z" },
        { id: "new", title: "South Korea debates nuclear sharing", pubDate: "2026-12-19T00:00:00Z" },
        { id: "nope", title: "South Korea wins football match", pubDate: "2026-12-19T12:00:00Z" },
      ],
      2,
    );
    expect(picked.map((row) => row.id)).toEqual(["new", "old"]);
  });
});
