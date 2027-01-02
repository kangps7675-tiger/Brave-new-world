import { describe, expect, it } from "vitest";
import { OFFICIAL_PUBLIC_DOMAIN_VIDEOS } from "@/data/officialPublicDomainVideos";
import {
  isOfficialVideoTopic,
  matchOfficialVideos,
  pickOfficialVideo,
  resolveOfficialVideo,
} from "@/lib/officialVideo/matchOfficialVideo";

describe("matchOfficialVideo — 확인된 공식 영상만 결정론적으로 고른다", () => {
  it("이란·에픽 퓨리 주제가 아니면 붙지 않는다", () => {
    expect(isOfficialVideoTopic("Russian strikes on Kharkiv power grid")).toBe(false);
    expect(matchOfficialVideos("Russian strikes on Kharkiv power grid")).toEqual([]);
    expect(matchOfficialVideos("우크라이나 하르키우 공습")).toEqual([]);
    expect(matchOfficialVideos("")).toEqual([]);
    // 이란 얘기라도 타격·군사 주제가 아니면 붙지 않는다
    expect(matchOfficialVideos("Iran protests continue in Tehran")).toEqual([]);
  });

  it("에픽 퓨리·토마호크·전투기·타격 단어로 맞는 영상을 고른다", () => {
    const tomahawk = matchOfficialVideos(
      "U.S. destroyers launch Tomahawk missiles during Operation Epic Fury",
    );
    expect(tomahawk.length).toBeGreaterThan(0);
    expect(tomahawk[0]!.dvidsId).toBe("1034785");

    const carrier = matchOfficialVideos("미 해군 항모 전투기, 에픽 퓨리 재개에 출격");
    expect(carrier[0]!.dvidsId).toBe("1034787");

    const strike = matchOfficialVideos("미군, 이란 군사 목표물 타격 재개");
    expect(strike[0]!.dvidsId).toBe("1034788");

    const start = matchOfficialVideos("CENTCOM initiates combat operations against IRGC");
    expect(start[0]!.dvidsId).toBe("1034784");
  });

  it("주제는 맞는데 구체 단어가 없으면 작전 개시 영상 하나만 기본으로 붙는다", () => {
    const picked = matchOfficialVideos("Operation Epic Fury update");
    expect(picked.map((v) => v.dvidsId)).toEqual(["1034784"]);
  });

  it("같은 입력이면 언제나 같은 결과, 상한을 지킨다", () => {
    const text = "Operation Epic Fury: destroyers launch Tomahawk, carrier fighter jets strike IRGC";
    const a = matchOfficialVideos(text);
    const b = matchOfficialVideos(text);
    expect(a).toEqual(b);
    expect(a.length).toBeLessThanOrEqual(2);
    expect(new Set(a.map((v) => v.dvidsId)).size).toBe(a.length);
  });

  it("검사 못 넘는 값이 섞인 카탈로그는 무시한다", () => {
    const broken = OFFICIAL_PUBLIC_DOMAIN_VIDEOS.map((v, i) =>
      i === 0 ? { ...v, videoUrl: "https://evil.example/x.mp4" } : v,
    );
    const picked = matchOfficialVideos("Operation Epic Fury", broken, 4);
    expect(picked.some((v) => v.dvidsId === "1034784")).toBe(false);
    // 기본 영상까지 검사를 못 넘으면 아무것도 붙지 않는다
    expect(picked).toEqual([]);
    // 카탈로그가 비어도 아무것도 붙지 않는다
    expect(matchOfficialVideos("Operation Epic Fury", [], 2)).toEqual([]);
  });

  it("pickOfficialVideo · resolveOfficialVideo — 빈 글은 null, 유효 메타는 그대로", () => {
    expect(pickOfficialVideo([null, undefined, "   "])).toBeNull();
    expect(pickOfficialVideo([null, "Operation Epic Fury strikes on Iran"])).not.toBeNull();
    const valid = OFFICIAL_PUBLIC_DOMAIN_VIDEOS[1]!;
    expect(resolveOfficialVideo(valid, ["아무 글이나"])?.dvidsId).toBe(valid.dvidsId);
    expect(resolveOfficialVideo({ evil: true }, ["Operation Epic Fury strikes on Iran"])?.dvidsId).toBe(
      "1034788",
    );
    expect(resolveOfficialVideo(null, ["Russian strikes on Kharkiv"])).toBeNull();
  });
});
