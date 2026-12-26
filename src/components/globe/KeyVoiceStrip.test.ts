import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KeyVoiceStrip } from "./KeyVoiceStrip";
import type { KeyVoice } from "@/lib/leadership/keyVoices";

/**
 * 「핵심 인물」 줄의 화면 가드.
 *
 * 서버 렌더 한 번으로 두 언어를 모두 그려 본다. 여기서 보려는 것은 넷이다.
 *  - 이름·직책·출처·시각이 그대로 서는가
 *  - 좌표가 없는 사람은 인물 칸으로, 있는 사람은 사건으로 가는가
 *  - 영어 화면에 한국어가 새지 않는가
 *  - 「키맨」이라는 말을 쓰지 않는가(성별이 드러나는 이름 대신 핵심 인물)
 */

const NOW = Date.parse("2026-12-15T04:00:00Z");

function voice(over: Partial<KeyVoice> = {}): KeyVoice {
  return {
    leaderId: "miller",
    nameKo: "스티븐 밀러",
    nameEn: "Stephen Miller",
    titleKo: "대통령비서실장",
    titleEn: "White House Chief of Staff",
    countryId: "us",
    region: "americas",
    countryKo: "미국",
    countryEn: "United States",
    kind: "said",
    via: "name",
    rank: 3,
    headline: "백악관 비서실장 스티븐 밀러, 관세 확대를 예고했다",
    source: "Reuters",
    at: NOW - 30 * 60_000,
    url: "https://example.com/a",
    itemId: "a",
    lat: null,
    lng: null,
    mentions: 1,
    priorMentions: 0,
    surge: false,
    ...over,
  };
}

function render(lang: "ko" | "en", voices: KeyVoice[], total = voices.length) {
  return renderToStaticMarkup(
    createElement(KeyVoiceStrip, { voices, total, en: lang === "en", now: NOW, onOpenEvent: () => {} }),
  );
}

describe("핵심 인물 줄", () => {
  it("이름·직책·출처·시각을 그린다", () => {
    const html = render("ko", [voice()]);
    expect(html).toContain("핵심 인물");
    expect(html).toContain("스티븐 밀러");
    expect(html).toContain("대통령비서실장");
    expect(html).toContain("미국");
    expect(html).toContain("Reuters");
    expect(html).toContain("30분 전");
    expect(html).toContain("발언");
    expect(html).not.toContain("키맨");
  });

  it("좌표가 없으면 인물 칸으로 보낸다", () => {
    const html = render("ko", [voice()]);
    expect(html).toContain('href="/leadership?leader=miller"');
    expect(html).not.toContain("data-key-voice-row=\"button\"");
  });

  it("좌표가 있으면 사건을 여는 단추로 그린다", () => {
    const html = render("ko", [voice({ lat: 38.9, lng: -77.03 })]);
    expect(html).toContain("<button");
    expect(html).toContain("data-key-voice-row");
    expect(html).not.toContain('href="/leadership?leader=miller"');
  });

  it("급증은 건수와 함께 적는다", () => {
    const html = render("ko", [voice({ surge: true, mentions: 4, priorMentions: 1 })]);
    expect(html).toContain("급증");
    expect(html).toContain("4");
  });

  it("여러 명이면 지역이 겹치지 않게 선 목록을 그대로 쓴다", () => {
    const html = render("ko", [
      voice({ leaderId: "takaichi", nameKo: "다카이치 사나에", titleKo: "총리", countryKo: "일본", countryId: "jp" }),
      voice({ leaderId: "meloni", nameKo: "조르자 멜로니", titleKo: "총리", countryKo: "이탈리아", countryId: "it" }),
    ]);
    expect(html).toContain("다카이치 사나에");
    expect(html).toContain("조르자 멜로니");
    expect(html).toContain("일본");
    expect(html).toContain("이탈리아");
  });

  it("영어 화면에는 한국어가 없다", () => {
    const html = render("en", [
      voice({
        headline: "White House chief of staff Stephen Miller signals wider tariffs",
        surge: true,
        mentions: 3,
      }),
    ]);
    expect(html).toContain("KEY FIGURES");
    expect(html).toContain("Stephen Miller");
    expect(html).toContain("Spoke");
    expect(html).toContain("SURGE");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("사람이 없으면 아무것도 그리지 않는다", () => {
    expect(render("ko", [])).toBe("");
  });
});

describe("속보 데스크 연결", () => {
  const desk = readFileSync(new URL("./LiveFlashDesk.tsx", import.meta.url), "utf8");
  const drawer = readFileSync(new URL("./desk/SignalDrawerSections.tsx", import.meta.url), "utf8");
  const strip = readFileSync(new URL("./KeyVoiceStrip.tsx", import.meta.url), "utf8");

  it("하단 서랍 「자료·보고서」 → 「인물」 알약에 선다", () => {
    // 2026-12-26: 인물 탭은 우측 속보 창에서 하단 서랍으로 옮겼다
    expect(drawer).toContain("<KeyVoiceStrip");
    expect(drawer).toContain('showVoiceStrip = pill === "voices"');
    expect(drawer.indexOf('showVoiceStrip = pill === "voices"')).toBeLessThan(drawer.indexOf("<KeyVoiceStrip"));
    expect(desk).not.toContain("<KeyVoiceStrip");
  });

  it("카드에도 핵심 인물 표시를 단다", () => {
    expect(desk).toContain('en ? "KEY FIGURE" : "핵심 인물"');
  });

  it("성별이 드러나는 호칭을 쓰지 않는다", () => {
    const banned = ["키" + "맨", "key" + "man"];
    for (const source of [desk, strip]) {
      for (const word of banned) expect(source.toLowerCase()).not.toContain(word);
    }
  });
});
