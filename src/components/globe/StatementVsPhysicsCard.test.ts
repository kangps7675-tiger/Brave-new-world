import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SVP_INITIAL_VISIBLE, StatementVsPhysicsCard } from "./StatementVsPhysicsCard";
import {
  buildPreConflictConvergence,
  emptyPreConflictSnapshot,
  type PreConflictSnapshot,
} from "@/lib/preConflictConvergence";
import {
  buildStatementVsPhysics,
  type StatementDoc,
} from "@/lib/statementVsPhysics";
import type { MilitaryAircraft } from "@/data/geoTypes";

const NOW = Date.parse("2026-12-22T06:00:00Z");
const noop = () => {};

const calmDoc: StatementDoc = {
  id: "doc-tw-1",
  issuerId: "cn",
  kind: "statement",
  title: "Defence Ministry: drills near Taiwan Strait are routine and normal",
  titleKo: "국방부: 대만해협 훈련은 정례적이며 정상",
  url: "https://www.mod.gov.cn/example",
  publishedAt: "2026-12-22T03:00:00Z",
  summary: "The ministry said the patrol is a regular exercise.",
  tags: "taiwan",
  agency: "Ministry of National Defense",
};

function radarWithTaiwanAir() {
  const snap: PreConflictSnapshot = {
    ...emptyPreConflictSnapshot(NOW),
    adsbMil: {
      aircraft: [{ id: "a1", hex: "ae1", callsign: "J-16", lat: 24.5, lng: 119.5 } as unknown as MilitaryAircraft],
      observedAt: "2026-12-22T05:50:00Z",
    },
  };
  return buildPreConflictConvergence(snap);
}

function divergenceBoard() {
  return buildStatementVsPhysics({
    now: NOW,
    radar: radarWithTaiwanAir(),
    officialDocs: [calmDoc],
    portwatch: {
      transits: { "choke-taiwan": { recentAvg: 40, baselineAvg: 50, latestDate: "2026-12-20" } },
      latestDate: "2026-12-20",
      latestAgeDays: 2,
    },
  });
}

describe("StatementVsPhysicsCard — 「발표 vs 물리」 어긋남 카드 UI", () => {
  it("괴리 관측 행에 발표 원문 링크·물리 활성 신호·30일 배수(또는 기준선 미확보)를 나란히 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(StatementVsPhysicsCard, { board: divergenceBoard(), lang: "ko", onFlyTo: noop }),
    );
    expect(html).toContain("data-svp-card");
    expect(html).toContain("발표 vs 물리 · 어긋남 대조");
    expect(html).toContain("공개 발표 문구와 동시간대 물리 지표 간 괴리 관측");
    expect(html).toContain("예측 점수가 아닙니다");
    expect(html).toContain('data-svp-row="fp-taiwan-strait"');
    expect(html).toContain('data-svp-status="divergence"');
    expect(html).toContain("괴리 관측");
    expect(html).toContain("data-svp-statement");
    expect(html).toContain('href="https://www.mod.gov.cn/example"');
    expect(html).toContain("국방부: 대만해협 훈련은 정례적이며 정상 ↗");
    expect(html).toContain("data-svp-physical-axis");
    expect(html).toContain("data-svp-physical-state=\"active\"");
    expect(html).toContain("물리 측 · 활성 신호");
    // 해협 통항량 30일 배수 ×0.8 + 30일 이력이 없는 활성 축은 기준선 미확보
    expect(html).toContain('data-svp-baseline="chokepoint-transit"');
    expect(html).toContain("×0.8 · 30일 기준");
    expect(html).toContain("기준선 미확보");
    expect(html).toContain("data-svp-flyto=\"fp-taiwan-strait\"");
    // 괴리 관측 행이 가장 앞(01)
    expect(html.indexOf('data-svp-row="fp-taiwan-strait"')).toBeLessThan(html.indexOf('data-svp-row="fp-korea-nll"'));
  });

  it("발표 자료가 비면 대조 불가 · 데이터 미수신과 사유·확인 불가 축을 적는다", () => {
    const board = buildStatementVsPhysics({
      now: NOW,
      radar: buildPreConflictConvergence(emptyPreConflictSnapshot(NOW)),
      officialDocs: null,
    });
    const html = renderToStaticMarkup(createElement(StatementVsPhysicsCard, { board, lang: "ko" }));
    expect(html).toContain("대조 불가 · 데이터 미수신");
    expect(html).toContain("발표 자료(공식 문서) 미수신");
    expect(html).toContain("확인 불가:");
    expect(html).not.toContain('data-svp-status="divergence"');
  });

  it("처음에는 상위 6곳만 펼치고 나머지는 토글로 접는다", () => {
    const board = buildStatementVsPhysics({
      now: NOW,
      radar: buildPreConflictConvergence(emptyPreConflictSnapshot(NOW)),
      officialDocs: [],
    });
    const html = renderToStaticMarkup(createElement(StatementVsPhysicsCard, { board, lang: "ko" }));
    expect((html.match(/data-svp-row=/g) ?? []).length).toBe(SVP_INITIAL_VISIBLE);
    expect(html).toContain("data-svp-toggle");
    expect(html).toContain('data-svp-expanded="false"');
    expect(html).toContain("전체 21곳 보기");
  });

  it("영문 렌더와 금지 문구 부재를 함께 확인한다", () => {
    const html = renderToStaticMarkup(
      createElement(StatementVsPhysicsCard, { board: divergenceBoard(), lang: "en" }),
    );
    expect(html).toContain("Statement vs Physics · divergence check");
    expect(html).toContain("Gap observed");
    expect(html).toContain("Baseline not available");
    for (const word of ["거짓말", "음모", "매수", "매도", "추천", "확률"]) {
      expect(html).not.toContain(word);
    }
  });
});
