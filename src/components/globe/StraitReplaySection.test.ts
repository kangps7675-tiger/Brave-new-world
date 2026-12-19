import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  replayStraitIdForTransit,
  StraitReplayBody,
  StraitReplaySection,
} from "./StraitReplaySection";
import { buildSeedFallbackReplay } from "@/lib/straitReplay/buildReplay";
import { buildReplayPayload } from "@/lib/straitReplay/buildReplay";
import { allStraitReplayI18nStrings } from "@/lib/straitReplay/i18n";
import type { StraitReplayResponse } from "@/lib/straitReplay/types";

/** React SSR 은 이웃한 텍스트 노드 사이에 <!-- --> 를 넣는다 — 문구를 찾을 땐 걷어 낸다 */
function clean(html: string): string {
  return html.replace(/<!--\s*-->/g, "");
}

function renderBody(lang: "ko" | "en", data: StraitReplayResponse): string {
  return clean(
    renderToStaticMarkup(createElement(StraitReplayBody, { lang, data })),
  );
}

describe("replayStraitIdForTransit", () => {
  it("통과량 패널 해협 id를 리플레이 해협 id로 잇는다", () => {
    expect(replayStraitIdForTransit("hormuz")).toBe("hormuz");
    expect(replayStraitIdForTransit("bab-el-mandeb")).toBe("red_sea_suez");
    expect(replayStraitIdForTransit("suez")).toBe("red_sea_suez");
    expect(replayStraitIdForTransit("malacca")).toBe("malacca");
    expect(replayStraitIdForTransit("unknown")).toBeNull();
  });
});

describe("StraitReplaySection", () => {
  it("접힌 채로는 안내 버튼만 그리고 본문·불러오기 문구를 그리지 않는다(지연 로딩)", () => {
    const html = clean(
      renderToStaticMarkup(
        createElement(StraitReplaySection, {
          lang: "ko",
          replayStraitId: "hormuz",
          open: false,
          onToggle: () => undefined,
        }),
      ),
    );
    expect(html).toContain('data-strait-replay="hormuz"');
    expect(html).toContain('data-strait-replay-open="false"');
    expect(html).toContain('data-strait-replay-toggle="hormuz"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("과거 유사 사건 리플레이");
    expect(html).not.toContain("data-strait-replay-body");
    expect(html).not.toContain("data-strait-replay-loading");
    expect(html).not.toContain("data-strait-replay-error");
  });

  it("영어로 접힌 화면에는 한국어가 새지 않는다", () => {
    const html = clean(
      renderToStaticMarkup(
        createElement(StraitReplaySection, {
          lang: "en",
          replayStraitId: "malacca",
          open: false,
          onToggle: () => undefined,
        }),
      ),
    );
    expect(html).toContain("Past similar event replay");
    expect(/[가-힣]/.test(html)).toBe(false);
  });

  it("펼쳤는데 아직 응답 전이면 불러오는 중 문구만 그린다", () => {
    const html = clean(
      renderToStaticMarkup(
        createElement(StraitReplaySection, {
          lang: "ko",
          replayStraitId: "hormuz",
          open: true,
          onToggle: () => undefined,
        }),
      ),
    );
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("data-strait-replay-loading");
    expect(html).toContain("이력 불러오는 중…");
    expect(html).not.toContain("data-strait-replay-body");
  });
});

describe("StraitReplayBody", () => {
  const seed = buildSeedFallbackReplay("hormuz", "hormuz-synth-001");

  it("한국어 본문은 사건·통행량·유가 반응·표본 부족·출처를 그린다", () => {
    const html = renderBody("ko", seed);
    expect(html).toContain("data-strait-replay-body");
    expect(html).toContain("과거 이력 기반 · 연관이며 인과 아님 · 표본 3");
    expect(html).toContain("data-strait-replay-sample");
    expect(html).toContain("샘플");
    expect(html).toContain("샘플 · 호르무즈 인근 선박 나포 보도");
    expect(html).toContain("통행량 변화 (이력)");
    expect(html).toContain("연동 자산 변화 (미 연준(세인트루이스 연은) 이력)");
    expect(html).toContain("선박 통행량");
    expect(html).toContain("브렌트유");
    expect(html).toContain("달러 인덱스");
    expect(html).toContain("표본 부족 (3건)");
    expect(html).toContain("유사 과거 사건");
    expect(html).toContain("data-strait-replay-similar-event=\"hormuz-synth-002\"");
    expect(html).toContain("사건일 전후 14일 통행 스크러버");
    expect(html).toContain("미 연준(세인트루이스 연은) ↗");
    expect(html).toContain("국제통화기금(IMF) 항만 물동량 ↗");
    expect(html).toContain("과거 이력의 연관 통계만 보여 주며");
    // 표본 3개라 중앙값·범위 대신 표본 부족만 적는다
    expect(html).toContain("data-strait-replay-insufficient");
    expect(html).not.toContain("n=3");
  });

  it("영어 본문에는 한국어가 새지 않고 출처 이름이 원문 기관명이다", () => {
    const html = renderBody("en", seed);
    expect(html).toContain("History-based · association, not causation · sample 3");
    expect(html).toContain("Sample");
    expect(html).toContain("Linked asset change (US Federal Reserve history)");
    expect(html).toContain("US Federal Reserve (St. Louis Fed) ↗");
    expect(html).toContain("Insufficient sample (3)");
    expect(html).toContain("Sample · reported vessel seizure near Hormuz");
    expect(/[가-힣]/.test(html)).toBe(false);
  });

  it("표본이 5 이상이면 중앙값과 범위를 숫자로 그린다", () => {
    const data: StraitReplayResponse = {
      ...seed,
      isSynthetic: false,
      distributions: seed.distributions.map((d) =>
        d.metric === "BZ" && d.horizon === "D+5"
          ? {
              ...d,
              sampleSize: 6,
              min: -1.24,
              median: 2.34,
              max: 5.61,
              points: [-1.24, 0, 1, 3, 4, 5.61],
              insufficient: false,
            }
          : d,
      ),
    };
    const html = renderBody("ko", data);
    expect(html).toContain('data-strait-replay-dist="BZ:D+5"');
    expect(html).toContain("+2.3%");
    expect(html).toContain("[-1.2%~+5.6%] n=6");
    expect(html).not.toContain("data-strait-replay-sample");
  });

  it("검토된 이력이 없으면 수치 없이 빈 상태 문구만 그린다", () => {
    const empty = buildReplayPayload({
      straitId: "malacca",
      events: [],
      traffic: [],
      outcomes: [],
    });
    const html = renderBody("ko", empty);
    expect(html).toContain("data-strait-replay-empty");
    expect(html).toContain("이 해협의 검토된 이력이 없습니다.");
    expect(html).not.toContain("data-strait-replay-distributions");
  });
});

describe("리플레이 출처 표기", () => {
  it("API 출처와 UI 문구에 생짜 FRED 약어를 쓰지 않는다", () => {
    const seed = buildSeedFallbackReplay("hormuz", "hormuz-synth-001");
    const fred = seed.attributions.find((a) => a.id === "fred");
    expect(fred).toBeDefined();
    expect(fred!.label).not.toBe("FRED");
    expect(fred!.label).toContain("Federal Reserve");
    for (const s of allStraitReplayI18nStrings()) {
      expect(s, s).not.toMatch(/\bFRED\b/);
    }
  });
});
