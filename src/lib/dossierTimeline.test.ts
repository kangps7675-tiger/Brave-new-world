import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import {
  buildDossierTimeline,
  formatTimelineOffset,
  timelineDayOnlyNote,
  timelineSpanLabel,
  timelineStepClock,
  timelineStepLabel,
  timelineStepOffset,
  timelineSummaryLine,
  TIMELINE_MAX_STEPS,
} from "./dossierTimeline";

const T0 = Date.parse("2026-12-06T12:00:00Z");
const MIN = 60_000;

function item(patch: Partial<StackItem> = {}): StackItem {
  return {
    id: "liveua:test-1",
    source: "liveua",
    at: T0,
    title: "Missile strike on power plant",
    place: "ukraine",
    lat: 50,
    lng: 30,
    sea: null,
    url: "https://liveuamap.com/en/2026/12/6-missile-strike",
    ...patch,
  };
}

function article(patch: Partial<RelatedArticle> = {}): RelatedArticle {
  return {
    title: "Strike reported at power plant",
    url: "https://example.com/a",
    source: "Reuters",
    at: T0 + 12 * MIN,
    tier: 1,
    label: null,
    ...patch,
  };
}

function doc(patch: Partial<OfficialDocMeta> = {}): OfficialDocMeta {
  return {
    id: "us-20261206-abcd12",
    issuerIds: ["us"],
    kind: "statement",
    weight: "unilateral",
    title: "Statement on the strike",
    publishedAt: "2026-12-06",
    sourceUrl: "https://www.state.gov/statement",
    fetchedAt: "2026-12-07",
    sha256: "0".repeat(64),
    language: "en",
    relatedTags: [],
    terms: "public domain",
    ...patch,
  };
}

describe("buildDossierTimeline", () => {
  it("시각이 하나뿐이면 타임라인을 만들지 않는다", () => {
    expect(buildDossierTimeline({ item: item() })).toBeNull();
  });

  it("같은 분에 몰린 보도는 전파로 부르지 않는다", () => {
    const out = buildDossierTimeline({
      item: item(),
      articles: [article({ at: T0 + 30_000 })],
    });
    expect(out).toBeNull();
  });

  it("최초 발신 → 외신 → 당사자 매체 순으로 정렬하고 경과를 계산한다", () => {
    const out = buildDossierTimeline({
      item: item(),
      articles: [
        article({ at: T0 + 40 * MIN, source: "TASS", tier: 3, url: "https://tass.example/1" }),
        article({ at: T0 + 12 * MIN, source: "Reuters", tier: 1 }),
        article({ at: T0 + 70 * MIN, source: "AP", tier: 2, url: "https://ap.example/1" }),
      ],
    });
    expect(out).not.toBeNull();
    const steps = out!.steps;
    expect(steps.map((s) => s.source)).toEqual(["Liveuamap", "Reuters", "TASS", "AP"]);
    expect(steps.map((s) => s.kind)).toEqual(["origin", "cross", "party", "cross"]);
    expect(steps.map((s) => s.deltaMs)).toEqual([0, 12 * MIN, 40 * MIN, 70 * MIN]);
    expect(out!.spanMs).toBe(70 * MIN);
    expect(out!.firstAt).toBe(T0);
    expect(out!.omitted).toBe(0);
  });

  it("원 게시물과 같은 주소의 기사는 한 번만 남긴다", () => {
    const out = buildDossierTimeline({
      item: item(),
      articles: [
        article({ at: T0 + 5 * MIN, url: "https://liveuamap.com/en/2026/12/6-missile-strike" }),
        article({ at: T0 + 20 * MIN, source: "AP", url: "https://ap.example/2" }),
      ],
    });
    expect(out!.steps.map((s) => s.source)).toEqual(["Liveuamap", "AP"]);
  });

  it("같은 매체가 같은 분에 낸 보도는 한 줄로 접는다", () => {
    const out = buildDossierTimeline({
      item: item(),
      articles: [
        article({ at: T0 + 10 * MIN, title: "first" }),
        article({ at: T0 + 10 * MIN + 20_000, title: "second", url: "https://example.com/b" }),
        article({ at: T0 + 30 * MIN, source: "AP", url: "https://ap.example/3" }),
      ],
    });
    expect(out!.steps.filter((s) => s.source === "Reuters")).toHaveLength(1);
  });

  it("정부 문서는 날짜만 인정하고 분 단위 시각을 지어내지 않는다", () => {
    const out = buildDossierTimeline({
      item: item(),
      articles: [article({ at: T0 + 12 * MIN })],
      docs: [doc()],
    });
    expect(out).not.toBeNull();
    const last = out!.steps[out!.steps.length - 1];
    expect(last.kind).toBe("official");
    expect(last.precision).toBe("day");
    expect(last.source).toBe("미국");
    expect(last.deltaMs).toBeNull();
    expect(last.dayOffset).toBe(0);
    expect(out!.daySpanDays).toBe(0);
    expect(timelineStepOffset(last, false)).toBe("같은 날");
    expect(timelineStepClock(last)).toBe("2026-12-06");
    expect(timelineDayOnlyNote(last, false)).toBe("날짜만");
    expect(timelineDayOnlyNote(out!.steps[0], false)).toBeNull();
  });

  it("사건보다 앞선 날짜의 문서는 뺀다", () => {
    const out = buildDossierTimeline({
      item: item(),
      articles: [article({ at: T0 + 12 * MIN })],
      docs: [doc({ publishedAt: "2026-12-05" })],
    });
    expect(out!.steps.some((s) => s.kind === "official")).toBe(false);
  });

  it("다음 날 문서는 며칠 뒤인지로만 말한다", () => {
    const out = buildDossierTimeline({
      item: item(),
      articles: [article({ at: T0 + 12 * MIN })],
      docs: [doc({ publishedAt: "2026-12-08" })],
    });
    const last = out!.steps[out!.steps.length - 1];
    expect(last.dayOffset).toBe(2);
    expect(timelineStepOffset(last, false)).toBe("+2일");
    expect(out!.daySpanDays).toBe(2);
    expect(timelineSummaryLine(out!, false)).toContain("공식 문서 +2일");
  });

  it("정밀 시각이 하나이고 문서만 날짜가 다르면 타임라인을 만든다", () => {
    const out = buildDossierTimeline({
      item: item(),
      docs: [doc({ publishedAt: "2026-12-07" })],
    });
    expect(out).not.toBeNull();
    expect(out!.steps).toHaveLength(2);
    expect(out!.spanMs).toBe(0);
    expect(out!.daySpanDays).toBe(1);
  });

  it("UKMTO는 사건 발생이 아니라 발표 시각을 첫 단계로 쓴다", () => {
    const published = T0 + 25 * MIN;
    const out = buildDossierTimeline({
      item: item({
        source: "ukmto",
        sourceLabel: undefined,
        times: { occurredAt: T0, publishedAt: published },
      }),
      articles: [article({ at: published + 20 * MIN, source: "Reuters" })],
    });
    expect(out!.firstAt).toBe(published);
    expect(out!.steps[0].source).toBe("UKMTO");
    expect(out!.steps[1].deltaMs).toBe(20 * MIN);
  });

  it("단계가 상한을 넘으면 처음·마지막만 남기고 접은 수를 센다", () => {
    const articles = Array.from({ length: 9 }, (_, i) =>
      article({
        at: T0 + (i + 1) * 10 * MIN,
        source: `Outlet ${i + 1}`,
        url: `https://example.com/${i + 1}`,
      }),
    );
    const out = buildDossierTimeline({ item: item(), articles });
    expect(out!.steps).toHaveLength(TIMELINE_MAX_STEPS);
    expect(out!.steps[0].source).toBe("Liveuamap");
    expect(out!.steps[out!.steps.length - 1].source).toBe("Outlet 9");
    expect(out!.omitted).toBe(10 - TIMELINE_MAX_STEPS);
  });
});

describe("표기", () => {
  it("경과를 한국어·영어로 적는다", () => {
    expect(formatTimelineOffset(12 * MIN, false)).toBe("+12분");
    expect(formatTimelineOffset(130 * MIN, false)).toBe("+2시간 10분");
    expect(formatTimelineOffset(12 * MIN, true)).toBe("+12m");
    expect(formatTimelineOffset(130 * MIN, true)).toBe("+2h 10m");
    expect(formatTimelineOffset(3 * 24 * 60 * MIN, false)).toBe("+3일");
  });

  it("첫 단계만 최초 발신이라고 부른다", () => {
    expect(timelineStepLabel(0, "origin", false)).toBe("최초 발신");
    expect(timelineStepLabel(1, "cross", false)).toBe("외신·교차");
    expect(timelineStepLabel(1, "party", true)).toBe("Party outlet");
    expect(timelineStepLabel(2, "official", false)).toBe("공식 발표");
  });

  it("머리글 요약은 단계 수와 경과를 함께 적는다", () => {
    const out = buildDossierTimeline({
      item: item(),
      articles: [article({ at: T0 + 130 * MIN })],
    })!;
    expect(timelineSummaryLine(out, false)).toBe("2단계 · 최초 발신에서 2시간 10분");
    expect(timelineSummaryLine(out, true)).toBe("2 steps · 2h 10m from first dispatch");
    expect(timelineSpanLabel(25 * MIN, false)).toBe("25분");
  });

  it("시각 표기는 UTC 벽시계로 적고 날짜만 단계는 날짜로 적는다", () => {
    const out = buildDossierTimeline({
      item: item(),
      articles: [article({ at: T0 + 12 * MIN })],
      docs: [doc({ publishedAt: "2026-12-07" })],
    })!;
    expect(timelineStepClock(out.steps[0])).toBe("12-06 12:00");
    expect(timelineStepClock(out.steps[1])).toBe("12-06 12:12");
    expect(timelineStepClock(out.steps[2])).toBe("2026-12-07");
  });
});
