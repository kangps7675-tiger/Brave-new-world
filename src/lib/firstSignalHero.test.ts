import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  FIRST_SIGNAL_EMPTY,
  FIRST_SIGNAL_EMPTY_NOTE,
  FIRST_SIGNAL_KICKER,
  focusForSignal,
  pickFirstSignalHero,
  signalAgeLabel,
  signalKindLabel,
  type FirstSignalHeroModel,
} from "@/lib/firstSignalHero";
import type { LeadLagSignal } from "@/lib/marketLeadLag";
import { FirstSignalHeroView } from "@/components/globe/FirstSignalHero";

const NOW = Date.UTC(2026, 11, 20, 0, 30);

function sig(over: Partial<LeadLagSignal> = {}): LeadLagSignal {
  return {
    id: "chokepoint:choke-hormuz",
    kind: "chokepoint",
    tags: ["hormuz", "iran", "oman", "qatar", "uae", "saudi", "iraq"],
    subjects: ["hormuz", "iran", "oman", "qatar", "uae", "saudi", "iraq"],
    actions: [],
    terms: [],
    label: "호르무즈 통항 −23.5%",
    detail: "최근 7일 일평균 20.1척 · 기준선 26.3척 대비 −23.5% (2026-12-19 기준)",
    statement: "호르무즈 해협 통항 7일 평균이 기준선 26.3척 대비 −23.5%(20.1척)입니다.",
    source: "IMF PortWatch",
    at: NOW - 3 * 3_600_000,
    tone: "alert",
    weight: 23.5,
    url: null,
    ...over,
  };
}

describe("pickFirstSignalHero — 히어로에 세울 신호 1건", () => {
  it("신호가 없으면 null — 문장이나 좌표를 지어내지 않는다", () => {
    expect(pickFirstSignalHero([], { now: NOW, lang: "ko" })).toBeNull();
  });

  it("무게가 가장 큰 신호를 고른다", () => {
    const heavier = sig({ id: "power:uk", kind: "power", label: "영국 전력 +45.0%", weight: 45 });
    const lighter = sig({ id: "dispatch:bis-1", kind: "dispatch", label: "[BIS] 수출통제", weight: 40 });
    const model = pickFirstSignalHero([lighter, heavier], { now: NOW, lang: "ko" });
    expect(model?.signal.id).toBe("power:uk");
    expect(model?.label).toBe("영국 전력 +45.0%");
  });

  it("무게가 같으면 더 최근 신호를 고른다", () => {
    const older = sig({ id: "a", at: NOW - 5 * 3_600_000, weight: 25 });
    const newer = sig({ id: "b", at: NOW - 30 * 60_000, weight: 25 });
    expect(pickFirstSignalHero([older, newer], { now: NOW, lang: "ko" })?.signal.id).toBe("b");
  });

  it("출처·경과 시간·문장을 그대로 싣는다", () => {
    const model = pickFirstSignalHero([sig()], { now: NOW, lang: "ko" });
    expect(model).not.toBeNull();
    expect(model!.source).toBe("IMF PortWatch");
    expect(model!.ageLabel).toBe("3시간 전");
    expect(model!.detail).toContain("2026-12-19 기준");
    expect(model!.statement).toContain("호르무즈 해협");
    expect(model!.url).toBeNull();
  });

  it("영어로 고르면 종류 이름이 영어다", () => {
    const model = pickFirstSignalHero([sig()], { now: NOW, lang: "en" });
    expect(model?.kindLabel).toBe("Strait transit");
    expect(model?.ageLabel).toBe("3h ago");
  });
});

describe("focusForSignal — 지구본이 날아갈 좌표", () => {
  it("해협 신호는 그 해협의 주체 좌표를 쓴다", () => {
    expect(focusForSignal(sig())).toEqual({ lat: 26.6, lng: 56.3 });
  });

  it("전력·EU 가스 신호는 도시·국가 중심이 아니라 실제 시설 좌표로 간다", () => {
    const uk = sig({
      id: "power:uk",
      kind: "power",
      tags: ["united-kingdom", "europe"],
      subjects: ["united-kingdom", "europe"],
    });
    expect(focusForSignal(uk)).toEqual({ lat: 52.2145, lng: 1.6189 });
    const de = sig({
      id: "power:de",
      kind: "power",
      tags: ["germany", "europe"],
      subjects: ["germany", "europe"],
    });
    expect(focusForSignal(de)).toEqual({ lat: 51.0375, lng: 6.6161 });
    const gas = sig({
      id: "energy:eu-gas",
      kind: "energy",
      tags: ["europe", "germany", "france", "italy", "netherlands"],
      subjects: ["europe", "germany", "france", "italy", "netherlands"],
    });
    expect(focusForSignal(gas)).toEqual({ lat: 52.6156531, lng: 8.492527 });
  });

  it("속보(전선) 신호는 주체 핵심어의 좌표를 쓴다", () => {
    const frontline = sig({
      id: "frontline:1",
      kind: "frontline",
      subjects: ["russia", "ukraine"],
      tags: ["russia", "ukraine", "strike"],
      actions: ["strike"],
      label: "Example Wire · 키이우 공습",
      source: "Example Wire",
      weight: 22,
    });
    expect(focusForSignal(frontline)).toEqual({ lat: 55.75, lng: 37.6 });
  });

  it("일반 주체(미국)만 있는 공식 문서도 좌표가 있다", () => {
    const dispatch = sig({
      id: "dispatch:ofac-1",
      kind: "dispatch",
      subjects: ["united-states"],
      tags: ["united-states", "sanctions"],
      badge: "OFAC",
    });
    expect(focusForSignal(dispatch)).toEqual({ lat: 38.9, lng: -77.0 });
  });

  it("주체·핵심어에 좌표가 없는 거시 신호는 null — 이동 버튼을 달지 않는다", () => {
    const macro = sig({
      id: "macro:move",
      kind: "macro",
      subjects: [],
      tags: [],
      terms: ["fed"],
      label: "채권 변동성 MOVE 112.0",
      source: "ICE BofA MOVE 지수",
      at: NOW,
    });
    expect(focusForSignal(macro)).toBeNull();
  });
});

describe("signalAgeLabel — 신호 기준 시각에서 지금까지", () => {
  it("분·시간·일로 적는다", () => {
    expect(signalAgeLabel(NOW - 20_000, NOW, false)).toBe("방금");
    expect(signalAgeLabel(NOW - 45 * 60_000, NOW, false)).toBe("45분 전");
    expect(signalAgeLabel(NOW - 3 * 3_600_000, NOW, false)).toBe("3시간 전");
    expect(signalAgeLabel(NOW - 2 * 86_400_000, NOW, false)).toBe("2일 전");
  });

  it("영어 표기", () => {
    expect(signalAgeLabel(NOW - 20_000, NOW, true)).toBe("just now");
    expect(signalAgeLabel(NOW - 45 * 60_000, NOW, true)).toBe("45m ago");
    expect(signalAgeLabel(NOW - 3 * 3_600_000, NOW, true)).toBe("3h ago");
    expect(signalAgeLabel(NOW - 2 * 86_400_000, NOW, true)).toBe("2d ago");
  });

  it("기준 시각이 없으면 null", () => {
    expect(signalAgeLabel(null, NOW, false)).toBeNull();
    expect(signalAgeLabel(undefined, NOW, false)).toBeNull();
    expect(signalAgeLabel(Number.NaN, NOW, false)).toBeNull();
  });

  it("미래 시각은 0으로 눌러 「방금」으로만 적는다", () => {
    expect(signalAgeLabel(NOW + 5 * 60_000, NOW, false)).toBe("방금");
  });
});

describe("signalKindLabel", () => {
  it("공식 원문은 배지를 함께 적는다", () => {
    expect(signalKindLabel(sig({ kind: "dispatch", badge: "BIS" }), "ko")).toBe("공식 원문 · BIS");
    expect(signalKindLabel(sig({ kind: "dispatch" }), "ko")).toBe("공식 원문");
  });

  it("종류마다 한국어·영어 이름이 있다", () => {
    expect(signalKindLabel(sig({ kind: "energy" }), "ko")).toBe("에너지");
    expect(signalKindLabel(sig({ kind: "energy" }), "en")).toBe("Energy");
    expect(signalKindLabel(sig({ kind: "frontline" }), "ko")).toBe("속보");
    expect(signalKindLabel(sig({ kind: "treasury" }), "en")).toBe("Treasury auction");
  });
});

describe("FirstSignalHeroView — 화면 문구", () => {
  function model(over: Partial<FirstSignalHeroModel> = {}): FirstSignalHeroModel {
    return {
      ...pickFirstSignalHero([sig()], { now: NOW, lang: "ko" })!,
      ...over,
    };
  }

  function render(props: Parameters<typeof FirstSignalHeroView>[0]) {
    return renderToStaticMarkup(createElement(FirstSignalHeroView, props));
  }

  it("지구본 히어로 — 라벨·출처·경과 시간·이동 버튼", () => {
    const html = render({ model: model(), en: false, variant: "globe", onGoToSignal: () => {} });
    expect(html).toContain('data-first-signal-hero="globe"');
    expect(html).toContain('data-first-signal-state="signal"');
    expect(html).toContain("핵심 선행 신호");
    expect(html).toContain("호르무즈 통항 −23.5%");
    expect(html).toContain("IMF PortWatch · 3시간 전");
    expect(html).toContain("지구본에서 보기 →");
    expect(html).toContain('data-first-signal-go-to="globe"');
  });

  it("영어 화면은 같은 자리에 영어 문구", () => {
    const html = render({
      model: pickFirstSignalHero([sig()], { now: NOW, lang: "en" }),
      en: true,
      variant: "globe",
      onGoToSignal: () => {},
    });
    expect(html).toContain("Lead signal");
    expect(html).toContain("Show on globe →");
  });

  it("좌표가 없는 신호에는 이동 버튼이 없다", () => {
    const noFocus = model({ focus: null });
    const html = render({ model: noFocus, en: false, variant: "globe", onGoToSignal: () => {} });
    expect(html).toContain("호르무즈 통항 −23.5%");
    expect(html).not.toContain("data-first-signal-go-to");
    expect(html).not.toContain("지구본에서 보기");
  });

  it("빈 상태 — 지어내지 않고 「현재 최신 급변 신호 감시 중」만 적는다", () => {
    const ko = render({ model: null, en: false, variant: "globe", onGoToSignal: () => {} });
    expect(ko).toContain('data-first-signal-state="empty"');
    expect(ko).toContain("현재 최신 급변 신호 감시 중");
    expect(ko).not.toContain("data-first-signal-go-to");
    expect(ko).not.toContain("data-first-signal-label");

    const en = render({ model: null, en: true, variant: "globe", onGoToSignal: () => {} });
    expect(en).toContain("Watching for the latest lead signal");
  });

  it("폰 히어로 — 종이 결, 「지도에서 보기」 버튼", () => {
    const html = render({ model: model(), en: false, variant: "mobile", onGoToSignal: () => {} });
    expect(html).toContain('data-first-signal-hero="mobile"');
    expect(html).toContain("호르무즈 통항 −23.5%");
    expect(html).toContain("최근 7일 일평균 20.1척");
    expect(html).toContain("지도에서 보기 →");
    expect(html).toContain('data-first-signal-go-to="map"');
  });

  it("폰 빈 상태도 같은 문구를 쓴다", () => {
    const html = render({ model: null, en: false, variant: "mobile", onGoToSignal: () => {} });
    expect(html).toContain('data-first-signal-state="empty"');
    expect(html).toContain("현재 최신 급변 신호 감시 중");
    expect(html).not.toContain("data-first-signal-go-to");
  });

  it("빈 상태 문구 상수는 한국어·영어가 모두 있다", () => {
    expect(FIRST_SIGNAL_EMPTY.ko).toBe("현재 최신 급변 신호 감시 중");
    expect(FIRST_SIGNAL_EMPTY.en.length).toBeGreaterThan(0);
    expect(FIRST_SIGNAL_EMPTY_NOTE.ko.length).toBeGreaterThan(0);
    expect(FIRST_SIGNAL_KICKER.ko).toBe("핵심 선행 신호");
  });
});
