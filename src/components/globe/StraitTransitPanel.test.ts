import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StraitTransitPanel } from "./StraitTransitPanel";
import { StraitTransitChip } from "@/components/StraitTransitChip";
import type { StraitTransitClientSnapshot } from "@/hooks/useStraitTransit";
import {
  STRAIT_TRANSIT_SOURCE_URL,
  buildStraitTransitSnapshot,
  shiftIsoDate,
  type StraitDailyRow,
} from "@/lib/straitTransit";

const LATEST = "2026-12-13";

/**
 * 2026-12-13 기준 호르무즈: 최근 7일은 하루 4척(유조선 1·화물선 3),
 * 직전 90일과 1년 전 같은 주는 하루 60척(유조선 30·화물선 30).
 * → total -93.3%, tanker -96.7%, cargo -90.0%, 급감 지수 96.7
 */
function hormuzRows(): StraitDailyRow[] {
  const rows: StraitDailyRow[] = [];
  const push = (offset: number, total: number, tanker: number) => {
    rows.push({
      portid: "chokepoint6",
      date: shiftIsoDate(LATEST, -offset),
      total,
      tanker,
      cargo: total - tanker,
    });
  };
  for (let o = 0; o <= 6; o += 1) push(o, 4, 1);
  for (let o = 7; o <= 96; o += 1) push(o, 60, 30);
  for (let o = 364; o <= 370; o += 1) push(o, 60, 30);
  return rows;
}

function snapshotFrom(rows: StraitDailyRow[]): StraitTransitClientSnapshot {
  const snap = buildStraitTransitSnapshot(rows);
  return {
    ok: true,
    loaded: true,
    straits: snap.straits,
    latestDate: snap.latestDate,
    latestAgeDays: snap.latestAgeDays,
    windowDays: snap.windowDays,
    baselineDays: snap.baselineDays,
    thresholds: snap.thresholds,
    source: snap.source,
    sourceUrl: snap.sourceUrl,
  };
}

function renderPanel(
  lang: "ko" | "en",
  snapshot: StraitTransitClientSnapshot,
  onGoToLocation?: (lat: number, lng: number) => void,
) {
  /* React SSR 은 이웃한 텍스트 노드 사이에 <!-- --> 를 넣는다 — 문구를 찾을 땐 걷어 낸다 */
  return renderToStaticMarkup(
    createElement(StraitTransitPanel, { lang, snapshot, onGoToLocation }),
  ).replace(/<!--\s*-->/g, "");
}

describe("StraitTransitPanel", () => {
  it("해협별 판정·7일 평균·기준선·유조선·화물선·출처 링크를 그린다", () => {
    const html = renderPanel("ko", snapshotFrom(hormuzRows()));
    expect(html).toContain("해협 통과량 급감 지수");
    expect(html).toContain("2026-12-13 기준");
    expect(html).toContain('data-strait-id="hormuz"');
    expect(html).toContain('data-strait-status="severe_drop"');
    expect(html).toContain("호르무즈 해협");
    expect(html).toContain("심각 급감");
    expect(html).toContain("유조선 -96.7%");
    expect(html).toContain("7일 일평균");
    expect(html).toContain(">4<");
    expect(html).toContain(">60<");
    expect(html).toContain("-93.3%");
    expect(html).toContain("-90.0%");
    expect(html).toContain("최신일 2026-12-13");
    expect(html).toContain(`href="${STRAIT_TRANSIT_SOURCE_URL}"`);
    expect(html).toContain("국제통화기금(IMF) 항만 물동량");
    expect(html).toContain("국제통화기금(IMF) 항만 물동량 ↗");
    // 자료가 없는 해협은 미확인으로 남는다
    expect(html).toContain('data-strait-status="unknown"');
    expect(html).toContain("이 해협의 국제통화기금(IMF) 항만 물동량 자료가 없습니다.");
  });

  it("해협마다 「과거 유사 사건 리플레이」가 접힌 단추로 붙고, 처음에는 본문을 그리지 않는다", () => {
    const html = renderPanel("ko", snapshotFrom(hormuzRows()));
    expect(html).toContain('data-strait-replay-toggle="hormuz"');
    expect(html.split('data-strait-replay-toggle="red_sea_suez"').length - 1).toBe(2);
    expect(html).toContain('data-strait-replay-toggle="malacca"');
    expect(html).toContain("과거 유사 사건 리플레이");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("data-strait-replay-body");
    expect(html).not.toContain("data-strait-replay-loading");
  });

  it("영어 화면에는 한국어가 새지 않는다", () => {
    const html = renderPanel("en", snapshotFrom(hormuzRows()));
    expect(html).toContain("Strait transit drop index");
    expect(html).toContain("Strait of Hormuz");
    expect(html).toContain("severe drop");
    expect(html).toContain("tanker -96.7%");
    expect(html).toContain("unverified");
    expect(html).toContain("Past similar event replay");
    expect(/[가-힣]/.test(html)).toBe(false);
  });

  it("상류가 실패하면 수치 없이 미확인 문구만 그린다", () => {
    const html = renderPanel("ko", {
      ...snapshotFrom([]),
      ok: false,
      straits: [],
    });
    expect(html).toContain("data-strait-transit-unverified");
    expect(html).toContain("확인할 수 없습니다");
    expect(html).not.toContain("data-strait-id=");
    expect(html).not.toContain("호르무즈");
  });

  it("불러오는 중에는 확인 중 문구만 그린다", () => {
    const html = renderPanel("ko", { ...snapshotFrom([]), loaded: false, ok: false });
    expect(html).toContain("확인하는 중");
    expect(html).not.toContain("data-strait-id=");
  });

  it("해협 줄은 지구본 이동 콜백을 받는 버튼이다", () => {
    let called: [number, number] | null = null;
    const html = renderToStaticMarkup(
      createElement(StraitTransitPanel, {
        lang: "ko",
        snapshot: snapshotFrom(hormuzRows()),
        onGoToLocation: (lat: number, lng: number) => {
          called = [lat, lng];
        },
      }),
    );
    expect(html).toContain("<button");
    expect(html).toContain("호르무즈 해협 쪽으로 옮깁니다");
    expect(called).toBeNull(); // SSR 렌더는 클릭하지 않는다
  });
});

describe("StraitTransitChip", () => {
  it("가장 심한 해협과 급감률을 짧게 보여준다", () => {
    const html = renderToStaticMarkup(
      createElement(StraitTransitChip, { lang: "ko", snapshot: snapshotFrom(hormuzRows()) }),
    );
    expect(html).toContain("해협 통과량");
    expect(html).toContain("호르무즈 -97%");
    expect(html).toContain("심각 급감");
    expect(html).toContain('data-strait-status="severe_drop"');
  });

  it("응답이 실패했거나 아직 안 왔으면 미확인·확인 중으로 둔다", () => {
    const failed = renderToStaticMarkup(
      createElement(StraitTransitChip, {
        lang: "ko",
        snapshot: { ...snapshotFrom([]), ok: false, straits: [] },
      }),
    );
    expect(failed).toContain("미확인");
    expect(failed).not.toContain("%");

    const loading = renderToStaticMarkup(
      createElement(StraitTransitChip, {
        lang: "en",
        snapshot: { ...snapshotFrom([]), loaded: false, ok: false, straits: [] },
      }),
    );
    expect(loading).toContain("checking");
  });

  it("자료가 있어도 모두 정상이면 정상이라고만 한다", () => {
    const rows: StraitDailyRow[] = [];
    for (let o = 0; o <= 96; o += 1) {
      rows.push({
        portid: "chokepoint6",
        date: shiftIsoDate(LATEST, -o),
        total: 60,
        tanker: 30,
        cargo: 30,
      });
    }
    const quiet = renderToStaticMarkup(
      createElement(StraitTransitChip, {
        lang: "en",
        snapshot: snapshotFrom(rows),
      }),
    );
    expect(quiet).toContain("normal");
    expect(quiet).toContain('data-strait-status="normal"');

    const noRows = renderToStaticMarkup(
      createElement(StraitTransitChip, { lang: "en", snapshot: snapshotFrom([]) }),
    );
    expect(noRows).toContain("unverified");
  });
});
