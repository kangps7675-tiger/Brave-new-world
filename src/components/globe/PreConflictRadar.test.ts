import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { latLngToCell } from "h3-js";
import { PRECONFLICT_INITIAL_VISIBLE, PreConflictRadar } from "./PreConflictRadar";
import { CrinkWatchWindow } from "./CrinkWatchWindow";
import {
  buildPreConflictConvergence,
  emptyPreConflictSnapshot,
  type PreConflictSnapshot,
} from "@/lib/preConflictConvergence";
import {
  buildMilitaryPrepositioning,
  emptyPrepositioningSnapshot,
  type PrepositioningSnapshot,
} from "@/lib/militaryPrepositioning";
import type { MilitaryAircraft } from "@/data/geoTypes";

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

function samplePrepositioning() {
  const planes = ["C17", "C17", "C5M"].map(
    (type, i) =>
      ({ id: `p${i}`, hex: `ae${i}`, callsign: `RCH${100 + i}`, lat: 24.5, lng: 119.5, type }) as unknown as MilitaryAircraft,
  );
  const snap: PrepositioningSnapshot = {
    ...emptyPrepositioningSnapshot(NOW),
    adsbMil: { aircraft: planes, observedAt: "2026-12-20T05:40:00Z" },
    adsbEmergency: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
  };
  return buildMilitaryPrepositioning(snap);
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
    // 6축 점 — 초기에는 상위 N곳만 그린다
    expect(html.match(/data-preconf-dot=/g)?.length).toBe(PRECONFLICT_INITIAL_VISIBLE * 6);
    // 첫 줄은 활성이 있으면 펼쳐 둔다
    expect(html).toContain("open=\"\"");
    // 화약고 21곳 중 상위 N곳만 보이고 나머지는 토글로 접혀 있다
    expect(html.match(/data-preconf-row=/g)?.length).toBe(PRECONFLICT_INITIAL_VISIBLE);
    expect(html).toContain("data-preconf-toggle");
    expect(html).toContain("전체 21곳 보기");
    expect(html).toContain('data-preconf-expanded="false"');
    expect(html).toContain("상위 8곳 표시 · 나머지 13곳 접힘");
  });

  it("토글을 열면 21곳 전부(쿠바·홍해·수왈키·파나마·센카쿠·카슈미르 포함)를 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(PreConflictRadar, { radar: sampleRadar(), lang: "ko", onFlyTo: noop, defaultExpanded: true }),
    );
    expect(html.match(/data-preconf-row=/g)?.length).toBe(21);
    expect(html.match(/data-preconf-dot=/g)?.length).toBe(21 * 6);
    expect(html).toContain("목록 접기");
    expect(html).toContain('data-preconf-expanded="true"');
    expect(html).toContain("전체 21곳 표시 중");
    for (const id of ["fp-cuba-caribbean", "fp-red-sea-bab-el-mandeb", "fp-panama-canal", "fp-east-china-sea", "fp-kashmir-loc"]) {
      expect(html).toContain(`data-preconf-row="${id}"`);
    }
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

  it("화약고 상세에 군사행동·침공 사전 준비 5조건 체크리스트와 전쟁사 반례 대조 버튼이 열린다", () => {
    const html = renderToStaticMarkup(
      createElement(PreConflictRadar, {
        radar: sampleRadar(),
        prepositioning: samplePrepositioning(),
        lang: "ko",
        onFlyTo: noop,
        onOpenWarHistory: noop,
      }),
    );
    expect(html).toContain('data-prepost-checklist="fp-taiwan-strait"');
    expect(html).toContain("군사행동·침공 사전 준비 조건");
    expect(html).toContain("확률 아님");
    // 대만해협: 항공·군수 물류만 관측(수송기 3대 ≥ 임계 3대), 나머지 4조건은 자료 없음 → 미관측
    expect(html).toContain('data-prepost-count="fp-taiwan-strait"');
    expect(html).toContain("관측 1/5 · 미관측 4");
    expect(html).toContain('data-prepost-row-count="fp-taiwan-strait"');
    expect(html).toContain("사전준비 1/5");
    expect(html).toContain('data-prepost-condition="airlift-logistics"');
    expect(html).toContain('data-prepost-status="observed"');
    expect(html).toContain('data-prepost-observed="true"');
    expect(html).toContain("항공·군수 물류 집결");
    expect(html).toContain("임계 3대 이상");
    expect(html).toContain("해상·상륙·초크포인트 통제");
    expect(html).toContain("공역 폐쇄·전자전 억제");
    expect(html).toContain("행정·외교·동원 공시");
    expect(html).toContain("시장 선행 반응");
    // 자료가 없는 조건은 0이 아니라 미관측으로 적는다
    expect(html).toContain('data-prepost-status="unknown"');
    expect(html).toContain("미관측 —");
    // 모든 화약고 상세에 「전쟁사 반례 대조」 버튼 — 초기 표시 N곳에 붙는다
    expect(html).toContain('data-prepost-warhistory="fp-taiwan-strait"');
    expect(html).toContain("전쟁사 반례 대조");
    expect(html.match(/data-prepost-warhistory=/g)?.length).toBe(PRECONFLICT_INITIAL_VISIBLE);
    // 전부 펼치면 21곳 모두 버튼이 붙는다
    const expandedHtml = renderToStaticMarkup(
      createElement(PreConflictRadar, {
        radar: sampleRadar(),
        prepositioning: samplePrepositioning(),
        lang: "ko",
        onOpenWarHistory: noop,
        defaultExpanded: true,
      }),
    );
    expect(expandedHtml.match(/data-prepost-warhistory=/g)?.length).toBe(21);
    expect(expandedHtml).toContain('data-prepost-warhistory="fp-cuba-caribbean"');
    // 방법론 각주 — 기준선 미보관·임계값·확률 아님
    expect(html).toContain("data-prepost-method");
    expect(html).toContain("확률이 아닙니다");
    expect(html).toContain("기준선을 보관하지 않아 절대 임계값");
    // 동시 징후 6축은 체크리스트 아래에 그대로 남는다
    expect(html).toContain("동시 징후 6축");
    expect(html.indexOf("data-prepost-checklist=\"fp-taiwan-strait\"")).toBeLessThan(
      html.indexOf('data-preconf-axis="military-air"'),
    );
  });

  it("영문 화면은 사전 준비 체크리스트와 반례 대조 버튼도 영어로 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(PreConflictRadar, {
        radar: sampleRadar(),
        prepositioning: samplePrepositioning(),
        lang: "en",
        onOpenWarHistory: noop,
      }),
    );
    expect(html).toContain("Military pre-positioning checklist");
    expect(html).toContain("observed 1/5 · no data 4");
    expect(html).toContain("Compare war-history counter-cases");
    expect(html).toContain("Airlift &amp; logistics buildup");
    expect(html).toContain("Not observed —");
    expect(html).toContain("Not a probability");
  });

  it("상황실 창(자료 수신 전)에도 사전 준비 체크리스트는 모든 조건을 미관측으로 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: true, onClose: noop, lang: "ko", news: null, quakes: null, now: NOW }),
    );
    expect(html).toContain("군사행동·침공 사전 준비 조건");
    expect(html).toContain("관측 0/5 · 미관측 5");
    expect(html).toContain("전쟁사 반례 대조");
    expect(html.match(/data-prepost-warhistory=/g)?.length).toBe(PRECONFLICT_INITIAL_VISIBLE);
  });
});

describe("PreConflictRadar — 지상 AIS 음영 교차 관측 표기", () => {
  function shadowPrepositioning() {
    const snap: PrepositioningSnapshot = {
      ...emptyPrepositioningSnapshot(NOW),
      exercises: [],
      navarea: [],
      ukmto: [],
      ais: {
        "fp-taiwan-strait": [
          { id: "v1", mmsi: "1", lat: 24.4, lng: 119.6, category: "commercial" } as never,
        ],
      },
      news: [],
    };
    return buildMilitaryPrepositioning(snap);
  }

  it("해안 화약고 AIS가 0~1척이면 교차 관측 표기를 함께 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(PreConflictRadar, {
        radar: sampleRadar(),
        prepositioning: shadowPrepositioning(),
        lang: "ko",
        onFlyTo: noop,
        defaultExpanded: true,
      }),
    );
    expect(html).toContain('data-prepost-ais-shadow="maritime-chokepoint"');
    expect(html).toContain("지상 AIS 음영");
    expect(html).toContain("교차 관측 중");
    expect(html).toContain("UKMTO·NAVAREA·선사 우회로 교차 관측");
  });

  it("영어 화면의 AIS 음영 표기에는 한글이 없다", () => {
    const html = renderToStaticMarkup(
      createElement(PreConflictRadar, {
        radar: sampleRadar(),
        prepositioning: shadowPrepositioning(),
        lang: "en",
        onFlyTo: noop,
        defaultExpanded: true,
      }),
    );
    expect(html).toContain("Terrestrial AIS shadow");
    expect(html).toContain("cross-observed via UKMTO");
  });
});
