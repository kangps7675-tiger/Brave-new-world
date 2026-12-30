import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  PreEventTimeScrubberView,
  collectReplayEvents,
  type PreEventTimeScrubberViewProps,
} from "@/components/globe/PreEventTimeScrubber";
import {
  filterEventsAtReplayCursor,
  type ReplayTimelineEvent,
} from "@/lib/timelineReplay";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 26, 12, 0, 0);

const EVENTS: ReplayTimelineEvent[] = [
  { id: "breaking:e1", kind: "breaking", timestampMs: NOW - 60 * HOUR, title: "Old strike report", lat: 1, lng: 2 },
  { id: "ukmto:e2", kind: "ukmto", timestampMs: NOW - 10 * HOUR, title: "Attack · Hormuz", lat: 26.4, lng: 56.6 },
  { id: "breaking:e3", kind: "breaking", timestampMs: NOW - 2 * HOUR, title: "Fresh tanker strike", lat: 24.5, lng: 119.5 },
  { id: "travel:e4", kind: "travel", timestampMs: NOW - 1 * HOUR, title: "이란 · 여행경보 상향", precision: "day" },
];

function view(overrides: Partial<PreEventTimeScrubberViewProps> = {}): PreEventTimeScrubberViewProps {
  const cursorMs = overrides.replay?.cursorMs ?? NOW - 5 * HOUR;
  return {
    en: false,
    replay: filterEventsAtReplayCursor(EVENTS, cursorMs, { nowMs: NOW }),
    open: true,
    playing: false,
    speed: 1,
    live: false,
    onToggleOpen: () => undefined,
    onCursorChange: () => undefined,
    onTogglePlay: () => undefined,
    onSpeedChange: () => undefined,
    onGoLive: () => undefined,
    onSelectEvent: () => undefined,
    ...overrides,
  };
}

function html(props: Partial<PreEventTimeScrubberViewProps> = {}): string {
  return renderToStaticMarkup(createElement(PreEventTimeScrubberView, view(props)));
}

describe("PreEventTimeScrubber — 접힌 알약", () => {
  it("접힌 상태에서는 알약 하나만 — 관측 건수를 정직하게 적는다", () => {
    const out = html({ open: false, replay: filterEventsAtReplayCursor(EVENTS, NOW, { nowMs: NOW }) });
    expect(out).toContain("data-pre-event-scrubber");
    expect(out).toContain('data-scrubber-open="0"');
    expect(out).toContain("사건의 전야");
    expect(out).toContain("72h");
    expect(out).toContain("관측 4건");
    expect(out).not.toContain("data-scrubber-sparkbar");
    expect(out).not.toContain("data-scrubber-range");
  });

  it("영어 모드에서는 영문 라벨이다", () => {
    const out = html({ open: false, en: true, replay: filterEventsAtReplayCursor(EVENTS, NOW, { nowMs: NOW }) });
    expect(out).toContain("Prelude");
    expect(out).toContain("4 observed");
    expect(out).toContain("Open the 72-hour time scrubber");
  });
});

describe("PreEventTimeScrubber — 펼친 바", () => {
  it("커서 이하의 사건만 목록에 남고, 커서 뒤 사건은 숨긴다", () => {
    const out = html(); // 커서 NOW-5h → e1(60h 전), e2(10h 전)만 활성
    expect(out).toContain('data-scrubber-open="1"');
    expect(out).toContain("Old strike report");
    expect(out).toContain("Attack · Hormuz");
    expect(out).not.toContain("Fresh tanker strike");
    expect(out).not.toContain("여행경보 상향");
    expect(out).toContain("관측 2건");
    expect(out).toContain("방금 1건"); // e2는 커서 기준 5시간 전 → isFresh
    expect(out).toContain("data-scrubber-fresh");
    expect(out).toContain("UKMTO");
    expect(out).toContain("속보");
  });

  it("속도 1x·4x·12x, 재생 단추, LIVE로 복귀, 타임라인 커서가 있다", () => {
    const out = html({ speed: 4 });
    expect(out).toContain("▶ 재생");
    expect(out).toContain('data-scrubber-speed="1"');
    expect(out).toContain('data-scrubber-speed="4"');
    expect(out).toContain('data-scrubber-speed="12"');
    expect(out).toContain("1x");
    expect(out).toContain("4x");
    expect(out).toContain("12x");
    expect(out).toContain("LIVE로 복귀");
    expect(out).toContain('data-scrubber-range');
    expect(out).toContain('aria-label="72시간 타임라인 커서"');
    expect(out).toContain('type="range"');
    // 고른 속도는 눌린 상태
    expect(out).toMatch(/data-scrubber-speed="4"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-scrubber-speed="4"/);
  });

  it("재생 중에는 일시정지 라벨이 뜬다", () => {
    const out = html({ playing: true });
    expect(out).toContain("❚❚ 일시정지");
    expect(out).not.toContain("▶ 재생");
  });

  it("LIVE에서는 커서에 LIVE가 뜨고 복귀 단추가 비활성이다", () => {
    const out = html({
      live: true,
      replay: filterEventsAtReplayCursor(EVENTS, NOW, { nowMs: NOW }),
    });
    expect(out).toContain(">LIVE<");
    expect(out).toMatch(/disabled=""[^>]*data-scrubber-live/);
    expect(out).toContain("Fresh tanker strike");
    expect(out).toContain("여행경보 상향");
    expect(out).toContain("(날짜만)");
  });

  it("스파크바는 24칸 — 관측이 있는 구간만 높이가 있고 빈 구간은 0으로 센다", () => {
    const replay = filterEventsAtReplayCursor(EVENTS, NOW, { nowMs: NOW });
    const out = html({ replay });
    const buckets = out.match(/data-scrubber-bucket="\d+"/g) ?? [];
    expect(buckets).toHaveLength(24);
    // 빈 구간 수가 관측 0건 구간과 정확히 같다
    const zeroCounts = (out.match(/data-scrubber-bucket-count="0"/g) ?? []).length;
    expect(zeroCounts).toBe(replay.emptyBuckets);
    expect(out).toContain("빈 구간 21/24");
    // 구간 5(인덱스 4): NOW-60h 사건 1건
    expect(out).toContain("5구간 관측 1건");
  });

  it("관측된 사건이 없으면 빈 문구만 — 지어낸 사건·수치가 없다", () => {
    const out = html({
      open: true,
      replay: filterEventsAtReplayCursor([], NOW, { nowMs: NOW }),
    });
    expect(out).toContain("이 시점까지 관측된 사건이 없습니다.");
    expect(out).toContain("관측 0건");
    expect(out).toContain("빈 구간 24/24");
    expect(out).toContain("실제 관측 타임스탬프가 있는 사건만");
  });

  it("시각이 없어 버린 입력이 있으면 그 수를 화면에 적는다", () => {
    const withBroken = [
      ...EVENTS,
      { id: "x", kind: "breaking", timestampMs: Number.NaN, title: "no stamp" } as ReplayTimelineEvent,
    ];
    const out = html({ replay: filterEventsAtReplayCursor(withBroken, NOW, { nowMs: NOW }) });
    expect(out).toContain("시각 없는 입력 1건 제외");
  });

  it("영문 모드 라벨", () => {
    const out = html({ en: true, live: true });
    expect(out).toContain("72h time scrubber");
    expect(out).toContain("Back to live");
    expect(out).toContain("empty buckets");
    expect(out).toContain("just now");
    expect(out).toContain("Only events with an observed timestamp");
  });
});

describe("PreEventTimeScrubber — 실제 데이터 배열 연결", () => {
  it("속보·UKMTO·여행경보·수렴 경보를 한 타임라인으로 합친다", () => {
    const events = collectReplayEvents({
      arrivals: [
        {
          id: "n1",
          title: "Tanker struck",
          publishedAt: new Date(NOW - 2 * HOUR).toISOString(),
          lat: 26.4,
          lng: 56.6,
          source: "Reuters",
        },
      ],
      ukmtoIncidents: [
        {
          id: "u1",
          incidentTypeName: "Attack",
          lat: 26.44,
          lng: 56.63,
          place: "Hormuz",
          utcDateOfIncident: new Date(NOW - 4 * HOUR).toISOString(),
          utcDateCreated: new Date(NOW - 3 * HOUR).toISOString(),
        },
      ],
      travelItems: [
        {
          id: "t1",
          agencyKo: "외교부",
          agencyEn: "MOFA",
          country: "이란",
          title: "여행경보 상향",
          publishedAtMs: NOW - 6 * HOUR,
          publishedPrecision: "datetime",
        },
      ],
      convergenceTargets: [
        {
          id: "c1",
          at: NOW - 1 * HOUR,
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
        },
      ],
      en: false,
      nowMs: NOW,
    });
    expect(events.map((e) => e.kind)).toEqual(["travel", "ukmto", "breaking", "convergence"]);
    expect(events.map((e) => e.id)).toEqual(["travel:t1", "ukmto:u1", "breaking:n1", "convergence:c1"]);
    expect(events.map((e) => e.timestampMs)).toEqual([
      NOW - 6 * HOUR,
      NOW - 4 * HOUR,
      NOW - 2 * HOUR,
      NOW - 1 * HOUR,
    ]);
  });
});
