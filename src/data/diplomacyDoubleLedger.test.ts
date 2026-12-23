import { describe, expect, it } from "vitest";
import {
  DOUBLE_LEDGER_ALL_SOURCES,
  DOUBLE_LEDGER_AS_OF,
  DOUBLE_LEDGER_COUNTRIES,
  DOUBLE_LEDGER_DISCLAIMER,
  DOUBLE_LEDGER_GROUPS,
  DOUBLE_LEDGER_LABEL,
  DOUBLE_LEDGER_ROW_COUNT,
  DOUBLE_LEDGER_SELF_HELP,
  DOUBLE_LEDGER_SELF_HELP_TITLE,
  DOUBLE_LEDGER_SOURCE_COUNT,
  doubleLedgerCountriesByGroup,
  doubleLedgerCountryById,
  doubleLedgerCountryByIso,
  doubleLedgerCountrySources,
  selfHelpCardSources,
} from "./diplomacyDoubleLedger";
import { SWING_BLOC_COUNTRIES, SWING_BLOC_LEDGER_IDS } from "./swingBlocs";

const countryText = DOUBLE_LEDGER_COUNTRIES.flatMap((c) => [
  c.nameKo,
  c.nameEn,
  c.roleKo,
  c.roleEn,
  c.summaryKo,
  c.summaryEn,
  ...c.tagsKo,
  ...c.tagsEn,
  ...c.rows.flatMap((r) => [r.topicKo, r.topicEn, r.wordsKo, r.wordsEn, r.moneyKo, r.moneyEn]),
  ...c.facts.flatMap((f) => [f.labelKo, f.labelEn, f.valueKo, f.valueEn]),
]);

const selfHelpText = DOUBLE_LEDGER_SELF_HELP.flatMap((card) => [
  card.titleKo,
  card.titleEn,
  card.summaryKo,
  card.summaryEn,
  ...card.points.flatMap((p) => [p.labelKo, p.labelEn, p.textKo, p.textEn]),
]);

const sourceText = DOUBLE_LEDGER_ALL_SOURCES.flatMap((s) => [s.labelKo, s.labelEn]);

const allText = [...countryText, ...selfHelpText, ...sourceText].join("\n");

describe("말 vs 돈 이중 장부 & 동맹 내부 각자도생 데이터", () => {
  it("지금은 12개국 — 스윙 5 · 동맹권 4 · CRINK 3국이고 순서가 고정돼 있다", () => {
    expect(DOUBLE_LEDGER_LABEL.ko).toBe("말 vs 돈 이중 장부");
    expect(DOUBLE_LEDGER_LABEL.en).toContain("Words vs Money");
    expect(DOUBLE_LEDGER_AS_OF).toBe("2026-12");
    expect(DOUBLE_LEDGER_GROUPS.map((g) => g.id)).toEqual(["swing", "allied", "crink"]);
    expect(doubleLedgerCountriesByGroup("swing").map((c) => c.id)).toEqual([
      "ind",
      "sau",
      "are",
      "tur",
      "bra",
    ]);
    expect(doubleLedgerCountriesByGroup("allied").map((c) => c.id)).toEqual([
      "hun",
      "deu",
      "jpn",
      "kor",
    ]);
    expect(doubleLedgerCountriesByGroup("crink").map((c) => c.id)).toEqual(["chn", "rus", "irn"]);
    expect(DOUBLE_LEDGER_COUNTRIES).toHaveLength(12);
    expect(new Set(DOUBLE_LEDGER_COUNTRIES.map((c) => c.id)).size).toBe(12);
    expect(new Set(DOUBLE_LEDGER_COUNTRIES.map((c) => c.iso)).size).toBe(12);
    expect(doubleLedgerCountryById("ind")?.nameKo).toBe("인도");
    expect(doubleLedgerCountryByIso("irn")?.nameKo).toBe("이란");
    expect(doubleLedgerCountryById("usa")).toBeNull();
    expect(doubleLedgerCountryByIso(null)).toBeNull();
  });

  it("나라마다 말·돈 대조 행 3개 이상, 핵심 수치 5개 이상, 출처 1개 이상이 행마다 붙어 있다", () => {
    for (const c of DOUBLE_LEDGER_COUNTRIES) {
      expect(c.iso, c.id).toMatch(/^[A-Z]{3}$/);
      expect(c.flag.length, c.id).toBeGreaterThan(0);
      expect(c.roleKo.trim().length, c.id).toBeGreaterThan(3);
      expect(c.roleEn.trim().length, c.id).toBeGreaterThan(3);
      expect(c.summaryKo.trim().length, c.id).toBeGreaterThan(30);
      expect(c.summaryEn.trim().length, c.id).toBeGreaterThan(40);
      expect(c.tagsKo.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.tagsKo.length, c.id).toBe(c.tagsEn.length);
      expect(c.rows.length, c.id).toBeGreaterThanOrEqual(3);
      expect(new Set(c.rows.map((r) => r.id)).size, c.id).toBe(c.rows.length);
      for (const row of c.rows) {
        expect(row.topicKo.trim().length, `${c.id}.${row.id}`).toBeGreaterThan(5);
        expect(row.topicEn.trim().length, `${c.id}.${row.id}`).toBeGreaterThan(5);
        expect(row.wordsKo.trim().length, `${c.id}.${row.id}.wordsKo`).toBeGreaterThan(60);
        expect(row.wordsEn.trim().length, `${c.id}.${row.id}.wordsEn`).toBeGreaterThan(60);
        expect(row.moneyKo.trim().length, `${c.id}.${row.id}.moneyKo`).toBeGreaterThan(60);
        expect(row.moneyEn.trim().length, `${c.id}.${row.id}.moneyEn`).toBeGreaterThan(60);
        // 말과 돈이 같은 문장을 복사한 것이 아니어야 대조가 된다
        expect(row.wordsKo, `${c.id}.${row.id}`).not.toBe(row.moneyKo);
        expect(row.sources.length, `${c.id}.${row.id}`).toBeGreaterThanOrEqual(1);
      }
      // 행마다 다른 주제
      expect(new Set(c.rows.map((r) => r.topicKo)).size, c.id).toBe(c.rows.length);
      expect(c.facts.length, c.id).toBeGreaterThanOrEqual(5);
      for (const fact of c.facts) {
        expect(fact.labelKo.trim().length, c.id).toBeGreaterThan(1);
        expect(fact.labelEn.trim().length, c.id).toBeGreaterThan(1);
        expect(fact.valueKo.trim().length, c.id).toBeGreaterThan(2);
        expect(fact.valueEn.trim().length, c.id).toBeGreaterThan(2);
      }
      expect(c.asOf, c.id).toBe(DOUBLE_LEDGER_AS_OF);
      expect(c.lat, c.id).toBeGreaterThan(-90);
      expect(c.lat, c.id).toBeLessThan(90);
      expect(c.lng, c.id).toBeGreaterThan(-180);
      expect(c.lng, c.id).toBeLessThan(180);

      const sources = doubleLedgerCountrySources(c);
      expect(sources.length, c.id).toBeGreaterThanOrEqual(4);
      expect(new Set(sources.map((s) => s.url)).size, c.id).toBe(sources.length);
      // 나라마다 1차·공식 근거를 최소 1건은 붙인다
      expect(
        sources.some((s) => s.kind === "official" || s.kind === "primary"),
        `${c.id} primary/official`,
      ).toBe(true);
    }
  });

  it("출처는 https만 쓰고 전역 중복이 없으며, 모든 출처가 실제로 한 곳 이상에서 인용된다", () => {
    const urls = DOUBLE_LEDGER_ALL_SOURCES.map((s) => s.url);
    expect(urls.length).toBeGreaterThanOrEqual(70);
    expect(new Set(urls).size).toBe(urls.length);
    for (const s of DOUBLE_LEDGER_ALL_SOURCES) {
      expect(s.url.startsWith("https://"), s.url).toBe(true);
      expect(s.labelKo.trim().length, s.url).toBeGreaterThan(4);
      expect(s.labelEn.trim().length, s.url).toBeGreaterThan(4);
      expect(["official", "primary", "reliable"]).toContain(s.kind);
    }
    expect(DOUBLE_LEDGER_ALL_SOURCES.filter((s) => s.kind === "official").length).toBeGreaterThanOrEqual(12);
    expect(DOUBLE_LEDGER_ALL_SOURCES.filter((s) => s.kind === "primary").length).toBeGreaterThanOrEqual(15);

    const used = new Set<string>();
    for (const c of DOUBLE_LEDGER_COUNTRIES) {
      for (const s of doubleLedgerCountrySources(c)) used.add(s.url);
    }
    for (const card of DOUBLE_LEDGER_SELF_HELP) {
      for (const s of selfHelpCardSources(card)) used.add(s.url);
    }
    const unused = urls.filter((u) => !used.has(u));
    expect(unused).toEqual([]);
    expect(DOUBLE_LEDGER_SOURCE_COUNT).toBe(urls.length);
    expect(DOUBLE_LEDGER_ROW_COUNT).toBe(
      DOUBLE_LEDGER_COUNTRIES.reduce((n, c) => n + c.rows.length, 0),
    );
    expect(DOUBLE_LEDGER_ROW_COUNT).toBeGreaterThanOrEqual(36);
  });

  it("서방·동맹권 내부 각자도생 묶음 5개 — 유럽 주둔·유럽 에너지·한일 청구서·걸프·CRINK 균열", () => {
    expect(DOUBLE_LEDGER_SELF_HELP.map((c) => c.id)).toEqual([
      "eu-troops",
      "eu-energy",
      "pacific-burden",
      "gulf-hedge",
      "crink-fracture",
    ]);
    expect(DOUBLE_LEDGER_SELF_HELP.map((c) => c.glyph)).toEqual(["①", "②", "③", "④", "⑤"]);
    expect(DOUBLE_LEDGER_SELF_HELP_TITLE.ko).toContain("서방 · 동맹권 내부 각자도생");
    for (const card of DOUBLE_LEDGER_SELF_HELP) {
      expect(card.titleKo.trim().length, card.id).toBeGreaterThan(10);
      expect(card.titleEn.trim().length, card.id).toBeGreaterThan(15);
      expect(card.summaryKo.trim().length, card.id).toBeGreaterThan(50);
      expect(card.summaryEn.trim().length, card.id).toBeGreaterThan(50);
      expect(card.points.length, card.id).toBeGreaterThanOrEqual(4);
      for (const point of card.points) {
        expect(point.labelKo.trim().length, card.id).toBeGreaterThan(1);
        expect(point.labelEn.trim().length, card.id).toBeGreaterThan(1);
        expect(point.textKo.trim().length, `${card.id}:${point.labelKo}`).toBeGreaterThan(50);
        expect(point.textEn.trim().length, `${card.id}:${point.labelKo}`).toBeGreaterThan(50);
        expect(point.sources.length, `${card.id}:${point.labelKo}`).toBeGreaterThanOrEqual(1);
      }
      expect(selfHelpCardSources(card).length, card.id).toBeGreaterThanOrEqual(2);
      expect(card.asOf, card.id).toBe(DOUBLE_LEDGER_AS_OF);
    }
  });

  it("이중 장부 핵심 팩트가 실제로 들어 있다 — 그림자 선단·국유은행·위안화·루피·S-400·Su-35·드루즈바", () => {
    for (const kw of [
      "그림자 선단",
      "S-400",
      "MQ-9B",
      "디르함",
      "메카",
      "드루즈바",
      "EU 22차",
      "사할린-2",
      "석탄",
      "ICBC",
      "위안화",
      "99.8%",
      "이란산 원유",
      "Su-35",
      "S-400 요청",
      "루피",
      "ReArm Europe",
      "일반면허 135",
      "CATL",
      "BYD",
      "Urals",
    ]) {
      expect(allText, kw).toContain(kw);
    }
  });

  it("투자 권유·매수/매도 의견 표현이 없고 면책 문구가 고정돼 있다", () => {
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
    expect(DOUBLE_LEDGER_DISCLAIMER.ko).toContain("매수·매도 의견");
    expect(DOUBLE_LEDGER_DISCLAIMER.ko).toContain("아닙니다");
    expect(DOUBLE_LEDGER_DISCLAIMER.en).toContain("not buy/sell advice");
    expect(DOUBLE_LEDGER_DISCLAIMER.en).toContain("December 2026");
  });

  it("스윙 · BRICS+ 기존 자료의 5개국과 iso가 맞물린다", () => {
    expect([...SWING_BLOC_LEDGER_IDS]).toEqual(["ind", "sau", "are", "tur", "bra"]);
    for (const id of SWING_BLOC_LEDGER_IDS) {
      const swing = SWING_BLOC_COUNTRIES.find((c) => c.id === id);
      const ledger = doubleLedgerCountryById(id);
      expect(swing, id).toBeTruthy();
      expect(ledger, id).toBeTruthy();
      expect(ledger?.iso, id).toBe(swing?.iso);
      expect(ledger?.nameKo, id).toBe(swing?.nameKo);
    }
  });
});
