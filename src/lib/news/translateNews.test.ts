import { describe, expect, it, vi } from "vitest";

/**
 * 번역 제공자는 부른다 — 시험에서는 네트워크를 타지 않도록 가짜로 바꾼다.
 * `fail`이 켜지면 번역기가 실패한 경우(원문이 그대로 돌아옴)를 흉내 낸다.
 */
const translateState = vi.hoisted(() => ({ fail: false }));

vi.mock("@/lib/translateProviders", () => ({
  // translateGuard가 요금 대상인지 가릴 때 읽는다. 시험에서는 공식 키가 없는 쪽으로 둔다.
  configuredProviders: () => ["gtx"],
  translateWithProviders: async (text: string) =>
    translateState.fail ? null : { text: `English rendering of ${text.length} chars`, provider: "mock" },
}));

import {
  dropUntranslatedForEnglish,
  dropUntranslatedHeroes,
  isUntranslatedForEnglish,
  isUntranslatedForKorean,
  localizeCachedPayload,
  translateNewsStreamPayload,
} from "@/lib/news/translateNews";
import type { HeroBreakingItem, NewsStreamPayload, NewsStreamItem } from "@/lib/news/types";

const hero = (title: string, titleKo?: string) => ({ id: title, title, titleKo }) as unknown as HeroBreakingItem;
const payload = (h: HeroBreakingItem | null, flash: HeroBreakingItem[]) =>
  ({ hero: h, flashHeroes: flash, verified: [], stateMedia: [] }) as unknown as NewsStreamPayload;

describe("한국어 머리기사: 번역 안 된 외국어 제외", () => {
  it("히브리어 원문이 한국어 칸에 그대로 남으면 번역 안 된 것으로 본다", () => {
    expect(isUntranslatedForKorean(hero("ליטא: רחפן לא מזוהה", "ליטא: רחפן לא מזוהה"))).toBe(true);
  });

  it("한글 제목과 영문 제목은 그대로 둔다", () => {
    expect(isUntranslatedForKorean(hero("Drone over Lithuania", "리투아니아 상공 드론"))).toBe(false);
    expect(isUntranslatedForKorean(hero("Ukraine strikes refinery"))).toBe(false);
  });

  it("머리기사가 걸리면 번역된 다음 속보로 대신한다", () => {
    const bad = hero("ליטא: רחפן", "ליטא: רחפן");
    const good = hero("Drone over Lithuania", "리투아니아 상공 드론");
    const out = dropUntranslatedHeroes(payload(bad, [bad, good]));
    expect(out.hero).toBe(good);
    expect(out.flashHeroes).toEqual([good]);
  });

  it("대신할 속보가 없으면 머리기사를 비운다", () => {
    const bad = hero("ליטא: רחפן", "ליטא: רחפן");
    expect(dropUntranslatedHeroes(payload(bad, [bad])).hero).toBeNull();
  });

  it("문제가 없으면 같은 객체를 돌려준다", () => {
    const good = hero("Drone over Lithuania", "리투아니아 상공 드론");
    const p = payload(good, [good]);
    expect(dropUntranslatedHeroes(p)).toBe(p);
  });
});

describe("캐시 사본 정리 — 번역은 기다리지 않는다", () => {
  const item = (id: string, title: string, titleKo?: string) =>
    ({ id, title, titleKo, link: "", source: "", pubDate: "" }) as unknown as NewsStreamItem;

  it("한국어 사본은 그대로 돌려준다(네트워크 없음)", () => {
    const p = {
      ...payload(null, []),
      verified: [item("a", "Drone over Lithuania", "리투아니아 상공 드론")],
    } as NewsStreamPayload;
    expect(localizeCachedPayload(p, "ko")).toBe(p);
  });

  it("영문 사본에 남은 한글 제목은 응답 전에 빼고, 영문뿐이면 같은 객체를 돌려준다", () => {
    const bad = hero("김정은의 '무한신뢰' 강경호는 누구?…", undefined);
    const dropped = localizeCachedPayload(payload(bad, []), "en");
    expect(dropped.hero).toBeNull();

    const good = hero("Drone over Lithuania", undefined);
    const clean = payload(good, [good]);
    expect(localizeCachedPayload(clean, "en")).toBe(clean);
  });

  it("저장된 번역의 흔한 오역은 다시 번역하지 않고 바로잡는다", () => {
    const p = {
      ...payload(null, []),
      verified: [
        item(
          "a",
          "Mohammed Bin Salman Cancels G20 Summit Trip: 8 outlets compared",
          "모하메드 빈 살만, G20 정상회담 취소: 8개 매장 비교",
        ),
      ],
    } as NewsStreamPayload;
    const out = localizeCachedPayload(p, "ko");
    expect(out.verified[0].titleKo).toBe("모하메드 빈 살만, G20 정상회담 취소: 8개 매체 비교");
    expect(out.verified[0].title).toBe("Mohammed Bin Salman Cancels G20 Summit Trip: 8 outlets compared");
  });

  it("읽을 수 없는 머리기사는 목록을 건드리지 않고 머리기사만 비운다", () => {
    const bad = hero("ליטא: רחפן", "ליטא: רחפן");
    const p = {
      ...payload(bad, [bad]),
      verified: [item("a", "Drone over Lithuania")],
    } as NewsStreamPayload;
    const out = localizeCachedPayload(p, "ko");
    expect(out.hero).toBeNull();
    expect(out.verified).toHaveLength(1);
  });
});

describe("영문 화면 — 한글·외국어 제목 격리", () => {
  const item = (id: string, title: string) =>
    ({ id, title, link: "", source: "", pubDate: "" }) as unknown as NewsStreamItem;

  it("한글·히브리어 제목은 영문 화면에서 읽을 수 없는 제목이다", () => {
    expect(isUntranslatedForEnglish({ title: "김정은의 '무한신뢰' 강경호는 누구?…" })).toBe(true);
    expect(isUntranslatedForEnglish({ title: "53 בני אדם חולצו מהשריפה במגדל בירושלים" })).toBe(true);
    expect(isUntranslatedForEnglish({ title: "Экс‑чиновнику дали 14 лет" })).toBe(true);
  });

  it("영문 제목은 숫자가 많아도 그대로 둔다", () => {
    expect(isUntranslatedForEnglish({ title: "G20: 3 dead, 12 missing after blast" })).toBe(false);
    expect(isUntranslatedForEnglish({ title: "Iran's armed forces say 3 more oilers ablaze" })).toBe(
      false,
    );
  });

  it("목록에서는 그 기사만 빼고 영문 기사는 남긴다", () => {
    const p = {
      ...payload(null, []),
      verified: [
        item("ko", "김정은의 '무한신뢰' 강경호는 누구?…"),
        item("en", "Russian strikes kill 4 in Dnipro region"),
        item("he", "שריפה בבניין במרכז ירושלים"),
      ],
      stateMedia: [item("ko2", "北, 한미NCG회의 거론…")],
    } as NewsStreamPayload;
    const out = dropUntranslatedForEnglish(p);
    expect(out.verified.map((i) => i.id)).toEqual(["en"]);
    expect(out.stateMedia).toHaveLength(0);
  });

  it("머리기사가 한글이면 남은 타전 중 첫 번째로 대신한다", () => {
    const bad = hero("김정은의 '무한신뢰' 강경호는 누구?…", undefined);
    const good = hero("Western leaders denounce Putin over Ukraine", undefined);
    const out = dropUntranslatedForEnglish(payload(bad, [good]) as NewsStreamPayload);
    expect(out.hero?.title).toContain("Western leaders");
  });

  it("옮길 수 있으면 영문으로 옮기고, 원문은 titleKo에 남긴다", async () => {
    const p = {
      ...payload(null, []),
      verified: [item("ko", "김정은, 시진핑에 지진피해 위로전문")],
    } as NewsStreamPayload;
    const out = await translateNewsStreamPayload(p, "en");
    expect(out.verified[0].title).toContain("English rendering");
    expect(out.verified[0].titleKo).toBe("김정은, 시진핑에 지진피해 위로전문");
  });

  it("번역기가 실패하면 그 기사는 영문 화면에서 뺀다", async () => {
    translateState.fail = true;
    try {
      const p = {
        ...payload(null, []),
        verified: [item("ko", "북, 식품안전법 존재 첫 확인"), item("en", "Oil steady near four-month lows")],
      } as NewsStreamPayload;
      const out = await translateNewsStreamPayload(p, "en");
      expect(out.verified.map((i) => i.id)).toEqual(["en"]);
    } finally {
      translateState.fail = false;
    }
  });
});
