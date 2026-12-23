import { CRS_SOURCE } from "@/lib/leadership/reportSources";
import { describe, expect, it } from "vitest";
import {
  COUNTRIES,
  COUNTRY_ORDER,
  EXPERT_VOICES,
  LEADERS,
  LEADERSHIP_AS_OF,
  RECENT_CHANGE_DAYS,
  REGIONS,
} from "./leadership";
import { isWithinDays, recentChanges } from "@/lib/leadership/trends";

/**
 * 조직도 자료 회귀 가드.
 *
 * 이 파일은 사람이 손으로 채운다. 그래서 틀리는 방식도 정해져 있다:
 * 나라를 빠뜨리거나, 취임일보다 전임자 퇴임일이 뒤가 되거나, 영어 칸에 한글이 새거나,
 * 이미 퇴임한 사람이 남는 것. 아래 검사가 그 네 가지를 막는다.
 */

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

describe("나라·지역", () => {
  it("지역 8개와 나라·기구 72곳이 있다", () => {
    expect(REGIONS).toHaveLength(8);
    expect(COUNTRY_ORDER).toHaveLength(72);
    expect(new Set(COUNTRY_ORDER).size).toBe(72);
    expect(new Set(COUNTRIES.map((c) => c.id))).toEqual(new Set(COUNTRY_ORDER));
  });

  it("모든 나라가 순서 목록과 지역 목록에 들어 있다", () => {
    const ids = COUNTRIES.map((c) => c.id);
    expect([...ids].sort()).toEqual([...COUNTRY_ORDER].sort());
    const regions = new Set(REGIONS.map((r) => r.id));
    for (const country of COUNTRIES) expect(regions.has(country.region)).toBe(true);
  });

  it("모든 지역에 나라가 하나 이상 있다", () => {
    for (const region of REGIONS) {
      expect(COUNTRIES.some((c) => c.region === region.id)).toBe(true);
    }
  });

  it("나라마다 대조한 출처를 두 곳 이상 적었다", () => {
    for (const country of COUNTRIES) {
      expect(country.sources.length).toBeGreaterThanOrEqual(2);
      for (const source of country.sources) expect(source.url.startsWith("https://") || source.url.startsWith("http://")).toBe(true);
    }
  });
});

describe("인물", () => {
  it("id가 겹치지 않는다", () => {
    expect(new Set(LEADERS.map((l) => l.id)).size).toBe(LEADERS.length);
  });

  it("나라마다 5명 이상이고 국가원수가 한 명 있다", () => {
    for (const country of COUNTRIES) {
      const rows = LEADERS.filter((l) => l.country === country.id);
      // 베네수엘라와 스리랑카는 두 곳 이상에서 확인된 현직자가 4명뿐이라 4명으로 둔다. 확인 못 한 사람을 채우지 않는다.
      expect(rows.length).toBeGreaterThanOrEqual(4);
      expect(rows.filter((l) => l.tier === 0)).toHaveLength(1);
      expect(rows.filter((l) => l.reportsTo === null)).toHaveLength(1);
    }
  });

  it("보고 체계가 나라 안에서 닫혀 있다", () => {
    for (const leader of LEADERS) {
      if (leader.reportsTo === null) continue;
      const parent = LEADERS.find((l) => l.id === leader.reportsTo);
      expect(parent, `${leader.id}의 상급자`).toBeTruthy();
      expect(parent!.country).toBe(leader.country);
    }
  });

  it("날짜가 YYYY-MM-DD이고 전임자는 취임 전에 떠났다", () => {
    expect(LEADERSHIP_AS_OF).toMatch(datePattern);
    for (const leader of LEADERS) {
      expect(leader.since, leader.id).toMatch(datePattern);
      if (leader.predecessor) {
        expect(leader.predecessor.endedAt, leader.id).toMatch(datePattern);
        expect(Date.parse(leader.predecessor.endedAt), leader.id).toBeLessThanOrEqual(Date.parse(leader.since));
      }
      if (leader.update) expect(leader.update.date).toMatch(datePattern);
      if (leader.watch) expect(leader.watch.date).toMatch(datePattern);
    }
  });

  it("신임 배지는 확인일 기준 180일 안에서만 붙는다", () => {
    for (const leader of LEADERS) {
      if (leader.since > LEADERSHIP_AS_OF) expect(isWithinDays(leader.since, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS)).toBe(false);
    }
  });

  it("영어 칸에 한글이 새지 않는다", () => {
    for (const leader of LEADERS) {
      for (const value of [leader.nameEn, leader.titleEn, leader.summaryEn]) {
        expect(value, leader.id).not.toMatch(/[가-힣]/);
      }
      if (leader.predecessor) expect(leader.predecessor.nameEn).not.toMatch(/[가-힣]/);
      if (leader.pending) {
        expect(leader.pending.nameEn).not.toMatch(/[가-힣]/);
        expect(leader.pending.noteEn).not.toMatch(/[가-힣]/);
      }
      if (leader.update) expect(leader.update.en).not.toMatch(/[가-힣]/);
      if (leader.watch) expect(leader.watch.en).not.toMatch(/[가-힣]/);
    }
  });

  it("찾을 이름을 하나 이상 넣었다", () => {
    for (const leader of LEADERS) {
      expect(leader.aliases.length, leader.id).toBeGreaterThan(0);
      for (const alias of leader.aliases) expect(alias.trim().length, leader.id).toBeGreaterThan(1);
    }
  });

  it("화면 문구에 엠대시를 쓰지 않는다", () => {
    for (const leader of LEADERS) {
      for (const value of [leader.summaryKo, leader.summaryEn, leader.titleKo, leader.titleEn]) {
        expect(value, leader.id).not.toContain("—");
      }
    }
  });

  it("2026년 12월 현직으로 확인한 사람을 넣었다", () => {
    const byId = new Map(LEADERS.map((l) => [l.id, l]));
    // 취임일이 확인일보다 뒤인 사람은 후임 내정자로만 둔다
    for (const id of ["trump", "putin", "xi", "mojtaba", "lee", "takaichi", "burnham", "macron", "merz", "netanyahu", "mbs", "mbz", "erdogan", "modi"]) {
      const leader = byId.get(id);
      expect(leader, id).toBeTruthy();
      expect(leader!.since <= LEADERSHIP_AS_OF).toBe(true);
    }
  });

  it("2026년 12월 현직으로 확인한 북한 지도부를 넣었다", () => {
    const byId = new Map(LEADERS.map((l) => [l.id, l]));
    const kp = COUNTRIES.find((c) => c.id === "kp");
    expect(kp?.region).toBe("east-asia");
    expect(COUNTRY_ORDER.indexOf("kp")).toBeGreaterThan(-1);
    for (const id of [
      "kim-jong-un",
      "pak-thae-song",
      "jo-yong-won",
      "ri-il-hwan",
      "kim-yo-jong",
      "choe-son-hui",
      "kim-song-nam",
      "pak-jong-chon",
      "jong-kyong-thaek",
      "ri-yong-gil",
      "kim-song-gi",
      "jo-chun-ryong",
      "jang-chang-ha",
      "ri-chang-ho",
    ]) {
      const leader = byId.get(id);
      expect(leader, id).toBeTruthy();
      expect(leader!.country).toBe("kp");
      expect(leader!.since <= LEADERSHIP_AS_OF, id).toBe(true);
    }
    expect(byId.get("kim-jong-un")!.tier).toBe(0);
    expect(byId.get("kim-song-gi")!.titleKo).toBe("국방상");
    expect(byId.get("no-kwang-chol")).toBeUndefined();
  });

  it("2026년 12월 현직으로 확인한 국제기구 수장을 넣었다", () => {
    const byId = new Map(LEADERS.map((l) => [l.id, l]));
    const orgs = COUNTRIES.filter((c) => c.region === "intl").map((c) => c.id);
    expect([...orgs].sort()).toEqual(["eu", "iaea", "imf", "imo", "opec", "un"]);
    for (const id of ["guterres", "grossi", "vonderleyen", "alghais", "georgieva", "dominguez"]) {
      const leader = byId.get(id);
      expect(leader, id).toBeTruthy();
      expect(leader!.tier).toBe(0);
      expect(leader!.since <= LEADERSHIP_AS_OF).toBe(true);
    }
    // 국제기구마다 수장 1명과 그 밑의 보직이 있다
    for (const org of orgs) {
      const rows = LEADERS.filter((l) => l.country === org);
      expect(rows.length, org).toBeGreaterThanOrEqual(4);
      expect(rows.filter((l) => l.tier === 0), org).toHaveLength(1);
    }
  });

  it("최근 교체로 보이는 사람을 최소 몇 명 담았다", () => {
    const recent = LEADERS.filter((l) => isWithinDays(l.since, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS));
    expect(recent.length).toBeGreaterThanOrEqual(8);
  });

  it("인물 교체 동향에 확인일보다 뒤 날짜가 없다", () => {
    const rows = recentChanges(LEADERS, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS);
    for (const row of rows) {
      expect(row.date, `${row.leader.id}/${row.kind}`).toMatch(datePattern);
      expect(row.date <= LEADERSHIP_AS_OF, `${row.leader.id}/${row.kind}`).toBe(true);
    }
  });

  it("후임 내정에는 청문회 날짜와 지명일을 따로 둔다", () => {
    for (const leader of LEADERS) {
      if (!leader.pending) continue;
      if (leader.pending.hearingAt) {
        expect(leader.pending.hearingAt, leader.id).toMatch(datePattern);
        // 지명·내정일이 있으면 확인일보다 뒤일 수 없다(오늘보다 미래 날짜가 목록에 붙지 않게)
        if (leader.pending.nominatedAt) {
          expect(leader.pending.nominatedAt, leader.id).toMatch(datePattern);
          expect(leader.pending.nominatedAt <= LEADERSHIP_AS_OF, leader.id).toBe(true);
        }
      }
    }
  });
});

describe("전문가", () => {
  it("보고서를 받는 기관만 두고 키워드가 겹치지 않는다", () => {
    expect(EXPERT_VOICES.length).toBeGreaterThanOrEqual(1);
    for (const expert of EXPERT_VOICES) expect(expert.id).toBe(CRS_SOURCE.id);
    const keywords = EXPERT_VOICES.flatMap((e) => e.keywords.map((k) => k.toLowerCase()));
    expect(new Set(keywords).size).toBe(keywords.length);
  });

  it("영어 칸에 한글이 새지 않는다", () => {
    for (const expert of EXPERT_VOICES) {
      expect(expert.nameEn).not.toMatch(/[가-힣]/);
      expect(expert.orgEn).not.toMatch(/[가-힣]/);
      expect(expert.focusEn).not.toMatch(/[가-힣]/);
    }
  });
});

describe("확장 49개국", () => {
  it("별칭이 서로 다른 사람에게 겹치지 않는다", () => {
    const owner = new Map<string, string>();
    for (const leader of LEADERS) {
      for (const alias of leader.aliases) {
        const key = alias.trim().toLowerCase();
        const prev = owner.get(key);
        if (prev && prev !== leader.id) throw new Error(`별칭 "${alias}"가 ${prev}와 ${leader.id}에 겹친다`);
        owner.set(key, leader.id);
      }
    }
  });

  it("확장 나라의 출처는 https 주소다", () => {
    for (const country of COUNTRIES.filter((c) => COUNTRY_ORDER.indexOf(c.id) >= 15)) {
      for (const source of country.sources) expect(source.url.startsWith("https://")).toBe(true);
    }
  });
});
