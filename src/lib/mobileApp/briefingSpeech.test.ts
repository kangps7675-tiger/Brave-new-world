import { describe, expect, it } from "vitest";
import {
  BRIEFING_MAX_KO,
  briefingVoiceLang,
  buildBriefingScript,
  firstSentence,
  speechSupported,
} from "@/lib/mobileApp/briefingSpeech";
import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";

const NOW = Date.parse("2026-12-08T08:00:00Z");

function row(over: Partial<MobileFeedRow> & { id: string }): MobileFeedRow {
  return {
    title: "호르무즈 해협 통항 중단",
    place: "호르무즈",
    at: NOW,
    lat: 26.6,
    lng: 56.3,
    verdict: "likely",
    sourceCount: 1,
    docCount: 0,
    summary: "이란 혁명수비대가 상선 두 척을 나포했다. 보험료가 뛰었다.",
    ...over,
  };
}

describe("1분 듣기 대본", () => {
  it("세 장을 차례로 읽고 확인 상태를 말한다", () => {
    const script = buildBriefingScript([
      row({ id: "a" }),
      row({ id: "b", place: "홍해", verdict: "confirmed", sourceCount: 2 }),
      row({ id: "c", place: "한반도", verdict: "nodata", sourceCount: 0, summary: "" }),
    ]);
    expect(script).toContain("오늘 핵심 사건 세 가지입니다");
    expect(script).toContain("호르무즈");
    expect(script).toContain("홍해에서");
    expect(script).toContain("확인");
    expect(script).toContain("자료 없음");
    expect(script).toContain("여기까지");
  });

  it("영어 대본은 영어로 시작한다", () => {
    // 카드의 장소 이름은 카드를 만들 때 화면 언어로 정해진다
    const script = buildBriefingScript([row({ id: "a", place: "Hormuz" })], true);
    expect(script.startsWith("Today's three cases")).toBe(true);
    expect(script).toContain("In Hormuz");
  });

  it("사건이 없으면 읽을 것이 없다", () => {
    expect(buildBriefingScript([])).toBe("");
    expect(buildBriefingScript([], true)).toBe("");
  });

  it("1분을 넘지 않게 자른다", () => {
    const long = "가".repeat(400);
    const rows = [
      row({ id: "a", summary: long }),
      row({ id: "b", place: "홍해", summary: long }),
      row({ id: "c", place: "한반도", summary: long }),
    ];
    const script = buildBriefingScript(rows);
    expect(script.length).toBeLessThanOrEqual(BRIEFING_MAX_KO + 40);
  });

  it("요약은 첫 문장만 읽는다", () => {
    expect(firstSentence("첫 문장이다. 둘째 문장이다.")).toBe("첫 문장이다.");
    expect(firstSentence("")).toBe("");
    expect(firstSentence("가".repeat(200)).endsWith("…")).toBe(true);
  });

  it("소리 내어 읽기 지원 여부는 브라우저가 없으면 false", () => {
    expect(speechSupported()).toBe(false);
  });

  it("목소리 언어는 대본 언어를 따른다", () => {
    expect(briefingVoiceLang(false)).toBe("ko-KR");
    expect(briefingVoiceLang(true)).toBe("en-US");
  });

  it("엠대시를 쓰지 않는다", () => {
    const script = buildBriefingScript([row({ id: "a" })]);
    expect(script).not.toContain("—");
  });
});
