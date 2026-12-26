import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  buildUnifiedPreEventTimeline,
  type UnifiedPreEventInput,
  type UnifiedPreEventTimeline,
} from "@/lib/unifiedPreEventTimeline";
import { UnifiedPreEventTimelineCard, timelineUtcStamp } from "./UnifiedPreEventTimelineCard";

/**
 * D-Day 역순 통합 징후 타임라인 카드 SSR.
 *  - 실제 관측 이벤트만 D-72h → D-0h 세로 타임라인으로 그린다.
 *  - 이벤트가 없는 축은 행으로 채우지 않고 「관측 이벤트가 없는 축」 줄로만 알린다.
 *  - null·깨진 입력이면 아무것도 그리지 않는다.
 */

const HOUR = 3_600_000;
const ANCHOR = Date.parse("2026-12-26T12:00:00Z");

function sampleEvents(): UnifiedPreEventInput[] {
  return [
    {
      id: "t-old",
      axis: "travel_advisory",
      at: ANCHOR - 60 * HOUR,
      title: "여행경보 검토 착수",
      source: "외교부",
      confirmation: "reported",
    },
    {
      id: "t-new",
      axis: "travel_advisory",
      at: ANCHOR - 52.4 * HOUR,
      title: "미국 국무부, 레바논 여행경보 Level 4로 상향",
      source: "미국 국무부",
      confirmation: "confirmed",
      url: "https://travel.state.gov/x",
    },
    {
      id: "r1",
      axis: "racetrack",
      at: ANCHOR - 14 * HOUR,
      title: "원형 체공 2대 관측",
      source: "ADS-B",
      confirmation: "reported",
    },
    {
      id: "m1",
      axis: "market_fear",
      at: ANCHOR - 0.5 * HOUR,
      title: "^VIX 전일 대비 +16.2% (31.40)",
      source: "Yahoo Finance",
      confirmation: "unconfirmed",
    },
  ];
}

function sampleTimeline(): UnifiedPreEventTimeline {
  return buildUnifiedPreEventTimeline(sampleEvents(), ANCHOR)!;
}

function html(
  timeline: UnifiedPreEventTimeline | null | undefined,
  lang: "ko" | "en" = "ko",
  extra: { title?: string; className?: string } = {},
): string {
  return renderToStaticMarkup(
    createElement(UnifiedPreEventTimelineCard, { timeline, lang, ...extra }),
  );
}

function countMatches(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

describe("UnifiedPreEventTimelineCard (SSR)", () => {
  it("null·undefined 나 깨진 입력이면 아무것도 그리지 않는다", () => {
    expect(html(null)).toBe("");
    expect(html(undefined)).toBe("");
    expect(
      html({ entries: null, buckets: null } as unknown as UnifiedPreEventTimeline),
    ).toBe("");
  });

  it("머리글에 창·독립 축 수·관측 건수와 요약을 적는다", () => {
    const out = html(sampleTimeline());
    expect(out).toContain("data-unified-timeline");
    expect(out).toContain('data-unified-timeline-state="live"');
    expect(out).toContain('data-distinct-axes="3"');
    expect(out).toContain('data-window-hours="72"');
    expect(out).toContain("D-DAY 역순 통합 징후 타임라인");
    expect(out).toContain("D-72h → D-0h · 독립 축 3개 · 관측 4건");
    expect(out).toContain("관측 이벤트 4건이 잡혔다");
  });

  it("관측된 이벤트만 D-72h → D-0h 세로 타임라인으로 그린다", () => {
    const out = html(sampleTimeline());
    // 버킷 라벨: 이른 것부터
    expect(out).toContain('data-timeline-bucket="D-60h"');
    expect(out).toContain('data-timeline-bucket="D-52h"');
    expect(out).toContain('data-timeline-bucket="D-14h"');
    expect(out).toContain('data-timeline-bucket="D-0h"');
    const order = ["D-60h", "D-52h", "D-14h", "D-0h"].map((label) =>
      out.indexOf(`data-timeline-bucket="${label}"`),
    );
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // 이벤트 행 수 = 관측 건수 (빈 축 행을 지어내지 않는다)
    expect(countMatches(out, "data-timeline-event")).toBe(4);

    // 축 라벨·확인 상태·사실·출처
    expect(out).toContain("여행경보 급상향");
    expect(out).toContain("원형 체공");
    expect(out).toContain("시장 공포 지표 급등");
    expect(out).toContain("미국 국무부, 레바논 여행경보 Level 4로 상향");
    expect(out).toContain("미국 국무부");
    expect(out).toContain(">확인<");
    expect(out).toContain(">보도<");
    expect(out).toContain(">미확인<");
    expect(out).toContain('data-confirmation="confirmed"');
    expect(out).toContain('data-axis="market_fear"');
    // 기준 시각에 가장 가까운 축 최신 이벤트 표시
    expect(countMatches(out, "축 최신")).toBe(3);
    expect(countMatches(out, 'data-axis-latest="false"')).toBe(1);
    // UTC 시각 표기
    expect(out).toContain("12-24 07:36 UTC");
    expect(out).toContain("12-26 11:30 UTC");
    // https 원문 링크만 링크로
    expect(out).toContain('href="https://travel.state.gov/x"');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
  });

  it("축별 대표 사실 한 줄을 확인 상태·출처와 함께 보여 준다", () => {
    const out = html(sampleTimeline());
    expect(out).toContain("data-timeline-axis-summary");
    // 기준 시각에 가까운 축 먼저: market_fear → racetrack → travel_advisory
    const idxMarket = out.indexOf('data-timeline-axis-summary-item="market_fear"');
    const idxRace = out.indexOf('data-timeline-axis-summary-item="racetrack"');
    const idxTravel = out.indexOf('data-timeline-axis-summary-item="travel_advisory"');
    expect(idxMarket).toBeGreaterThan(-1);
    expect(idxMarket).toBeLessThan(idxRace);
    expect(idxRace).toBeLessThan(idxTravel);
    // 대표 사실은 축의 가장 최근 이벤트(여행경보는 Level 4 상향) — 이전 이벤트가 아니다
    const travelSummary = out.slice(idxTravel, idxTravel + 400);
    expect(travelSummary).toContain("미국 국무부, 레바논 여행경보 Level 4로 상향");
    expect(travelSummary).toContain("D-52h");
    expect(travelSummary).toContain("확인");
  });

  it("관측 이벤트가 없는 축은 행으로 채우지 않고 꼬리 줄에만 적는다", () => {
    const out = html(sampleTimeline());
    expect(out).toContain("data-timeline-absent-axes");
    expect(out).toContain("관측 이벤트가 없는 축:");
    expect(out).toContain("BGP 라우팅 이상");
    expect(out).toContain("국영통신사 동시 논조 변화");
    // 빈 축 이름은 붙지만 이벤트 행으로 들어가지는 않는다
    expect(out).not.toContain('data-axis="bgp_anomaly"');
    expect(out).not.toContain('data-axis="state_media_shift"');
    // 타임라인 안에 없는 축은 data-timeline-event 로 그리지 않는다
    expect(countMatches(out, "data-timeline-event")).toBe(4);
  });

  it("관측된 이벤트가 하나도 없으면 빈 상태 문구만 그리고 축을 지어내지 않는다", () => {
    const empty = buildUnifiedPreEventTimeline([], ANCHOR)!;
    const out = html(empty);
    expect(out).toContain('data-unified-timeline-state="empty"');
    expect(out).toContain('data-distinct-axes="0"');
    expect(out).toContain("이 창에 관측된 이벤트가 없습니다");
    expect(out).not.toContain("data-timeline-bucket=");
    expect(out).not.toContain("data-timeline-event");
    expect(out).not.toContain("data-timeline-axis-summary-item");
    expect(out).toContain("관측 이벤트가 없는 축:");
    expect(countMatches(out, "관측 이벤트가 없는 축:")).toBe(1);
  });

  it("영어로 그리면 문구·라벨·확인 상태가 영어다", () => {
    const out = html(sampleTimeline(), "en");
    expect(out).toContain("D-DAY UNIFIED PRE-EVENT TIMELINE");
    expect(out).toContain("D-72h → D-0h · 3 axes · 4 observed");
    expect(out).toContain("Travel advisory escalation");
    expect(out).toContain("State media synchronized tone shift");
    expect(out).toContain(">Confirmed<");
    expect(out).toContain(">Reported<");
    expect(out).toContain(">Unconfirmed<");
    expect(out).toContain("latest for axis");
    expect(out).toContain("Axes with no observed event:");
    expect(out).toContain("does not establish causation or prediction");
    expect(out).not.toContain("여행경보 급상향");
  });

  it("제목과 className 을 바꿔 끼울 수 있다", () => {
    const out = html(sampleTimeline(), "ko", { title: "수렴 경보 D-0 타임라인", className: "mt-3" });
    expect(out).toContain("수렴 경보 D-0 타임라인");
    expect(out).toContain("mt-3");
    expect(out).not.toContain("D-DAY 역순 통합 징후 타임라인");
  });

  it("https 가 아닌 원문 주소는 링크로 그리지 않는다", () => {
    const timeline = buildUnifiedPreEventTimeline(
      [
        {
          id: "x",
          axis: "breaking_news",
          at: ANCHOR - 2 * HOUR,
          title: "속보 1건",
          source: "통신",
          url: "javascript:alert(1)",
        },
      ],
      ANCHOR,
    )!;
    const out = html(timeline);
    expect(out).not.toContain("<a ");
    expect(out).not.toContain("javascript:");
    expect(out).toContain("속보 1건");
  });

  it("UTC 시각 표기는 시간대와 무관하게 고정이다", () => {
    expect(timelineUtcStamp(Date.parse("2026-12-24T07:36:00Z"))).toBe("12-24 07:36 UTC");
    expect(timelineUtcStamp(Date.parse("2026-12-26T12:00:00Z"))).toBe("12-26 12:00 UTC");
  });
});
