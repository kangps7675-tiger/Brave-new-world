import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ConvergenceSpotlightView,
  SpotlightReticle,
  type ConvergenceSpotlightViewProps,
} from "@/components/globe/ConvergenceSpotlightOverlay";
import type { ConvergenceSpotlightTarget } from "@/lib/convergenceSpotlight";

const NOW = Date.UTC(2026, 11, 26, 12, 0, 0);

const TARGET: ConvergenceSpotlightTarget = {
  id: "breaking:1000:elevated",
  at: NOW - 5 * 60_000,
  lat: 24.5,
  lng: 119.5,
  flashpointId: "fp-taiwan-strait",
  nameKo: "대만해협",
  nameEn: "Taiwan Strait",
  tier: "elevated",
  axisCount: 3,
  axesKo: ["항공·해상", "예측시장", "공식발표"],
  axesEn: ["Air·sea", "Prediction market", "Official"],
  titleKo: "[대만해협 · 수렴 경보] 3개 독립 축 동시 이상",
  titleEn: "[Taiwan Strait · Convergence alert] 3 independent axes active",
  factKo: "항공·해상 — 군용기 1대",
  factEn: "Air·sea — 1 military aircraft",
};

function view(overrides: Partial<ConvergenceSpotlightViewProps> = {}): ConvergenceSpotlightViewProps {
  return {
    en: false,
    target: TARGET,
    active: false,
    showSoundToggle: true,
    soundOn: false,
    onToggle: () => undefined,
    onClose: () => undefined,
    onToggleSound: () => undefined,
    ...overrides,
  };
}

function html(props: Partial<ConvergenceSpotlightViewProps> = {}): string {
  return renderToStaticMarkup(createElement(ConvergenceSpotlightView, view(props)));
}

describe("ConvergenceSpotlight — 3축 이상 수렴 경보 알약", () => {
  it("대상이 없으면 아무것도 그리지 않는다", () => {
    expect(html({ target: null })).toBe("");
  });

  it("꺼져 있을 때는 알약 — 집중 조명 · 대상 이름 · 축 수", () => {
    const out = html();
    expect(out).toContain("data-convergence-spotlight-pill");
    expect(out).toContain("집중 조명");
    expect(out).toContain("대만해협");
    expect(out).toContain("3축");
    expect(out).toContain('aria-pressed="false"');
    expect(out).not.toContain("data-convergence-spotlight-dim");
    expect(out).not.toContain("data-convergence-spotlight-ring");
  });

  it("영어 모드 알약", () => {
    const out = html({ en: true });
    expect(out).toContain("Spotlight");
    expect(out).toContain("Taiwan Strait");
    expect(out).toContain("3 axes");
  });
});

describe("ConvergenceSpotlight — 켠 상태(Focus Dim)", () => {
  it("40% 디밍 레이어와 전술 그리드 링이 뜨고 지도 조작을 막지 않는다", () => {
    const out = html({ active: true });
    expect(out).toContain("data-convergence-spotlight-active=\"1\"");
    expect(out).toContain("data-convergence-spotlight-tier=\"elevated\"");
    expect(out).toContain("cv-convergence-spotlight-root pointer-events-none fixed inset-0 z-[10]");
    expect(out).toContain("cv-convergence-spotlight-dim");
    expect(out).toContain("cv-convergence-spotlight-ring");
    expect(out).toContain("<svg");
    expect(out).toContain("clipPath");
    expect(out).toContain("<pattern");
  });

  it("카드에 대상·활성 축 이름·관측 시각만 — 예측·매매 의견 없음", () => {
    const out = html({ active: true });
    expect(out).toContain("data-convergence-spotlight-card");
    expect(out).toContain("data-convergence-spotlight-name");
    expect(out).toContain("대만해협");
    expect(out).toContain("항공·해상");
    expect(out).toContain("예측시장");
    expect(out).toContain("공식발표");
    expect(out).toContain("독립 축 3개");
    expect(out).toContain("관측 ");
    expect(out).toContain("경보 후 30분간 열림");
    expect(out).toContain("관측 사실과 축 이름만 표시");
    // 닫기 단추와 끄기 단추
    expect(out).toContain("data-convergence-spotlight-close");
    expect(out).toContain('data-convergence-spotlight-toggle');
    expect(out).toContain("집중 조명 끄기");
  });

  it("데스크톱에서는 핑 소리 토글이 보이고, 모바일(무음 강제)에서는 토글 자체가 없다", () => {
    const desktop = html({ active: true, showSoundToggle: true, soundOn: false });
    expect(desktop).toContain("핑 소리 OFF");
    expect(desktop).toContain('data-convergence-spotlight-sound="off"');

    const desktopOn = html({ active: true, showSoundToggle: true, soundOn: true });
    expect(desktopOn).toContain("핑 소리 ON");
    expect(desktopOn).toContain('data-convergence-spotlight-sound="on"');

    const mobile = html({ active: true, showSoundToggle: false });
    expect(mobile).not.toContain("data-convergence-spotlight-sound");
    expect(mobile).not.toContain("핑 소리");
  });

  it("영어 모드 카드", () => {
    const out = html({ active: true, en: true });
    expect(out).toContain("Exit spotlight");
    expect(out).toContain("3 independent axes");
    expect(out).toContain("Observed facts and axis names only");
    expect(out).toContain("Air·sea");
    expect(out).toContain("Ping sound OFF");
  });

  it("critical 등급은 data 속성에 그대로 남는다", () => {
    const out = html({ active: true, target: { ...TARGET, tier: "critical", axisCount: 4 } });
    expect(out).toContain('data-convergence-spotlight-tier="critical"');
    expect(out).toContain("독립 축 4개");
  });
});

describe("SpotlightReticle — 얇은 전술 그리드 링", () => {
  it("원형 포커스 창·격자 패턴·12눈금·중심 조준 표식을 그린다", () => {
    const out = renderToStaticMarkup(createElement(SpotlightReticle, { uid: "test" }));
    expect(out).toContain('viewBox="0 0 400 400"');
    expect(out).toContain('id="ccg-spot-grid-test"');
    expect(out).toContain('id="ccg-spot-clip-test"');
    expect(out).toContain('stroke-dasharray="2 6"');
    const lines = out.match(/<line /g) ?? [];
    // 12눈금 + 십자 점선 2 + 중심 조준 4
    expect(lines.length).toBe(18);
    const circles = out.match(/<circle /g) ?? [];
    // clip·바깥 링·점선 링·안쪽 링·중심 원
    expect(circles.length).toBe(5);
  });
});
