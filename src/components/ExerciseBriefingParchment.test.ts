import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ExerciseBriefingParchment,
  buildExerciseBriefingContent,
} from "@/components/ExerciseBriefingParchment";
import type { MilitaryExercise } from "@/lib/militaryExercises";

const LAND_EXERCISE: MilitaryExercise = {
  id: "ex-brief-land",
  title: "US Army artillery drill at Fort Irwin",
  summary: "미 육군 포병 대대가 포트 어윈에서 실사격 훈련을 실시했다.",
  performer: "US",
  exerciseKind: "official_statement",
  locationLabel: "포트 어윈 국립훈련센터",
  domain: "land",
  actors: ["us"],
  coalition: null,
  theater: null,
  lat: 35.26,
  lng: -116.68,
  geojson: null,
  startsAt: "2026-12-15",
  endsAt: "2026-12-21",
  announcedAt: "2026-12-14T00:00:00.000Z",
  confidence: "announced_osint",
  sources: [{ name: "DVIDS", url: "https://www.dvidshub.net/example", official: true }],
  rfGapNote: null,
  active: true,
  ingestedAt: "2026-12-14T00:00:00.000Z",
};

describe("buildExerciseBriefingContent — 훈련 상세/브리프", () => {
  it("구분·참여국·위치·기간을 적고, 원문 주소는 글자 대신 별도 링크 값으로 둔다", () => {
    const brief = buildExerciseBriefingContent(LAND_EXERCISE, "ko");
    expect(brief).not.toBeNull();
    expect(brief!.title).toBe("육상 훈련 · US Army artillery drill at Fort Irwin");
    const text = brief!.paragraphs.join("\n");
    expect(text).toContain("구분: 육상 훈련");
    expect(text).toContain("참여국: 미국");
    expect(text).toContain("위치: 포트 어윈 국립훈련센터");
    expect(text).toContain("기간: 2026-12-15 ~ 12-21");
    expect(text).toContain("출처: DVIDS");
    expect(text).not.toContain("https://");
    expect(brief!.sourceUrl).toBe("https://www.dvidshub.net/example");
    expect(text).toContain("지명 기준 대략 위치");
  });

  it("영어 브리프도 같은 항목을 영어로 적는다", () => {
    const brief = buildExerciseBriefingContent(LAND_EXERCISE, "en");
    expect(brief!.title).toBe("Land exercise · US Army artillery drill at Fort Irwin");
    const text = brief!.paragraphs.join("\n");
    expect(text).toContain("Type: Land exercise");
    expect(text).toContain("Period: 2026-12-15 ~ 12-21");
    expect(text).toContain("Approximate place reference");
  });

  it("좌표가 없어도 다각형 중심이 있으면 브리프를 만든다", () => {
    const brief = buildExerciseBriefingContent(
      {
        ...LAND_EXERCISE,
        lat: null,
        lng: null,
        geojson: {
          type: "Polygon",
          coordinates: [[[119.3, 21.8], [122.1, 21.8], [122.1, 25.4], [119.3, 25.4], [119.3, 21.8]]],
        },
      },
      "ko",
    );
    expect(brief).not.toBeNull();
    expect(Number.isFinite(brief!.lat)).toBe(true);
  });

  it("좌표도 다각형도 없으면 브리프를 만들지 않는다", () => {
    expect(
      buildExerciseBriefingContent({ ...LAND_EXERCISE, lat: null, lng: null, geojson: null }, "ko"),
    ).toBeNull();
  });
});

describe("훈련 브리프 화면 구성", () => {
  const withPhoto: MilitaryExercise = {
    ...LAND_EXERCISE,
    sources: [
      { name: "DVIDS", url: "https://www.dvidshub.net/example", official: true, imageUrl: "https://cdn.example.com/a.jpg" },
    ],
  };

  it("구분 딱지·제목·사실표·주의 문구를 따로 담는다", () => {
    const brief = buildExerciseBriefingContent(LAND_EXERCISE, "ko")!;
    expect(brief.kicker).toBe("육상 훈련");
    expect(brief.headline).toBe("US Army artillery drill at Fort Irwin");
    expect(brief.facts.map((f) => f.label)).toEqual(["확실도", "참여국", "위치", "기간", "출처"]);
    expect(brief.lede).toContain("실사격");
    expect(brief.notes[0]).toContain("공식 훈련 경계 아님");
  });

  it("요약이 없으면 본문을 지어내지 않고 없다고 적는다", () => {
    const brief = buildExerciseBriefingContent({ ...LAND_EXERCISE, summary: null }, "ko")!;
    expect(brief.lede).toBeNull();
    const html = renderToStaticMarkup(
      createElement(ExerciseBriefingParchment, { briefing: brief, lang: "ko", onDismiss: () => {}, onFlyTo: () => {} }),
    );
    expect(html).toContain("공시나 공개 요약이 없습니다.");
  });

  it("출처 기사 사진이 있으면 출처 이름과 한계 문구를 함께 단다", () => {
    const brief = buildExerciseBriefingContent(withPhoto, "ko")!;
    expect(brief.photo).toEqual({ url: "https://cdn.example.com/a.jpg", credit: "DVIDS" });
    const html = renderToStaticMarkup(
      createElement(ExerciseBriefingParchment, { briefing: brief, lang: "ko", onDismiss: () => {}, onFlyTo: () => {} }),
    );
    expect(html).toContain("data-exercise-photo");
    expect(html).toContain("DVIDS 기사의 대표 이미지");
    expect(html).toContain("현장 사진이 아닐 수 있습니다");
    expect(html).toContain("parchment-letter--news-flash");
  });

  it("사진이 없거나 http(s)가 아니면 사진 칸을 그리지 않는다", () => {
    expect(buildExerciseBriefingContent(LAND_EXERCISE, "ko")!.photo).toBeNull();
    const bad = { ...LAND_EXERCISE, sources: [{ name: "DVIDS", url: "https://a.example/x", imageUrl: "javascript:alert(1)" }] };
    expect(buildExerciseBriefingContent(bad, "ko")!.photo).toBeNull();
  });
});

