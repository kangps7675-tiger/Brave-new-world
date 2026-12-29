import { describe, expect, it } from "vitest";
import { theaterFromTitle } from "@/lib/news/theaterFromTitle";

describe("세계면 기사 전장 고르기 (2026-12-23)", () => {
  it("한 전장 낱말만 있으면 그 전장", () => {
    expect(theaterFromTitle("Ukraine claims first successful FP-7 ballistic missile strike")).toBe("russia-ukraine");
    expect(theaterFromTitle("Attacks Spread Across Persian Gulf, as Targets in Iraq and Kuwait Are Hit")).toBe("middle-east");
    expect(theaterFromTitle("N. Korea condemns Japan's revised security documents")).toBe(null);
  });

  it("낱말이 없거나 비기면 null", () => {
    expect(theaterFromTitle("Serbia Factory Blast Kills 20")).toBe(null);
    expect(theaterFromTitle("Russia and Iran sign defense pact")).toBe(null);
  });

  it("더 많이 나온 전장을 고른다", () => {
    expect(theaterFromTitle("Russian drones hit Kyiv as Iran denies supplying parts")).toBe("russia-ukraine");
  });

  it("한글 «…이란» 조사형과 «Indianapolis·Indiana»는 나라 이름이 아니다 (2026-12-29)", () => {
    expect(theaterFromTitle("전쟁이란 무엇인가")).toBe(null);
    expect(theaterFromTitle("Indianapolis Colts sign quarterback")).toBe(null);
    expect(theaterFromTitle("Indiana factory fire")).toBe(null);
    // 정상 회귀
    expect(theaterFromTitle("이란, 미사일 발사")).toBe("middle-east");
    expect(theaterFromTitle("India and Pakistan trade fire")).toBe("south-asia");
    expect(theaterFromTitle("Indian Navy holds drill in Arabian Sea")).toBe("south-asia");
  });
});
