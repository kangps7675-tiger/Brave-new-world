import { describe, expect, it } from "vitest";
import {
  classifyGdeltPointForLand,
  exerciseRowQualifiesForLand,
  normalizeLandLinkKey,
} from "@/lib/land/landActivitySourceGuards";

const KYIV = { lat: 50.45, lng: 30.52 };
const row = (over: Partial<Parameters<typeof classifyGdeltPointForLand>[0]> = {}) => ({
  queryTag: "ukraine",
  ...KYIV,
  name: "Kyiv",
  url: "https://example.com/news/ukraine-story",
  ...over,
});

/**
 * 2026-12-29 — GDELT는 질의 꼬리표와 육지 좌표만으로 통과했다.
 * 제목·요약을 `land && kind !== "other"`로 분류한 것만 남긴다.
 */
describe("GDELT 육상 활동 카드 가드", () => {
  it("태그가 통과해도 비군사 기사(제목·요약)는 버린다", () => {
    expect(
      classifyGdeltPointForLand(row(), { title: "Ukraine's sunflower harvest hits record high" }),
    ).toBeNull();
    expect(
      classifyGdeltPointForLand(row({ queryTag: "middle-east" }), {
        title: "Israel tech startup raises $200 million",
      }),
    ).toBeNull();
  });

  it("군사 기사라도 kind가 other이면(약한 낱말·분류 불가) 버린다", () => {
    const out = classifyGdeltPointForLand(row(), {
      title: "IED blast wounds 3 soldiers near border",
    });
    expect(out).toBeNull();
  });

  it("질의 꼬리표가 육상 집합이 아니거나 바다 좌표면 버린다", () => {
    expect(
      classifyGdeltPointForLand(row({ queryTag: "maritime" }), {
        title: "Russian shelling kills 2 in Kharkiv region",
      }),
    ).toBeNull();
    // 흑해 한복판(육지 아님)
    expect(
      classifyGdeltPointForLand(row({ lat: 43.5, lng: 34.0 }), {
        title: "Russian shelling kills 2 in Kharkiv region",
      }),
    ).toBeNull();
  });

  it("육상 군사활동 기사는 제목·요약·분류를 실어 통과한다", () => {
    const out = classifyGdeltPointForLand(row({ queryTag: "ukraine" }), {
      title: "Russian shelling kills 2 in Kharkiv region",
      summary: "Artillery hit a village near the front line, officials said.",
    });
    expect(out).not.toBeNull();
    expect(out?.verdict.land).toBe(true);
    expect(out?.verdict.kind).not.toBe("other");
    expect(out?.title).toContain("shelling");
  });

  it("뉴스 스트림에 같은 주소가 없으면 주소 슬러그 제목으로 같은 검증을 한다", () => {
    const slugHit = classifyGdeltPointForLand(
      row({ url: "https://example.com/news/russian-shelling-kills-2-in-kharkiv-region" }),
      null,
    );
    expect(slugHit?.verdict.land).toBe(true);

    const slugMiss = classifyGdeltPointForLand(
      row({ url: "https://example.com/news/ukraines-sunflower-harvest-hits-record-high" }),
      null,
    );
    expect(slugMiss).toBeNull();

    // 주소가 없으면 제목도 요약도 없어 검증할 수 없다 — 버린다
    expect(classifyGdeltPointForLand(row({ url: null }), null)).toBeNull();
  });

  it("주소 비교 키는 대소문자·끝 슬래시·조각을 맞춘다", () => {
    expect(normalizeLandLinkKey("https://Example.com/News/Story/#top")).toBe(
      normalizeLandLinkKey("https://example.com/news/story"),
    );
    expect(normalizeLandLinkKey(null)).toBeNull();
    expect(normalizeLandLinkKey("  ")).toBeNull();
  });
});

describe("육상 훈련 행 가드 — verdict.land 필수", () => {
  it("해상 판정 훈련은 육지 좌표여도 넣지 않는다", () => {
    expect(exerciseRowQualifiesForLand({ land: false }, KYIV)).toBe(false);
    expect(exerciseRowQualifiesForLand({ land: false }, null)).toBe(false);
  });

  it("육상 판정 훈련은 육지 좌표나 좌표 없음일 때만 넣는다", () => {
    expect(exerciseRowQualifiesForLand({ land: true }, KYIV)).toBe(true);
    expect(exerciseRowQualifiesForLand({ land: true }, null)).toBe(true);
    // 육상 판정이라도 좌표가 바다면 버린다
    expect(exerciseRowQualifiesForLand({ land: true }, { lat: 43.5, lng: 34.0 })).toBe(false);
  });
});
