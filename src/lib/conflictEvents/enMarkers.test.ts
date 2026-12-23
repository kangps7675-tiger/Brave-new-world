import { describe, expect, it } from "vitest";
import { buildConflictEventClusters, clusterToMarker } from "@/lib/conflictEvents/buildLayer";
import { dropKoreanSegments, hasHangul, mostlyKorean } from "@/lib/markerLang";
import type { NewsStreamItem } from "@/lib/news/types";
import type { ScoredEvent } from "@/data/eventTiers";

const HANGUL = /[\uac00-\ud7a3]/;

function newsItem(over: Partial<NewsStreamItem> & { id: string; title: string }): NewsStreamItem {
  return {
    link: `https://example.com/${over.id}`,
    source: "연합뉴스 북한",
    pubDate: "2026-12-13T12:20:00.000Z",
    theater: "korea",
    trustTier: 1,
    summary: "",
    ...over,
  } as NewsStreamItem;
}

/** 인제스트 워커가 만든 GDELT 포인트 — 제목 앞에 한국어 지명 라벨이 붙어 온다 */
function gdeltEvent(id: string, title: string): ScoredEvent {
  return {
    id,
    globalEventId: id,
    eventDate: null,
    country: null,
    lat: 50.45,
    lng: 30.52,
    category: "Strategic developments",
    severity: 2,
    goldsteinScale: -6,
    sourceUrl: `https://example.com/${id}`,
    title,
    createdAt: "2026-12-13T12:10:00.000Z",
    eventTier: "war",
    tensionScore: 30,
    greatPowerScope: null,
    importanceGrade: "B",
  } as unknown as ScoredEvent;
}

describe("markerLang", () => {
  it("한글 조각만 걷어내고 행위자 코드·영문 제목은 남긴다", () => {
    expect(
      dropKoreanSegments(
        "우크라이나 지정학 긴장 · 무력 충돌 · RUS · Kyiv car bombing kills ukrainian general",
      ),
    ).toBe("RUS · Kyiv car bombing kills ukrainian general");
  });

  it("남는 조각이 없으면 빈 문자열이다", () => {
    expect(dropKoreanSegments("우크라이나 지정학 긴장 · 무력 충돌")).toBe("");
    expect(dropKoreanSegments("[북한단신] 전국 370여개 농장에 기술학교 시범운영")).toBe("");
  });

  it("한글 낱자가 하나라도 있으면 hasHangul이 참이다", () => {
    expect(hasHangul("[북한단신] 전국 370여개")).toBe(true);
    expect(hasHangul("Missile strike kills three in Kyiv")).toBe(false);
    expect(hasHangul("")).toBe(false);
  });

  it("한글이 주를 이루는 제목만 mostlyKorean이다", () => {
    expect(mostlyKorean("우크라이나 전장에서 반격")).toBe(true);
    expect(mostlyKorean("NATO meets on Ukraine 지원")).toBe(false);
    expect(mostlyKorean("Missile strike kills three in Kyiv")).toBe(false);
  });
});

describe("EN 지구본 마커 제목", () => {
  const koreanHeadline = newsItem({
    id: "yonhap-1",
    title: "미사일 공격으로 키이우에서 3명 사망 missile",
    summary: "러시아군이 키이우를 겨냥해 미사일을 쐈다는 보도가 나왔습니다.",
  });

  it("한글이 남은 제목은 EN 클러스터에서 뺀다", () => {
    const ko = buildConflictEventClusters({ newsItems: [koreanHeadline], lang: "ko" });
    expect(ko.length).toBeGreaterThan(0);
    expect(ko.some((c) => HANGUL.test(c.title))).toBe(true);

    const en = buildConflictEventClusters({ newsItems: [koreanHeadline], lang: "en" });
    expect(en.length).toBe(0);
  });

  it("GDELT 라벨의 한국어 조각은 EN 마커 제목에서 사라진다", () => {
    const event = gdeltEvent(
      "gdelt-ukraine-1",
      "우크라이나 지정학 긴장 · 무력 충돌 · RUS · Kyiv car bombing kills ukrainian general",
    );
    const en = buildConflictEventClusters({ gdeltEvents: [event], lang: "en" });
    const enTitles = en.map((c) => clusterToMarker(c).titleEn);
    expect(enTitles.length).toBeGreaterThan(0);
    for (const title of enTitles) expect(HANGUL.test(title)).toBe(false);
    expect(enTitles[0]).toContain("Kyiv car bombing kills ukrainian general");

    // 한국어 화면에서는 원문 라벨을 그대로 쓴다
    const ko = buildConflictEventClusters({ gdeltEvents: [event], lang: "ko" });
    expect(ko.some((c) => HANGUL.test(c.title))).toBe(true);
  });

  it("한글 제목만 있는 GDELT 포인트는 EN에서 마커가 되지 않는다", () => {
    const koreanOnly = gdeltEvent("gdelt-kr-1", "[북한단신] 전국 370여개 농장에 기술학교 시범운영");
    expect(buildConflictEventClusters({ gdeltEvents: [koreanOnly], lang: "en" })).toHaveLength(0);
  });

  it("KO 클러스터의 마커 제목은 그대로 한글을 쓴다", () => {
    const clusters = buildConflictEventClusters({ gdeltEvents: [], newsItems: [koreanHeadline], lang: "ko" });
    const marker = clusterToMarker(clusters[0]!);
    expect(marker.titleKo).toBe("미사일 공격으로 키이우에서 3명 사망 missile");
  });
});
