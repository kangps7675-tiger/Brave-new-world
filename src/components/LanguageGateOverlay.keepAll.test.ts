import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  LANDING_HERO_COPY,
  LanguageGateOverlay,
  keepDottedPhrases,
} from "@/components/LanguageGateOverlay";

/**
 * 2026-12-30 실서버 확인 — 한국어 360° 랜딩 히어로 본문이 `15 / 분`, `있습니 / 다.`처럼
 * 낱말 중간에서 끊겼다(`word-break: normal` 기본값). 한국어 랜딩 전체에 `word-break: keep-all`을 걸어
 * 낱말 단위로만 줄을 바꾸고, 가운뎃점(·)은 단어결합자로 묶어 줄 첫머리에 떨어지지 않게 한다.
 * 영어 레이아웃은 손대지 않는다.
 */

function renderGate(lang: "ko" | "en"): string {
  return renderToStaticMarkup(
    createElement(LanguageGateOverlay, { lang, onSelect: () => undefined }),
  );
}

describe("랜딩 keep-all 줄바꿈", () => {
  it("한국어 랜딩 컨테이너는 break-keep(word-break: keep-all) + break-words를 쓴다", () => {
    const ko = renderGate("ko");
    expect(ko).toMatch(/class="[^"]*\bbreak-keep\b[^"]*\bbreak-words\b[^"]*"/);
  });

  it("영어 랜딩에는 keep-all을 걸지 않는다 — 영어 레이아웃은 그대로다", () => {
    const en = renderGate("en");
    expect(en).not.toContain("break-keep");
    expect(en).toContain("Infra. Conflict. Markets.");
  });

  it("히어로 본문은 낱말 안에서 끊기지 않는다 — 「15분」·「있습니다.」가 그대로 이어진다", () => {
    const ko = renderGate("ko");
    // 가운뎃점은 단어결합자(U+2060)로 앞뒤 글자와 묶여 있다
    const dotted = LANDING_HERO_COPY.ko.body.replace(/·/g, "\u2060·\u2060")
      .replace(/&/g, "&amp;");
    expect(ko).toContain(dotted);
    expect(ko).toContain("15분 봉 차트 월");
    expect(ko).toContain("한 터미널에 다 있습니다.");
  });

  it("keepDottedPhrases — 가운뎃점 앞뒤에만 단어결합자를 넣는다", () => {
    expect(keepDottedPhrases("21곳·폴리마켓·칼시")).toBe(
      "21곳\u2060·\u2060폴리마켓\u2060·\u2060칼시",
    );
    expect(keepDottedPhrases("낱말만 있으면 그대로")).toBe("낱말만 있으면 그대로");
  });
});
