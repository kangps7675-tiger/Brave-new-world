import { describe, expect, it } from "vitest";
import { COUNTRY_BRIEF_PROFILES, COUNTRY_PROFILE_BY_CODE } from "./profiles";
import { COUNTRY_CODES } from "./types";

/**
 * 아홉 나라가 같은 무게로 서 있는지 확인한다.
 * 한국을 기준으로 다른 나라를 끼워 맞추는 표현이 다시 들어오면 여기서 멈춘다.
 */

const copyOf = (p: (typeof COUNTRY_BRIEF_PROFILES)[number]): string[] => {
  const out = [p.name.ko, p.name.en];
  for (const axis of p.axes) {
    out.push(axis.title.ko, axis.title.en, axis.why.ko, axis.why.en, axis.watch.ko, axis.watch.en, axis.risk.ko, axis.risk.en);
  }
  return out;
};

describe("나라 프로파일", () => {
  it("지원하는 아홉 나라가 모두 있고, 코드가 겹치지 않는다", () => {
    expect(COUNTRY_BRIEF_PROFILES.map((p) => p.code)).toEqual([...COUNTRY_CODES]);
    for (const code of COUNTRY_CODES) {
      expect(COUNTRY_PROFILE_BY_CODE[code].code).toBe(code);
    }
  });

  it("한국은 다른 나라와 같은 자리에 있고, 자기 엔진을 그대로 쓴다", () => {
    const kr = COUNTRY_PROFILE_BY_CODE.KR;
    expect(kr.engine).toBe("korea-brief");
    expect(kr.fullPage).toBe("/korea");
    // 갈래는 엔진이 만든다 — 여기서 따로 적지 않는다(같은 재료를 두 번 만들지 않는다)
    expect(kr.axes).toHaveLength(0);
  });

  it("한국 밖 여덟 나라는 각자 세 갈래를 갖고, 갈래마다 전선·낱말·문서 규칙이 있다", () => {
    for (const profile of COUNTRY_BRIEF_PROFILES) {
      if (profile.code === "KR") continue;
      expect(profile.axes).toHaveLength(3);
      expect(new Set(profile.axes.map((a) => a.id)).size).toBe(3);
      for (const axis of profile.axes) {
        expect(axis.theaters.length).toBeGreaterThan(0);
        expect(axis.words.length).toBeGreaterThan(4);
        expect(axis.doc.words.length).toBeGreaterThan(0);
        expect(axis.doc.issuers.length).toBeGreaterThan(0);
        expect(axis.title.ko.length).toBeGreaterThan(1);
        expect(axis.title.en.length).toBeGreaterThan(1);
      }
    }
  });

  it("모든 낱말은 소문자다 — 검색 글자와 그대로 맞춰야 한다", () => {
    for (const profile of COUNTRY_BRIEF_PROFILES) {
      for (const axis of profile.axes) {
        for (const word of axis.words) {
          expect(word).toBe(word.toLowerCase());
        }
      }
    }
  });

  it("한국 밖 나라 문장에 한국을 기준으로 삼는 표현이 없다", () => {
    const banned = ["한국판", "korea식", "Korea-style", "한국식", "Global fallback", "global fallback"];
    for (const profile of COUNTRY_BRIEF_PROFILES) {
      for (const line of copyOf(profile)) {
        for (const word of banned) expect(line.includes(word)).toBe(false);
        if (profile.code !== "KR") expect(line.includes("한국")).toBe(false);
      }
    }
  });

  it("문장은 짧고 일상어다 — 엠대시·추정 꼬리표를 쓰지 않는다", () => {
    for (const profile of COUNTRY_BRIEF_PROFILES) {
      for (const line of copyOf(profile)) {
        expect(line.includes("—")).toBe(false);
        expect(line.includes("(추정)")).toBe(false);
        expect(line.includes("  ")).toBe(false);
      }
    }
  });

  it("나라는 저마다 다른 자리를 본다 — 지구본 이동 좌표가 겹치지 않는다", () => {
    const seen = new Set<string>();
    for (const profile of COUNTRY_BRIEF_PROFILES) {
      const key = `${profile.focus.lat.toFixed(1)}:${profile.focus.lng.toFixed(1)}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });
});
