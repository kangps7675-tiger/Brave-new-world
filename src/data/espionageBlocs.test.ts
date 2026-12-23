import { describe, expect, it } from "vitest";
import {
  ESPIONAGE_AGENCIES,
  ESPIONAGE_AS_OF,
  ESPIONAGE_BLOCS,
  ESPIONAGE_CARDS,
  ESPIONAGE_CATEGORIES,
  ESPIONAGE_HUBS,
  agenciesOfBloc,
  cardsForScope,
  cardsOfAgency,
  chiefLabel,
  classifyEspionageCyber,
  findEspionageAgency,
  findEspionageCard,
  findEspionageHub,
} from "./espionageBlocs";

/**
 * 「첩보전」 3대 진영 데이터 (2026-12-20).
 *
 *  ① 진영 3개 · 분류 4개 · 기관 22곳이 계획한 범위를 덮는다
 *  ② 카드 18장이 기관·거점·분류를 실제로 가리키고, 확인된 사실과 미확인 경계를 모두 가진다
 *  ③ 사진은 Wikimedia Commons 주소·라이선스·출처 쪽이 다 있고 https 로 시작한다
 *  ④ 현직 수장은 확인된 사람만 적고, 확인하지 못한 기관은 null 로 두어 화면이 「미확인」을 그린다
 */
describe("espionageBlocs — 3대 진영 데이터", () => {
  it("진영 3개와 분류 4개가 있다", () => {
    expect(ESPIONAGE_BLOCS.map((b) => b.id)).toEqual(["west", "neutral", "antiwest"]);
    expect(ESPIONAGE_CATEGORIES.map((c) => c.id)).toEqual(["counterintel", "cyber", "mediation", "verify"]);
    expect(ESPIONAGE_AS_OF).toBe("2026-12-20");
  });

  it("서방 8곳, 중립지대 6곳, 반서방 8곳 기관이 있다", () => {
    expect(agenciesOfBloc("west").map((a) => a.abbr)).toEqual([
      "CIA",
      "NSA",
      "MI6 · SIS",
      "MI5",
      "Mossad",
      "DGSE",
      "BND",
      "NIS",
    ]);
    expect(agenciesOfBloc("neutral").map((a) => a.abbr)).toEqual(["RAW", "MİT", "GIP", "UAE", "QSS", "SID"]);
    expect(agenciesOfBloc("antiwest").map((a) => a.abbr)).toEqual([
      "GRU",
      "SVR",
      "FSB",
      "MSS",
      "PLA 정보지원부대",
      "정찰정보총국",
      "MOIS",
      "IRGC 정보기구",
    ]);
  });

  it("거점 5곳이 이스탄불·두바이·빈·도하·싱가포르이고 좌표가 있다", () => {
    expect(ESPIONAGE_HUBS.map((h) => h.id)).toEqual([
      "istanbul",
      "dubai",
      "vienna",
      "doha",
      "singapore",
    ]);
    for (const hub of ESPIONAGE_HUBS) {
      expect(Math.abs(hub.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(hub.lng)).toBeLessThanOrEqual(180);
      expect(hub.name.ko.length).toBeGreaterThan(0);
      expect(hub.note.en.length).toBeGreaterThan(0);
    }
  });

  it("기관 id 는 겹치지 않고 수장 근거 링크는 https 또는 http 원문이다", () => {
    const ids = ESPIONAGE_AGENCIES.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const agency of ESPIONAGE_AGENCIES) {
      expect(agency.name.ko.length).toBeGreaterThan(0);
      expect(agency.role.en.length).toBeGreaterThan(0);
      if (agency.chief) {
        expect(agency.chief.length).toBeGreaterThan(1);
        expect(agency.chiefSince).toMatch(/^\d{4}(-\d{2})?(-\d{2})?$/);
        expect(agency.chiefSourceUrl).toMatch(/^https?:\/\//);
      } else {
        expect(agency.chiefNote?.ko).toBeTruthy();
      }
    }
  });

  it("수장을 확인하지 못한 기관은 null 이고 chiefLabel 이 「미확인」을 돌려준다", () => {
    const unknown = ESPIONAGE_AGENCIES.filter((a) => a.chief === null);
    expect(unknown.map((a) => a.id).sort()).toEqual(["irgc", "mois", "sid"]);
    expect(chiefLabel(findEspionageAgency("sid")!, false)).toBe("미확인");
    expect(chiefLabel(findEspionageAgency("sid")!, true)).toBe("Unconfirmed");
    expect(chiefLabel(findEspionageAgency("cia")!, false)).toBe("John L. Ratcliffe");
  });

  it("카드 id 는 겹치지 않고 진영·분류·기관·거점을 모두 실제로 가리킨다", () => {
    const ids = ESPIONAGE_CARDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ESPIONAGE_CARDS.length).toBe(19);
    for (const card of ESPIONAGE_CARDS) {
      expect(ESPIONAGE_BLOCS.some((b) => b.id === card.bloc)).toBe(true);
      expect(ESPIONAGE_CATEGORIES.some((c) => c.id === card.category)).toBe(true);
      expect(card.agencies.length).toBeGreaterThan(0);
      for (const agencyId of card.agencies) {
        expect(findEspionageAgency(agencyId), `${card.id} → ${agencyId}`).not.toBeNull();
      }
      if (card.hubId) expect(findEspionageHub(card.hubId), `${card.id} → ${card.hubId}`).not.toBeNull();
      expect(card.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(card.title.ko.length).toBeGreaterThan(5);
      expect(card.title.en.length).toBeGreaterThan(5);
      expect(card.summary.ko.length).toBeGreaterThan(20);
      expect(card.summary.en.length).toBeGreaterThan(20);
    }
  });

  it("카드마다 확인된 사실 2건 이상, 미확인 경계 1건 이상, 1차 근거 2건 이상이 있다", () => {
    for (const card of ESPIONAGE_CARDS) {
      expect(card.verified.length, card.id).toBeGreaterThanOrEqual(2);
      expect(card.verified.length, card.id).toBeLessThanOrEqual(4);
      expect(card.unverified.length, card.id).toBeGreaterThanOrEqual(1);
      expect(card.sources.length, card.id).toBeGreaterThanOrEqual(2);
      for (const item of [...card.verified, ...card.unverified]) {
        expect(item.ko.length, card.id).toBeGreaterThan(10);
        expect(item.en.length, card.id).toBeGreaterThan(10);
      }
      for (const source of card.sources) {
        expect(source.url, card.id).toMatch(/^https?:\/\//);
        expect(source.org.length, card.id).toBeGreaterThan(0);
        expect(source.label.ko.length, card.id).toBeGreaterThan(3);
      }
    }
  });

  it("카드 사진은 Wikimedia Commons 주소·라이선스·출처 쪽이 있다", () => {
    for (const card of ESPIONAGE_CARDS) {
      const p = card.photo;
      expect(p.src, card.id).toMatch(/^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//);
      expect(p.pageUrl, card.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(p.license.length, card.id).toBeGreaterThan(2);
      expect(p.credit.length, card.id).toBeGreaterThan(1);
      expect(p.alt.ko.length, card.id).toBeGreaterThan(3);
      expect(p.alt.en.length, card.id).toBeGreaterThan(3);
    }
  });

  it("사진은 공개 라이선스만 쓴다 (Public domain · CC · OGL)", () => {
    for (const card of ESPIONAGE_CARDS) {
      expect(card.photo.license, card.id).toMatch(/^(Public domain|CC BY|CC BY-SA|CC0|OGL)/);
    }
  });

  it("진영별 카드 수와 필터 조합이 맞다", () => {
    expect(cardsForScope("all", "all")).toHaveLength(19);
    expect(cardsForScope("west", "all")).toHaveLength(6);
    expect(cardsForScope("neutral", "all")).toHaveLength(7);
    expect(cardsForScope("antiwest", "all")).toHaveLength(6);
    expect(cardsForScope("all", "mediation").map((c) => c.id)).toEqual([
      "uae-swap",
      "qatar-gaza",
      "turkey-istanbul",
      "vienna-iaea",
    ]);
    expect(cardsForScope("all", "cyber").map((c) => c.id)).toEqual([
      "west-covert-networks",
      "cn-mss-isf",
      "kp-rgb-it",
      "ai-cyber-ops",
    ]);
    expect(cardsForScope("all", "verify").map((c) => c.id)).toEqual([
      "west-chiefs-open",
      "india-raw",
      "singapore-sid",
      "ru-trio",
    ]);
    expect(cardsForScope("all", "counterintel")).toHaveLength(7);
    for (const bloc of ESPIONAGE_BLOCS) {
      for (const cat of ESPIONAGE_CATEGORIES) {
        for (const card of cardsForScope(bloc.id, cat.id)) {
          expect(card.bloc).toBe(bloc.id);
          expect(card.category).toBe(cat.id);
        }
      }
    }
  });

  it("기관별 카드와 단건 조회가 동작한다", () => {
    expect(cardsOfAgency("mi5").map((c) => c.id)).toContain("uk-iran-proxy");
    expect(cardsOfAgency("mit").length).toBeGreaterThanOrEqual(2);
    expect(findEspionageCard("uae-swap")?.bloc).toBe("neutral");
    expect(findEspionageCard("nope")).toBeNull();
    expect(findEspionageAgency("nope")).toBeNull();
    expect(findEspionageHub("vienna")?.lat).toBe(48.2082);
  });

  it("AI 어투 상투어·번역투가 카드 문구에 없다", () => {
    const all = JSON.stringify(ESPIONAGE_CARDS.map((c) => [c.title.ko, c.summary.ko, ...c.verified.map((v) => v.ko)]));
    for (const banned of ["혁신적", "압도적", "완벽한", "차세대", "강력한", "~를 통해", "를 통해", "첫째", "둘째"]) {
      expect(all, banned).not.toContain(banned);
    }
  });

  it("AI 악용 사이버 해킹 카드가 사이버 분류에 있고 공개 보안기관·위협인텔 기준을 밝힌다", () => {
    const card = findEspionageCard("ai-cyber-ops")!;
    expect(card.category).toBe("cyber");
    expect(card.bloc).toBe("antiwest");
    expect(card.summary.ko).toContain("확정 판결이 아닙니다");
    expect(card.sources.length).toBeGreaterThanOrEqual(4);
    // AI 피싱·딥페이크·자동 침투 문장이 사이버 분류로 매칭된다
    const hit = classifyEspionageCyber("Chinese AI-enabled cyberattack suspects linked to TA419 AI phishing");
    expect(hit?.category).toBe("cyber");
    expect(hit?.hit.tactic).toBe("phishing");
    expect(hit?.note.ko).toContain("확정 판결이 아닙니다");
    expect(classifyEspionageCyber("North Korean hackers use deepfake video calls in crypto theft")?.hit.tactic).toBe(
      "deepfake",
    );
    expect(classifyEspionageCyber("Minor road closure in Oslo")).toBeNull();
    expect(classifyEspionageCyber("AI chip sales grow in fourth quarter")).toBeNull();
  });
});
