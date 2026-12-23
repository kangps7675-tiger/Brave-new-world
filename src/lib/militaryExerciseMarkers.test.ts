import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_MILITARY_EXERCISE_MARKERS,
  createMilitaryExerciseMarkerElement,
  militaryExerciseCalloutModel,
  militaryExerciseHtmlMarkers,
} from "@/lib/militaryExerciseMarkers";
import { EXERCISE_DOMAIN_STYLE } from "@/lib/militaryExerciseHatch";
import type { MilitaryExercise } from "@/lib/militaryExercises";

const NOW = new Date("2026-12-19T12:00:00.000Z");

function baseEx(partial: Partial<MilitaryExercise> = {}): MilitaryExercise {
  return {
    id: "ex-1",
    title: "한미일 다영역훈련 '프리덤 에지'",
    summary: "제주 동·남방 공해상에서 실시",
    performer: "MULTI",
    exerciseKind: "named_exercise",
    locationLabel: "제주 동·남방 공해상",
    domain: "maritime",
    actors: ["rok", "us", "jp"],
    coalition: "rok-us-jp",
    theater: "korea",
    lat: 32.6,
    lng: 128.3,
    geojson: null,
    startsAt: "2026-12-15",
    endsAt: "2026-12-21",
    announcedAt: "2026-12-14T00:00:00.000Z",
    confidence: "announced",
    sources: [
      {
        name: "합동참모본부 발표 인용 · 뉴스핌",
        url: "https://www.newspim.com/news/view/20261215000051",
        official: true,
      },
    ],
    rfGapNote: null,
    active: true,
    ingestedAt: "2026-12-14T00:00:00.000Z",
    ...partial,
  };
}

describe("militaryExerciseHtmlMarkers — 작은 콜아웃 마커", () => {
  it("활성 훈련이 없으면 고정 빈 배열을 돌려준다", () => {
    expect(militaryExerciseHtmlMarkers([], { now: NOW })).toBe(EMPTY_MILITARY_EXERCISE_MARKERS);
    expect(militaryExerciseHtmlMarkers([baseEx({ active: false })], { now: NOW })).toBe(
      EMPTY_MILITARY_EXERCISE_MARKERS,
    );
  });

  it("좌표가 없어도 다각형이 있으면 중심점을 앵커로 쓴다", () => {
    const markers = militaryExerciseHtmlMarkers(
      [
        baseEx({
          lat: null,
          lng: null,
          geojson: {
            type: "Polygon",
            coordinates: [[[127, 31], [130, 31], [130, 34], [127, 34], [127, 31]]],
          },
        }),
      ],
      { now: NOW },
    );
    expect(markers).toHaveLength(1);
    expect(markers[0]!.lat).toBeGreaterThan(31);
    expect(markers[0]!.lat).toBeLessThan(34);
    expect(markers[0]!.lng).toBeGreaterThan(127);
    expect(markers[0]!.lng).toBeLessThan(130);
  });

  it("구분·참여국·기간·원문 출처를 마커에 담는다", () => {
    const [marker] = militaryExerciseHtmlMarkers([baseEx()], { now: NOW });
    expect(marker).toBeTruthy();
    expect(marker).toMatchObject({
      displayKind: "military-exercise-html",
      id: "ex-1",
      domain: "maritime",
      title: "한미일 다영역훈련 '프리덤 에지'",
      locationLabel: "제주 동·남방 공해상",
      actorsKo: "한국·미국·일본",
      periodKo: "2026-12-15 ~ 12-21",
      sourceName: "합동참모본부 발표 인용 · 뉴스핌",
      sourceUrl: "https://www.newspim.com/news/view/20261215000051",
    });
    expect(marker!.markerId).toMatch(/^military-exercise-ex-1-/);
  });

  it("내용이 바뀌면 markerId가 바뀌어 마커 DOM을 다시 그린다", () => {
    const a = militaryExerciseHtmlMarkers([baseEx()], { now: NOW })[0]!;
    const b = militaryExerciseHtmlMarkers([baseEx({ title: "다른 훈련" })], { now: NOW })[0]!;
    expect(a.markerId).not.toBe(b.markerId);
  });

  it("전역에서는 상위 5곳만, 확대하면 더 많이 보여 준다", () => {
    // 5열 × 4행 격자 — 전역 줌에서도 콜아웃 칩이 서로 닿지 않을 만큼 떨어뜨린다
    const many = Array.from({ length: 20 }, (_, i) =>
      baseEx({
        id: `ex-${i}`,
        lat: -30 + Math.floor(i / 5) * 15,
        lng: -120 + (i % 5) * 50,
        title: `훈련 ${i}`,
        startsAt: "2026-12-15",
        endsAt: "2026-12-21",
      }),
    );
    expect(militaryExerciseHtmlMarkers(many, { zoom: 3, now: NOW })).toHaveLength(5);
    expect(militaryExerciseHtmlMarkers(many, { zoom: 5, now: NOW })).toHaveLength(9);
    expect(militaryExerciseHtmlMarkers(many, { zoom: 7, now: NOW })).toHaveLength(14);
  });

  it("같은 위도에서 콜아웃 칩 폭 안에 드는 구역은 겹치므로 건너뛴다", () => {
    const row = [
      baseEx({ id: "a", lat: 30, lng: 120, confidence: "announced" }),
      baseEx({ id: "b", lat: 30.2, lng: 130, confidence: "announced_osint", title: "옆 구역" }),
    ];
    // 전역(줌 3)에서 경도 10도는 약 122px — 칩 폭 300px 안이라 겹친다
    expect(militaryExerciseHtmlMarkers(row, { zoom: 3, now: NOW }).map((m) => m.id)).toEqual(["a"]);
    // 확대하면 10도가 수천 px로 벌어져 둘 다 보인다
    expect(militaryExerciseHtmlMarkers(row, { zoom: 6, now: NOW }).map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("서로 가까운 구역은 겹치지 않게 뒤 순위를 건너뛴다", () => {
    const close = [
      baseEx({ id: "high", lat: 32.6, lng: 128.3, confidence: "announced" }),
      baseEx({
        id: "low",
        lat: 32.9,
        lng: 128.6,
        confidence: "announced_osint",
        title: "약한 훈련",
        sources: [{ name: "블로그", url: "https://example.com/low" }],
      }),
      baseEx({ id: "far", lat: 23.7, lng: 120.9, title: "먼 훈련" }),
    ];
    const markers = militaryExerciseHtmlMarkers(close, { zoom: 3, now: NOW });
    expect(markers.map((m) => m.id)).toEqual(["high", "far"]);
  });

  it("진행 중인 훈련을 지난 훈련보다 먼저 고른다", () => {
    const ongoing = baseEx({
      id: "ongoing",
      lat: 40,
      lng: 40,
      startsAt: "2026-12-18",
      endsAt: "2026-12-25",
      confidence: "announced_osint",
    });
    const past = baseEx({
      id: "past",
      lat: 10,
      lng: 10,
      startsAt: "2026-09-07",
      endsAt: "2026-09-11",
      confidence: "announced",
    });
    const markers = militaryExerciseHtmlMarkers([past, ongoing], { zoom: 3, now: NOW, max: 1 });
    expect(markers).toHaveLength(1);
    expect(markers[0]!.id).toBe("ongoing");
  });
});

describe("militaryExerciseCalloutModel — 에너지 이상신호와 같은 작은 칩", () => {
  it("해상 훈련 뱃지·청록, 육상 훈련 뱃지·주황, 합동 훈련 뱃지·보라", () => {
    const [sea] = militaryExerciseHtmlMarkers([baseEx()], { now: NOW });
    const seaModel = militaryExerciseCalloutModel(sea!, "ko");
    expect(seaModel.badge).toBe("해상 훈련");
    expect(seaModel.color).toBe(EXERCISE_DOMAIN_STYLE.maritime.color);
    expect(seaModel.color).toBe("#22d3ee");

    const land = militaryExerciseHtmlMarkers(
      [baseEx({ id: "land", title: "US Army artillery drill", domain: "land", lat: 49.7, lng: 11.9 })],
      { now: NOW },
    )[0]!;
    const landModel = militaryExerciseCalloutModel(land, "ko");
    expect(landModel.badge).toBe("육상 훈련");
    expect(landModel.color).toBe("#f59e0b");

    const joint = militaryExerciseHtmlMarkers(
      [baseEx({ id: "joint", title: "한미 상륙훈련", domain: "joint", lat: 12.9, lng: 122 })],
      { now: NOW },
    )[0]!;
    const jointModel = militaryExerciseCalloutModel(joint, "ko");
    expect(jointModel.badge).toBe("합동 훈련");
    expect(jointModel.color).toBe("#a78bfa");
  });

  it("두 줄에 뱃지·훈련명·위치 / 참여국·기간·출처↗가 들어간다", () => {
    const [marker] = militaryExerciseHtmlMarkers([baseEx()], { now: NOW });
    const ko = militaryExerciseCalloutModel(marker!, "ko");
    expect(ko.title).toContain("프리덤 에지");
    expect(ko.location).toBe("제주 동·남방 공해상");
    expect(ko.actors).toBe("한국·미국·일본");
    expect(ko.period).toBe("2026-12-15 ~ 12-21");
    expect(ko.linkText.endsWith("↗")).toBe(true);
    expect(ko.linkUrl).toBe("https://www.newspim.com/news/view/20261215000051");
    expect(ko.ariaLabel).toContain("해상 훈련");
    expect(ko.ariaLabel).toContain("참여국 한국·미국·일본");
    expect(ko.ariaLabel).toContain("기간 2026-12-15 ~ 12-21");
    expect(ko.ariaLabel).toContain("출처");

    const en = militaryExerciseCalloutModel(marker!, "en");
    expect(en.badge).toBe("Maritime exercise");
    expect(en.actors).toBe("ROK, US, Japan");
    expect(en.ariaLabel).toContain("Actors ROK, US, Japan");
  });

  it("긴 훈련명은 잘라서 콜아웃이 화면을 덮지 않게 한다", () => {
    const [marker] = militaryExerciseHtmlMarkers(
      [baseEx({ title: "아주아주아주아주아주아주아주아주아주아주긴 군사훈련 이름 " + "A".repeat(40) })],
      { now: NOW },
    );
    const model = militaryExerciseCalloutModel(marker!, "ko");
    expect(model.title.length).toBeLessThanOrEqual(34);
    expect(model.title.endsWith("…")).toBe(true);
  });

  it("출처 URL이 없으면 화살표 없는 이름만 남긴다", () => {
    const [marker] = militaryExerciseHtmlMarkers(
      [baseEx({ sources: [{ name: "현지 보도" }] })],
      { now: NOW },
    );
    const model = militaryExerciseCalloutModel(marker!, "ko");
    expect(model.linkText).toBe("현지 보도");
    expect(model.linkUrl).toBeNull();
  });

  it("날짜가 없으면 발표일 또는 '활성'으로 적는다", () => {
    const [reported] = militaryExerciseHtmlMarkers(
      [baseEx({ startsAt: null, endsAt: null, announcedAt: "2026-12-18T03:00:00.000Z" })],
      { now: NOW },
    );
    expect(militaryExerciseCalloutModel(reported!, "ko").period).toBe("발표 12-18");
    expect(militaryExerciseCalloutModel(reported!, "en").period).toBe("Reported 12-18");

    const [activeOnly] = militaryExerciseHtmlMarkers(
      [baseEx({ startsAt: null, endsAt: null, announcedAt: null })],
      { now: NOW },
    );
    expect(militaryExerciseCalloutModel(activeOnly!, "ko").period).toBe("활성");
    expect(militaryExerciseCalloutModel(activeOnly!, "en").period).toBe("Active");
  });
});

type FakeEl = {
  tagName: string;
  style: { cssText: string };
  dataset: Record<string, string>;
  children: FakeEl[];
  listeners: Record<string, Array<(event: unknown) => void>>;
  attrs: Record<string, string>;
  textContent: string;
  className: string;
  title: string;
  tabIndex: number;
  href: string;
  target: string;
  rel: string;
  appendChild: (child: FakeEl) => FakeEl;
  setAttribute: (key: string, value: string) => void;
  addEventListener: (type: string, fn: (event: unknown) => void) => void;
  dispatch: (type: string, event?: unknown) => void;
};

function makeFakeDocument() {
  const createElement = (tag: string): FakeEl => {
    const el: FakeEl = {
      tagName: tag,
      style: { cssText: "" },
      dataset: {},
      children: [],
      listeners: {},
      attrs: {},
      textContent: "",
      className: "",
      title: "",
      tabIndex: 0,
      href: "",
      target: "",
      rel: "",
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      setAttribute(key, value) {
        this.attrs[key] = value;
      },
      addEventListener(type, fn) {
        (this.listeners[type] ??= []).push(fn);
      },
      dispatch(type, event = {}) {
        for (const fn of this.listeners[type] ?? []) fn(event);
      },
    };
    return el;
  };
  return { createElement } as unknown as Document;
}

describe("createMilitaryExerciseMarkerElement — 에너지 이상신호와 같은 핀+칩 DOM", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("14px 핀 하나와 두 줄 칩(뱃지·훈련명·위치 / 참여국·기간·출처↗)을 만든다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const [marker] = militaryExerciseHtmlMarkers([baseEx()], { now: NOW });
    const onClick = vi.fn();
    const root = createMilitaryExerciseMarkerElement(marker!, "ko", onClick) as unknown as FakeEl;
    expect(root.className).toBe("military-exercise-marker");
    expect(root.dataset.militaryExerciseId).toBe("ex-1");
    expect(root.dataset.exerciseDomain).toBe("maritime");
    expect(root.style.cssText).toContain("width:16px");

    const [pin, chip] = root.children;
    expect(pin!.style.cssText).toContain("width:14px");
    expect(pin!.style.cssText).toContain("#22d3ee");
    expect(chip!.style.cssText).toContain("font-size:11px");
    expect(chip!.style.cssText).toContain("background:rgba(22,22,22,0.92)");

    const [row1, row2] = chip!.children;
    expect(row1!.children.map((c) => c.textContent)).toEqual([
      "해상 훈련",
      "한미일 다영역훈련 '프리덤 에지'",
      "제주 동·남방 공해상",
    ]);
    const link = row2!.children[2]!;
    expect(row2!.children.map((c) => c.textContent)).toEqual([
      "한국·미국·일본",
      "2026-12-15 ~ 12-21",
      "합동참모본부 발표 인용 · 뉴스핌 ↗",
    ]);
    expect(link.tagName).toBe("a");
    expect(link.href).toBe("https://www.newspim.com/news/view/20261215000051");
    expect(link.target).toBe("_blank");

    // 핀·칩을 누르면 훈련 브리프가 열리고, 출처 링크 클릭은 전파를 멈춘다
    const stop = vi.fn();
    pin!.dispatch("click", { stopPropagation: stop });
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
    link.dispatch("click", { stopPropagation: stop });
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it("출처 URL 이 javascript: 면 링크를 만들지 않고 글자만 보여 준다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const [marker] = militaryExerciseHtmlMarkers(
      [
        baseEx({
          sources: [
            {
              name: "악성 출처",
              url: "javascript:alert(document.cookie)",
              official: false,
            },
          ],
        }),
      ],
      { now: NOW },
    );
    expect(marker!.sourceUrl).toBeNull();
    expect(militaryExerciseCalloutModel(marker!, "ko").linkUrl).toBeNull();

    const root = createMilitaryExerciseMarkerElement(marker!, "ko") as unknown as FakeEl;
    const row2 = root.children[1]!.children[1]!;
    const link = row2.children[2]!;
    expect(link.tagName).toBe("span");
    expect(link.href).toBe("");
    expect(link.textContent).not.toContain("↗");
  });
});
