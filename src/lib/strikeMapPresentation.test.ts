import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildDayScaleLegend,
  buildDenseAreaInset,
  buildReportedStrikeWindowModel,
  buildStrikeMapPresentation,
  cumulativeStrikeRadiusPx,
  filterReportedStrikeEventsByWindow,
  hasDeterministicActor,
  STRIKE_RECENT_WINDOW_MS,
  type StrikeWindowMode,
} from "@/lib/strikeMapPresentation";
import type { ReportedStrikeEvent } from "@/lib/reportedStrikeMap";

const T0 = Date.parse("2027-01-02T09:00:00Z");
const hoursBefore = (h: number) => new Date(T0 - h * 3_600_000).toISOString();

function ev(
  over: Partial<ReportedStrikeEvent> & { id: string; lat: number; lng: number },
): ReportedStrikeEvent {
  return {
    title: "Missile strike reported",
    body: "",
    source: "Liveuamap",
    url: `https://example.com/${over.id}`,
    publishedAt: hoursBefore(1),
    verdict: "solo",
    ...over,
  };
}

function presentationOf(events: ReportedStrikeEvent[], mode: StrikeWindowMode = "cumulative") {
  const built = buildReportedStrikeWindowModel(events, mode, T0);
  return {
    built,
    pres: buildStrikeMapPresentation(built.model, { window: mode, recentDropped: built.dropped }),
  };
}

describe("strikeMapPresentation — 신뢰도 코딩(색·채움·모양)", () => {
  it("확인(공식·독립 출처)은 진한 크림슨 속 찬 원 + 발광, 주체가 분명하면 원", () => {
    const { pres } = presentationOf([
      ev({ id: "a", lat: 32.6546, lng: 51.668, title: "Iranian missiles hit Isfahan", verdict: "confirmed" }),
    ]);
    const c = pres.clusters[0]!;
    expect(c.tier).toBe("confirmed");
    expect(c.fill).toBe("solid");
    expect(c.color).toBe("#ef4444");
    expect(c.fillColor).toBe("#ef4444");
    expect(c.glow).toBeTruthy();
    expect(c.actorKnown).toBe(true);
    expect(c.shape).toBe("circle");
    expect(c.originKnown).toBe(false);
  });

  it("같은 권역 2건 이상 · 독립 확인 전은 호박색 속 찬 원", () => {
    const { pres } = presentationOf([
      ev({ id: "a", lat: 49.99, lng: 36.23, title: "Russian drones struck Kharkiv", facilityLabel: "Kharkiv" }),
      ev({ id: "b", lat: 49.991, lng: 36.232, title: "Russian drones hit Kharkiv again", facilityLabel: "Kharkiv", source: "NewFeeds" }),
    ]);
    expect(pres.clusters.length).toBe(1);
    const c = pres.clusters[0]!;
    expect(c.reports).toBe(2);
    expect(c.tier).toBe("multiple");
    expect(c.color).toBe("#f59e0b");
    expect(c.fill).toBe("solid");
  });

  it("보도 1건은 속 빈 고리", () => {
    const { pres } = presentationOf([
      ev({ id: "a", lat: 32.6546, lng: 51.668, title: "Iranian drone strike on Isfahan" }),
    ]);
    const c = pres.clusters[0]!;
    expect(c.tier).toBe("single");
    expect(c.fill).toBe("hollow");
    expect(c.fillColor).toBe("transparent");
    expect(c.glow).toBeNull();
  });

  it("요격·방어 확인은 파랑 속 참, 경보·폭발만은 옅은 채움, 주장만은 파랑 속 빈 고리", () => {
    const interception = presentationOf([
      ev({ id: "i", lat: 32.6546, lng: 51.668, title: "Russian forces intercepted drones over Isfahan", verdict: "confirmed" }),
    ]).pres.clusters[0]!;
    expect(interception.tier).toBe("defensive-confirmed");
    expect(interception.tone).toBe("defensive");
    expect(interception.fill).toBe("solid");
    expect(interception.color).toBe("#38bdf8");

    const alert = presentationOf([
      ev({ id: "al", lat: 32.6546, lng: 51.668, title: "Explosions heard in Isfahan after drone alert" }),
    ]).pres.clusters[0]!;
    expect(alert.tier).toBe("defensive-alert");
    expect(alert.fill).toBe("pale");
    expect(alert.fillColor).toContain("rgba(147, 197, 253");
    expect(alert.color).toBe("#93c5fd");

    const claimed = presentationOf([
      ev({ id: "cl", lat: 32.6546, lng: 51.668, title: "Iran claims it struck Isfahan with missiles", verdict: "solo" }),
    ]).pres.clusters[0]!;
    expect(claimed.tier).toBe("defensive-claimed");
    expect(claimed.fill).toBe("hollow");
    expect(claimed.color).toBe("#60a5fa");
  });

  it("공격 주체를 규칙으로 못 찾으면 ◇ 다이아몬드", () => {
    const unknown = presentationOf([
      ev({ id: "u", lat: 32.6546, lng: 51.668, title: "Missile strike reported in Isfahan" }),
    ]).pres.clusters[0]!;
    expect(unknown.actorKnown).toBe(false);
    expect(unknown.shape).toBe("diamond");
    expect(unknown.tier).toBe("single");

    const known = presentationOf([
      ev({ id: "k", lat: 32.6546, lng: 51.668, title: "Iranian missiles hit Isfahan" }),
    ]).pres.clusters[0]!;
    expect(known.actorKnown).toBe(true);
    expect(known.shape).toBe("circle");
  });

  it("주체 판별은 글의 문법만 본다 — 나라 이름 목록 없음", () => {
    expect(hasDeterministicActor("Russian forces shelled the city")).toBe(true);
    expect(hasDeterministicActor("Strikes were launched by Ukrainian forces")).toBe(true);
    expect(hasDeterministicActor("Iranian missiles hit the port")).toBe(true);
    expect(hasDeterministicActor("러시아군이 드론으로 공격했다")).toBe(true);
    expect(hasDeterministicActor("드론이 공격했다")).toBe(false);
    expect(hasDeterministicActor("Missiles struck the airport")).toBe(false);
    expect(hasDeterministicActor("Explosions reported near the city")).toBe(false);
  });

  it("확인 상태가 높을수록 최근 창 원이 크다", () => {
    const { pres } = presentationOf(
      [
        ev({ id: "c", lat: 32.6546, lng: 51.668, title: "Iranian missiles hit Isfahan", verdict: "confirmed" }),
        ev({ id: "s", lat: 35.6892, lng: 51.389, title: "Iranian missile hit Tehran", verdict: "solo" }),
      ],
      "recent",
    );
    const confirmed = pres.clusters.find((c) => c.tier === "confirmed")!;
    const single = pres.clusters.find((c) => c.tier === "single")!;
    expect(confirmed.radiusPx).toBeGreaterThan(single.radiusPx);
  });
});

describe("strikeMapPresentation — 기간 창(최근 48시간 / 누적)", () => {
  const events: ReportedStrikeEvent[] = [
    ev({ id: "now", lat: 32.6546, lng: 51.668, title: "Iranian missiles hit Isfahan", publishedAt: hoursBefore(1) }),
    ev({ id: "10h", lat: 32.6546, lng: 51.668, title: "Iranian drones hit Isfahan", publishedAt: hoursBefore(10), source: "NewFeeds" }),
    ev({ id: "50h", lat: 32.6546, lng: 51.668, title: "Iranian missiles hit Isfahan", publishedAt: hoursBefore(50), source: "RSS" }),
  ];

  it("최근 창은 가장 최신 사건 기준 48시간만 남기고, 누적 창은 불러온 전체를 쓴다", () => {
    const recent = filterReportedStrikeEventsByWindow(events, "recent", T0);
    expect(recent.events.map((e) => e.id)).toEqual(["now", "10h"]);
    expect(recent.dropped).toBe(1);
    expect(recent.anchorAt).toBe(T0);
    const cumulative = filterReportedStrikeEventsByWindow(events, "cumulative", T0);
    expect(cumulative.events.length).toBe(3);
    expect(cumulative.dropped).toBe(0);
  });

  it("최근 48시간 상수는 48시간이다", () => {
    expect(STRIKE_RECENT_WINDOW_MS).toBe(48 * 3_600_000);
  });

  it("최근 창에는 48시간 밖 사건 수가 남고, 누적 창은 활동 날짜로 원을 키운다", () => {
    const recent = presentationOf(events, "recent");
    expect(recent.pres.clusters[0]!.reports).toBe(2);
    expect(recent.pres.recentDropped).toBe(1);
    const cumulative = presentationOf(events, "cumulative");
    const c = cumulative.pres.clusters[0]!;
    expect(c.reports).toBe(3);
    expect(c.activeDays).toBeGreaterThanOrEqual(2);
    expect(c.radiusPx).toBe(cumulativeStrikeRadiusPx(c.activeDays, c.reports));
    expect(cumulative.pres.recentDropped).toBe(0);
    expect(cumulative.pres.rangeFrom).toBeLessThan(cumulative.pres.rangeTo!);
  });

  it("누적 원 반지름은 활동 날짜 수에 단조 증가한다", () => {
    const radii = [1, 2, 3, 5, 10, 20].map((d) => cumulativeStrikeRadiusPx(d));
    for (let i = 1; i < radii.length; i++) {
      expect(radii[i]!).toBeGreaterThan(radii[i - 1]!);
    }
  });

  it("원 크기 눈금은 데이터의 최대 활동 날짜에서 뽑는다(없는 기간을 지어내지 않는다)", () => {
    expect(buildDayScaleLegend(1).map((s) => s.days)).toEqual([1]);
    expect(buildDayScaleLegend(2).map((s) => s.days)).toEqual([1, 2]);
    expect(buildDayScaleLegend(10).map((s) => s.days)).toEqual([1, 5, 10]);
    for (const s of buildDayScaleLegend(10)) {
      expect(s.radiusPx).toBe(cumulativeStrikeRadiusPx(s.days));
    }
  });
});

describe("strikeMapPresentation — 밀집 권역 인셋(자동 공간 클러스터)", () => {
  it("가장 많이 겹치는 묶음을 거리만으로 고르고 0~100 안 좌표로 펼친다", () => {
    const { pres } = presentationOf([
      ev({ id: "a", lat: 32.6546, lng: 51.668, title: "Iranian missiles hit Isfahan", verdict: "confirmed", source: "A" }),
      ev({ id: "b", lat: 33.6, lng: 51.668, title: "Iranian drones struck the depot", facilityLabel: "Depot North", source: "B" }),
      ev({ id: "c", lat: 35.6892, lng: 51.389, title: "Iranian missile hit Tehran", verdict: "solo", source: "C" }),
    ]);
    expect(pres.clusters.length).toBe(3);
    expect(pres.denseInset).not.toBeNull();
    const inset = pres.denseInset!;
    expect(inset.memberCount).toBe(2);
    expect(inset.memberIds).toContain(pres.clusters[0]!.id);
    expect(inset.label).toBe("Isfahan");
    expect(inset.points.length).toBe(2);
    for (const p of inset.points) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(100);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(100);
      expect(p.radiusPx).toBeGreaterThan(0);
    }
    expect(Number.isFinite(inset.center.lat)).toBe(true);
    expect(Number.isFinite(inset.center.lng)).toBe(true);
  });

  it("서로 멀리 떨어진 권역뿐이면 인셋을 만들지 않는다", () => {
    const { pres } = presentationOf([
      ev({ id: "a", lat: 32.6546, lng: 51.668, title: "Iranian missiles hit Isfahan" }),
      ev({ id: "c", lat: 35.6892, lng: 51.389, title: "Iranian missile hit Tehran" }),
    ]);
    expect(pres.denseInset).toBeNull();
  });

  it("우크라이나·러시아권 좌표에서도 같은 함수가 같은 방식으로 묶는다", () => {
    const { pres } = presentationOf([
      ev({ id: "k1", lat: 49.99, lng: 36.23, title: "Russian drones struck Kharkiv", facilityLabel: "Kharkiv", verdict: "confirmed" }),
      ev({ id: "m1", lat: 48.9, lng: 36.23, title: "Russian missiles struck the depot", facilityLabel: "Merefa", source: "NewFeeds" }),
      ev({ id: "o1", lat: 46.48, lng: 30.73, title: "Russian drones struck Odesa", facilityLabel: "Odesa" }),
      ev({ id: "f1", lat: 52.52, lng: 13.405, title: "Russian drones struck Berlin", facilityLabel: "Berlin" }),
    ]);
    expect(pres.clusters.length).toBe(4);
    expect(pres.denseInset).not.toBeNull();
    expect(pres.denseInset!.memberCount).toBe(2);
    expect(pres.denseInset!.label).toBe("Kharkiv");
    expect(pres.denseInset!.points.every((p) => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100)).toBe(true);
  });

  it("인셋 빌더는 권역 1곳 이하면 null", () => {
    expect(buildDenseAreaInset([])).toBeNull();
    expect(
      buildDenseAreaInset([
        {
          id: "x",
          label: "x",
          lat: 0,
          lng: 0,
          tier: "single",
          tone: "offensive",
          actorKnown: true,
          shape: "circle",
          fill: "hollow",
          color: "#fb7185",
          fillColor: "transparent",
          glow: null,
          radiusPx: 6,
          reports: 1,
          sources: 1,
          activeDays: 1,
          firstAt: null,
          latestAt: null,
          originKnown: false,
          verdictLabel: { ko: "보도 1건", en: "Single report" },
        },
      ]),
    ).toBeNull();
  });
});

describe("strikeMapPresentation — 주요 표적 3줄", () => {
  it("확인·충돌·단건 상태로 최대 3곳만 고른다 — 확인이 먼저", () => {
    const { pres } = presentationOf([
      ev({ id: "s1", lat: 32.6546, lng: 51.668, title: "Explosions heard in Isfahan after drone alert" }),
      ev({ id: "s2", lat: 35.6892, lng: 51.389, title: "Iranian missile hit Tehran", verdict: "confirmed" }),
      ev({ id: "s3", lat: 25.1173, lng: 51.315, title: "Iranian drones hit Al Udeid", facilityLabel: "Al Udeid" }),
      ev({ id: "s4", lat: 25.113, lng: 51.317, title: "Iranian missiles hit Al Udeid", facilityLabel: "Al Udeid", source: "NewFeeds" }),
      ev({ id: "s5", lat: 26.2, lng: 50.58, title: "Iranian missile hit Manama", facilityLabel: "Manama" }),
    ]);
    expect(pres.keySites.length).toBe(3);
    expect(pres.keySites[0]!.status).toBe("confirmed");
    expect(pres.keySites[0]!.statusLabel.ko).toBe("확인");
    const statuses = pres.keySites.map((r) => r.status);
    expect(statuses).toContain("conflict");
    const conflictRow = pres.keySites.find((r) => r.status === "conflict")!;
    expect(conflictRow.statusLabel.ko).toBe("충돌·미확인");
    expect(conflictRow.reports).toBe(2);
  });

  it("표적이 없으면 주요 표적 줄도 빈다", () => {
    const { pres } = presentationOf([]);
    expect(pres.keySites).toEqual([]);
    expect(pres.clusters).toEqual([]);
    expect(pres.denseInset).toBeNull();
    expect(pres.dayLegend.map((s) => s.days)).toEqual([1]);
  });
});

describe("strikeMapPresentation — 이란·우크라이나 두 데이터셋이 같은 코드로 그려진다", () => {
  const iran: ReportedStrikeEvent[] = [
    ev({ id: "ir1", lat: 32.6546, lng: 51.668, title: "Iranian missiles hit Isfahan", verdict: "confirmed", source: "Liveuamap", publishedAt: hoursBefore(2) }),
    ev({ id: "ir2", lat: 35.6892, lng: 51.389, title: "Iranian drones hit Tehran", verdict: "solo", source: "NewFeeds", publishedAt: hoursBefore(8) }),
    ev({ id: "ir3", lat: 25.1173, lng: 51.315, title: "Iranian drones hit Al Udeid", facilityLabel: "Al Udeid", source: "Liveuamap", publishedAt: hoursBefore(30) }),
    ev({ id: "ir4", lat: 25.113, lng: 51.317, title: "Iranian missiles hit Al Udeid", facilityLabel: "Al Udeid", source: "RSS", publishedAt: hoursBefore(40) }),
    ev({ id: "ir5", lat: 35.0, lng: 51.0, title: "Explosions heard after drone alert near Qom", facilityLabel: "Qom", source: "Liveuamap", publishedAt: hoursBefore(5) }),
  ];
  const ukraine: ReportedStrikeEvent[] = [
    ev({ id: "uk1", lat: 49.99, lng: 36.23, title: "Russian forces shelled Kharkiv", facilityLabel: "Kharkiv", verdict: "confirmed", source: "Liveuamap", publishedAt: hoursBefore(3) }),
    ev({ id: "uk2", lat: 50.01, lng: 36.5, title: "Russian drones struck Kharkiv", facilityLabel: "Kharkiv", source: "NewFeeds", publishedAt: hoursBefore(12) }),
    ev({ id: "uk3", lat: 46.48, lng: 30.73, title: "Russian drones struck Odesa", facilityLabel: "Odesa", source: "Liveuamap", publishedAt: hoursBefore(20) }),
    ev({ id: "uk4", lat: 46.5, lng: 30.9, title: "Air defences intercepted drones over Odesa", facilityLabel: "Odesa", source: "Liveuamap", publishedAt: hoursBefore(6) }),
    ev({ id: "uk5", lat: 48.0, lng: 37.8, title: "Missile strike reported near Donetsk", facilityLabel: "Donetsk", source: "RSS", publishedAt: hoursBefore(55) }),
  ];

  for (const [name, dataset] of [
    ["이란", iran],
    ["우크라이나·러시아", ukraine],
  ] as const) {
    it(`${name} 데이터셋이 최근·누적 창 모두에서 깨끗한 표시 모델을 만든다`, () => {
      for (const mode of ["recent", "cumulative"] as const) {
        const { built, pres } = presentationOf(dataset, mode);
        expect(built.model.regions.length).toBeGreaterThan(0);
        expect(pres.clusters.length).toBe(built.model.regions.length);
        for (const c of pres.clusters) {
          expect(Number.isFinite(c.lat) && Number.isFinite(c.lng)).toBe(true);
          expect(Number.isFinite(c.radiusPx) && c.radiusPx).toBeGreaterThan(0);
          expect(c.radiusPx).toBeLessThanOrEqual(26);
          expect(c.color).toMatch(/^#[0-9a-f]{6}$/);
          expect(c.fill === "hollow" ? c.fillColor === "transparent" : c.fillColor.length > 0).toBe(true);
          expect(c.reports).toBeGreaterThanOrEqual(1);
          expect(c.activeDays).toBeGreaterThanOrEqual(1);
        }
        expect(pres.keySites.length).toBeGreaterThanOrEqual(1);
        expect(pres.keySites.length).toBeLessThanOrEqual(3);
        if (pres.denseInset) {
          expect(pres.denseInset.memberCount).toBeGreaterThanOrEqual(2);
        }
        // 두 데이터셋 모두 같은 구조 키를 갖는다 — 지역별 분기 없음
        expect(Object.keys(pres.clusters[0]!).sort()).toEqual(
          Object.keys(presentationOf(iran, "cumulative").pres.clusters[0]!).sort(),
        );
      }
    });
  }

  it("우크라이나 데이터셋: 최근 창에는 55시간 전 사건이 빠지고 누적에는 들어온다", () => {
    const recent = presentationOf(ukraine, "recent");
    const cumulative = presentationOf(ukraine, "cumulative");
    expect(recent.pres.recentDropped).toBe(1);
    expect(recent.pres.totalReports).toBe(4);
    expect(cumulative.pres.totalReports).toBe(5);
  });

  it("코드에 특정 국가·도시 이름이 없다", () => {
    const src = readFileSync(new URL("./strikeMapPresentation.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/\b(iraq|iran|israel|ukraine|russia|taiwan|korea|hormuz|qatar|isfahan|tehran|kyiv|kharkiv|odesa)\b/i);
  });
});
