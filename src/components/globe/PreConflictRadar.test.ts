import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { latLngToCell } from "h3-js";
import { PreConflictRadar } from "./PreConflictRadar";
import { CrinkWatchWindow } from "./CrinkWatchWindow";
import {
  buildPreConflictConvergence,
  emptyPreConflictSnapshot,
  type PreConflictSnapshot,
} from "@/lib/preConflictConvergence";

const NOW = Date.parse("2026-12-20T06:00:00Z");
const noop = () => {};

function sampleRadar() {
  const hex = latLngToCell(24.5, 119.5, 4);
  const snap: PreConflictSnapshot = {
    ...emptyPreConflictSnapshot(NOW),
    adsbMil: { aircraft: [{ id: "a1", hex: "ae1", callsign: "RCH1", lat: 24.5, lng: 119.5 } as never], observedAt: "2026-12-20T05:40:00Z" },
    adsbEmergency: { aircraft: [], observedAt: null },
    gpsJam: { date: "2026-12-19", cells: [{ hex, ratio: 0.2, level: "high", total: 15 }] },
    exercises: [],
    navarea: [],
    bgpRouting: null,
    energyAnomalies: null,
    polymarket: null,
    kalshi: null,
    notam: null,
    news: [
      {
        id: "n1",
        title: "US embassy urges citizens to leave Taiwan",
        link: "https://example.org/n1",
        source: "Reuters",
        publisher: "Reuters",
        pubDate: "2026-12-19T20:00:00Z",
        theater: "china-taiwan",
        trustTier: 1,
      },
    ],
  };
  return buildPreConflictConvergence(snap);
}

describe("PreConflictRadar — 화약고 동시 징후 레이더 UI", () => {
  it("예측 점수가 아님을 명시하고, 활성 개수·확인 불가를 함께 적는다", () => {
    const html = renderToStaticMarkup(createElement(PreConflictRadar, { radar: sampleRadar(), lang: "ko", onFlyTo: noop }));
    expect(html).toContain("data-preconf-radar");
    expect(html).toContain("화약고 동시 징후 레이더");
    expect(html).toContain("예측 점수가 아닙니다");
    expect(html).toContain("확인 불가");
    expect(html).toContain("data-preconf-disclaimer");
    // 대만해협 3축 활성(군용기·GPS·공식 경보) · 훈련/NAVAREA 없음 · BGP/예측시장 미수신(2축)
    expect(html).toContain('data-preconf-row="fp-taiwan-strait"');
    expect(html).toContain("3/6 활성 · 확인 불가 2");
    // 활동 축이 많은 대만해협이 첫 줄
    expect(html.indexOf('data-preconf-row="fp-taiwan-strait"')).toBeLessThan(html.indexOf('data-preconf-row="fp-korea-nll"'));
    // 접힌 줄 안에 6축 근거와 지구본 이동 버튼
    expect(html).toContain('data-preconf-axis="military-air"');
    expect(html).toContain('data-preconf-axis-state="active"');
    expect(html).toContain('data-preconf-axis="market-move"');
    expect(html).toContain('data-preconf-axis-state="unknown"');
    expect(html).toContain('data-preconf-axis-state="clear"');
    expect(html).toContain("data-preconf-flyto=\"fp-taiwan-strait\"");
    expect(html).toContain("지구본에서 보기");
    // 6축 점 6개
    expect(html.match(/data-preconf-dot=/g)?.length).toBe(10 * 6);
    // 첫 줄은 활성이 있으면 펼쳐 둔다
    expect(html).toContain("open=\"\"");
  });

  it("자료가 없으면 모두 확인 불가로 그리고 0으로 적지 않는다", () => {
    const radar = buildPreConflictConvergence(emptyPreConflictSnapshot(NOW));
    const html = renderToStaticMarkup(createElement(PreConflictRadar, { radar, lang: "ko" }));
    expect(html).toContain("0/6 활성 · 확인 불가 6");
    expect(html).toContain("지금은 활성으로 잡힌 축이 있는 화약고가 없습니다");
    expect(html).not.toContain("지구본에서 보기");
  });

  it("영문 화면은 영어 라벨과 함께 나온다", () => {
    const html = renderToStaticMarkup(createElement(PreConflictRadar, { radar: sampleRadar(), lang: "en", onFlyTo: noop }));
    expect(html).toContain("Pre-Conflict Convergence Radar");
    expect(html).toContain("Not a probability score");
    expect(html).toContain("3/6 on · 2 unavailable");
    expect(html).toContain("Show on globe");
  });

  it("상황실 창 요약 탭 맨 위에 레이더가 들어간다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: true, onClose: noop, lang: "ko", news: null, quakes: null, now: NOW }),
    );
    expect(html).toContain("data-preconf-radar");
    expect(html).toContain("화약고 동시 징후 레이더");
    // 요약 탭 안에서 이슈 동향집보다 앞
    const radarAt = html.indexOf("data-preconf-radar");
    const digestAt = html.indexOf('data-crink-digest="summary"');
    expect(radarAt).toBeGreaterThan(-1);
    expect(digestAt).toBeGreaterThan(radarAt);
  });
});
