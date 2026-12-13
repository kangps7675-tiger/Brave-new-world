import { describe, expect, it } from "vitest";
import {
  dropUntranslatedHeroes,
  isUntranslatedForKorean,
  localizeCachedPayload,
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

  it("영문 모드는 손대지 않는다", () => {
    const bad = hero("ליטא: רחפן", "ליטא: רחפן");
    const p = payload(bad, [bad]);
    expect(localizeCachedPayload(p, "en")).toBe(p);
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
