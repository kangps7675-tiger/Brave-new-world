import { describe, expect, it } from "vitest";
import { matchGazetteer, PLACE_TITLE_PHRASE_KO } from "@/lib/geo/gazetteer";
import { placeWordAllowed } from "@/lib/geo/ambiguousPlaceWords";
import { resolveStrikePlace } from "@/lib/strikePlaceMatch";
import { pointFitsTitleCountries } from "@/lib/news/titleCountryBounds";
import { fixKoreanTranslation } from "@/lib/news/translationKoPostEdit";

/* 2026-12-26 점검: 무료 번역의 유명인 이름 지어내기와, 흔한 낱말을 지명으로 읽은 핀 */

describe("흔한 낱말과 같은 지명은 그 지역 단서가 있어야 지명이다", () => {
  it("미얀마 기사의 tyre(타이어)는 레바논 티레가 아니다", () => {
    expect(matchGazetteer("Myanmar junta troops torch tyre shops in Sagaing village")).toBeNull();
    expect(resolveStrikePlace("Airstrike hits tyre factory near Mandalay")).toBeNull();
  });

  it("레바논 단서가 있으면 티레로 읽는다", () => {
    expect(matchGazetteer("Israeli strike hits Tyre in southern Lebanon")?.id).toBe("tyre");
    expect(resolveStrikePlace("Israeli drone strike hits a car in Tyre, south Lebanon")?.label).toBe("Tyre");
    expect(matchGazetteer("헤즈볼라 거점 티레에 공습")?.id).toBe("tyre");
  });

  it("아랍어 صور(사진들)는 레바논 단서 없이는 티레가 아니다", () => {
    expect(placeWordAllowed("صور", "صور من غزة بعد القصف")).toBe(false);
    expect(placeWordAllowed("صور", "غارة إسرائيلية على صور في جنوب لبنان")).toBe(true);
  });

  it("소총 이름 Kalashnikov는 이젭스크 핀이 아니다", () => {
    expect(matchGazetteer("Police seize Kalashnikov rifles in Sudan raid")).toBeNull();
    expect(matchGazetteer("Drone hits Kalashnikov Concern plant in Izhevsk")?.id).toBe("izhevsk");
  });

  it("말레이어 bandar(항구 도시)는 반다르압바스가 아니다", () => {
    expect(matchGazetteer("Flood hits Bandar Lampung")?.id).not.toBe("bandar abbas");
    expect(matchGazetteer("Iran navy drill off Bandar in Hormozgan")?.id).toBe("bandar abbas");
  });

  it("문맥을 못 보는 제목 일괄 치환은 tyre를 티레로 바꾸지 않는다", () => {
    const hits = PLACE_TITLE_PHRASE_KO.filter(([re]) => {
      re.lastIndex = 0;
      return re.test("burning tyre barricade");
    });
    expect(hits).toEqual([]);
  });
});

describe("제목이 가리킨 나라 밖 핀은 뗀다 — 전선 피드 나라를 더함", () => {
  it("미얀마 제목에 레바논 티레 좌표는 맞지 않는다", () => {
    expect(pointFitsTitleCountries("Myanmar military bombs village in Sagaing", 33.2704, 35.2038)).toBe(false);
    expect(pointFitsTitleCountries("Burma junta airstrike kills 12", 21.97, 96.08)).toBe(true);
  });

  it("파키스탄·아프가니스탄 국경 공습은 어느 쪽 상자에 있어도 맞다", () => {
    expect(pointFitsTitleCountries("Pakistan strikes Taliban hideouts in Afghanistan", 34.5, 69.2)).toBe(true);
  });

  it("한국어 「수단」(방법)은 수단 상자로 보지 않는다", () => {
    expect(pointFitsTitleCountries("외교적 수단으로 레바논 휴전 논의", 33.89, 35.5)).toBe(true);
  });
});

describe("무료 번역이 지어낸 유명인 이름", () => {
  it("북한 기사의 맨 Kim이 김연아로 나오면 김정은으로 고친다", () => {
    expect(fixKoreanTranslation("Kim oversees North Korea missile launch", "김연아, 북한 미사일 발사 참관")).toBe(
      "김정은, 북한 미사일 발사 참관",
    );
  });

  it("북한 맥락이 없으면 성씨만 남긴다", () => {
    expect(fixKoreanTranslation("Kim wins seat in by-election", "김연아 보궐선거에서 당선")).toBe("김 보궐선거에서 당선");
  });

  it("원문에 실제로 김연아가 나오면 그대로 둔다", () => {
    expect(fixKoreanTranslation("Kim Yuna to light Olympic torch", "김연아, 올림픽 성화 점화")).toBe("김연아, 올림픽 성화 점화");
  });

  it("Park이 박지성·박세리로 나오면 성씨만 남긴다", () => {
    expect(fixKoreanTranslation("Park says talks will resume", "박지성은 회담이 재개될 것이라고 말했다")).toBe(
      "박은 회담이 재개될 것이라고 말했다",
    );
  });
});
