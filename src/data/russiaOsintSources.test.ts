import { describe, expect, it } from "vitest";
import {
  RUSSIA_CYBER_ACTORS,
  RUSSIA_CYBER_TARGET_LABEL,
  RUSSIA_OSINT_SOURCES,
  RUSSIA_OSINT_SOURCE_QUERIES,
  isVerifiedRussiaOsintSource,
  russiaOsintSourceById,
  russiaOsintSourcesByCategory,
  type RussiaOsintSourceCategory,
} from "./russiaOsintSources";

const CATEGORIES: RussiaOsintSourceCategory[] = [
  "think-tank",
  "sanctions",
  "macro",
  "cyber",
  "africa-syria",
  "arctic",
  "space",
];

describe("russiaOsintSources", () => {
  it("id가 겹치지 않고 주소가 http(s)다", () => {
    const ids = RUSSIA_OSINT_SOURCES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of RUSSIA_OSINT_SOURCES) {
      expect(s.url, s.id).toMatch(/^https?:\/\//);
      expect(s.homepage, s.id).toMatch(/^https?:\/\//);
      expect(s.licenseNote.length, s.id).toBeGreaterThan(5);
    }
  });

  it("모든 범주에 소스가 있다", () => {
    for (const c of CATEGORIES) {
      expect(russiaOsintSourcesByCategory(c).length, c).toBeGreaterThan(0);
    }
  });

  it("브리프·추가 승인 축의 핵심 소스가 들어 있다", () => {
    const ids = new Set(RUSSIA_OSINT_SOURCES.map((s) => s.id));
    for (const id of [
      "isw-russia",
      "csis-russia",
      "rusi",
      "chatham-house-russia",
      "ofac-recent-actions",
      "eu-sanctions-map",
      "cbr-key-rate",
      "cbr-rss",
      "cisa-advisories",
      "ncsc-news",
      "africa-corps-query",
      "syria-med-logistics-query",
      "arctic-nsr-query",
      "asat-kosmos-query",
      "celestrak-active",
      "ural-crude-query",
      "russia-circumvention-payments",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("직접 확인한 소스는 날짜가 있고, 막힌 소스는 날짜 없이 이유를 적는다", () => {
    const verified = RUSSIA_OSINT_SOURCES.filter(isVerifiedRussiaOsintSource);
    expect(verified.length).toBeGreaterThanOrEqual(12);
    for (const s of verified) expect(s.verifiedAt, s.id).toBe("2026-12-20");
    const blocked = RUSSIA_OSINT_SOURCES.filter((s) => s.verifiedAt === null);
    expect(blocked.length).toBeGreaterThan(0);
    for (const s of blocked) {
      expect(`${s.noteKo} ${s.noteEn}`).toMatch(/403|404|Google News|질의|query/i);
    }
  });

  it("상업 이용 가부가 정해져 있다", () => {
    const allowed = new Set(["allowed", "attribution", "link-only", "unknown"]);
    for (const s of RUSSIA_OSINT_SOURCES) {
      expect(allowed.has(s.commercialUse), s.id).toBe(true);
    }
    // 미 연방정부 공개물(OFAC·CISA)만 allowed로 둔다
    for (const s of RUSSIA_OSINT_SOURCES) {
      if (s.commercialUse === "allowed") expect(s.org).toMatch(/Treasury|Cybersecurity|Bureau/i);
    }
  });

  it("Google News 질의는 news.google.com RSS 주소다", () => {
    expect(RUSSIA_OSINT_SOURCE_QUERIES.length).toBeGreaterThanOrEqual(10);
    for (const s of RUSSIA_OSINT_SOURCE_QUERIES) {
      expect(s.kind).toBe("google-news");
      expect(s.url.startsWith("https://news.google.com/rss/search?q="), s.id).toBe(true);
    }
  });

  it("사이버 행위자 공개 귀속에 GRU·SVR 별칭이 있다", () => {
    const ids = RUSSIA_CYBER_ACTORS.map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(["sandworm", "apt28", "apt29", "other-gru-svr"]));
    const sandworm = RUSSIA_CYBER_ACTORS.find((a) => a.id === "sandworm")!;
    expect(sandworm.aliases).toContain("sandworm");
    expect(sandworm.attributionEn).toMatch(/GRU/);
    const apt29 = RUSSIA_CYBER_ACTORS.find((a) => a.id === "apt29")!;
    expect(apt29.aliases).toContain("apt29");
    expect(apt29.attributionEn).toMatch(/SVR/);
    expect(Object.keys(RUSSIA_CYBER_TARGET_LABEL)).toEqual(
      expect.arrayContaining(["energy", "telecom", "government", "defense"]),
    );
  });

  it("id로 찾는다", () => {
    expect(russiaOsintSourceById("ofac-recent-actions")?.kind).toBe("rss");
    expect(russiaOsintSourceById("nope")).toBeUndefined();
  });
});
