import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BreakingFlashBanner, activateFlashBanner } from "@/components/globe/FlashAlertOverlay";
import type { FlashAlert } from "@/lib/flashAlert";

function convergenceAlert(tier: "elevated" | "critical"): FlashAlert {
  return {
    id: `breaking:1000:${tier}`,
    kind: "breaking",
    title: "[대만해협 · 수렴 경보] 3개 독립 축 동시 이상 (항공·해상 · 예측시장 · 공식발표)",
    text: "최근 48시간, 대만해협 권역에서 3개 독립 축의 관측 신호가 같은 시점에 잡혔습니다.",
    source: "CrossCheckGlobe 수렴 레이더",
    category: "convergence",
    market: null,
    macro: null,
    marketSurge: null,
    lat: 24.5,
    lng: 119.5,
    at: 1_000,
    theaterConvergence: {
      flashpointId: "fp-taiwan-strait",
      flashpointNameKo: "대만해협",
      flashpointNameEn: "Taiwan Strait",
      tier,
      axisCount: tier === "critical" ? 4 : 3,
      axisLabelsKo: tier === "critical" ? ["항공·해상", "GPS", "예측시장", "공식발표"] : ["항공·해상", "예측시장", "공식발표"],
      axisLabelsEn: tier === "critical" ? ["Air·sea", "GPS", "Prediction market", "Official"] : ["Air·sea", "Prediction market", "Official"],
      titleKo: "[대만해협 · 수렴 경보] 3개 독립 축 동시 이상 (항공·해상 · 예측시장 · 공식발표)",
      titleEn: "[Taiwan Strait · Convergence alert] 3 independent axes active (Air·sea · Prediction market · Official)",
      factKo: "항공·해상 — 군용기 1대 · 예측시장 — 24시간 변동 마켓 1개 · 공식발표 — 공식 경보 매칭 1건",
      factEn: "Air·sea — 1 military aircraft · Prediction market — 1 market moved in 24h · Official — 1 official-alert match",
    },
  };
}

function render(lang: "ko" | "en", alert: FlashAlert): string {
  return renderToStaticMarkup(
    createElement(BreakingFlashBanner, {
      lang,
      alert,
      chips: [],
      sparkline: null,
      onOpen: () => undefined,
      onDismiss: () => undefined,
    }),
  );
}

describe("FlashAlertOverlay — 전선 수렴 경보 배너", () => {
  it("3축 elevated — 수렴 경보 배지, 축 칩, 관측 사실만 표시 문구", () => {
    const html = render("ko", convergenceAlert("elevated"));
    expect(html).toContain('data-flash-convergence="true"');
    expect(html).toContain('data-flash-convergence-tier="elevated"');
    expect(html).toContain("수렴 경보");
    expect(html).not.toContain("고강도");
    expect(html).toContain("항공·해상");
    expect(html).toContain("예측시장");
    expect(html).toContain("공식발표");
    expect(html).toContain("독립 축 3개");
    expect(html).toContain("관측 사실과 축 이름만 표시");
    expect(html).toContain("지구본에서 보기 →");
    // 예측·확률·매매 문구가 없다
    expect(html).not.toMatch(/전쟁 확률|확률|임박|매수|매도/);
  });

  it("4축 이상 critical — 고강도 배지와 붉은 테두리", () => {
    const html = render("ko", convergenceAlert("critical"));
    expect(html).toContain('data-flash-convergence-tier="critical"');
    expect(html).toContain("수렴 경보 · 고강도");
    expect(html).toContain("독립 축 4개");
    expect(html).toContain("border-red-400/70");
    expect(html).toContain('data-flash-badge-tone="convergence"');
  });

  it("영어 화면은 축 이름·제목·사실을 영어로만 그린다", () => {
    const html = render("en", convergenceAlert("elevated"));
    expect(html).toContain("CONVERGENCE");
    expect(html).toContain("Taiwan Strait · Convergence alert");
    expect(html).toContain("Air·sea");
    expect(html).toContain("Prediction market");
    expect(html).toContain("Observed facts and axis names only");
    expect(html).toContain("Show on globe →");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("배너를 누르면 그 화약고 좌표로 지구본을 옮긴다 — 사건 파일은 열지 않는다", () => {
    const onFlyTo = vi.fn();
    const onOpenBreakingDossier = vi.fn();
    activateFlashBanner(convergenceAlert("elevated"), { onFlyTo, onOpenBreakingDossier });
    expect(onFlyTo).toHaveBeenCalledWith(24.5, 119.5);
    expect(onOpenBreakingDossier).not.toHaveBeenCalled();
  });
});
