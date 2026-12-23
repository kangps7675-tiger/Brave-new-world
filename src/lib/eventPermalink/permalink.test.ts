import { describe, expect, it } from "vitest";
import {
  eventPermalinkPath,
  eventPermalinkUrl,
  isPermalinkId,
  normalizePermalinkId,
  parseAt,
  utcDate,
  utcStamp,
} from "./permalink";

describe("eventPermalink/permalink", () => {
  it("Liveuamap 숫자 id와 생성 id, 내 케이스 slug를 모두 받는다", () => {
    expect(isPermalinkId("1234567")).toBe(true);
    expect(isPermalinkId("liveua-ukraine-50.450-30.523-3")).toBe(true);
    expect(isPermalinkId("hormuz-tanker-20261207")).toBe(true);
    expect(isPermalinkId("  abc-1  ")).toBe(true);
  });

  it("URL·경로에 실을 수 없는 id는 거른다", () => {
    expect(isPermalinkId("")).toBe(false);
    expect(isPermalinkId(null)).toBe(false);
    expect(isPermalinkId(undefined)).toBe(false);
    expect(isPermalinkId("-leading-dash")).toBe(false);
    expect(isPermalinkId("a/b")).toBe(false);
    expect(isPermalinkId("a?b=1")).toBe(false);
    expect(isPermalinkId("liveua:123")).toBe(true);
    expect(isPermalinkId("case:hormuz-tanker")).toBe(true);
    expect(isPermalinkId("..")).toBe(false);
    expect(isPermalinkId(".")).toBe(false);
    expect(isPermalinkId("가나다")).toBe(false);
    expect(isPermalinkId("a".repeat(121))).toBe(false);
    expect(isPermalinkId("a".repeat(120))).toBe(true);
  });

  it("퍼센트 인코딩은 한 번만 풀고, 풀어도 모양이 아니면 null", () => {
    expect(normalizePermalinkId("liveua-ukraine-1")).toBe("liveua-ukraine-1");
    expect(normalizePermalinkId("%6Civeua-ukraine-1")).toBe("liveua-ukraine-1");
    expect(normalizePermalinkId("a%2Fb")).toBeNull();
    expect(normalizePermalinkId("%E0%A4%A")).toBeNull();
    expect(normalizePermalinkId("   ")).toBeNull();
  });

  it("경로는 /e/{id} 하나이고, id는 다시 인코딩한다", () => {
    expect(eventPermalinkPath("liveua-ukraine-1")).toBe("/e/liveua-ukraine-1");
    expect(eventPermalinkPath("a b")).toBe("/e/a%20b");
  });

  it("오리진을 주면 절대 주소, 없으면 경로", () => {
    expect(eventPermalinkUrl("abc", "https://conflict-view.example")).toBe(
      "https://conflict-view.example/e/abc",
    );
    expect(eventPermalinkUrl("abc", "https://conflict-view.example/")).toBe(
      "https://conflict-view.example/e/abc",
    );
    expect(eventPermalinkUrl("abc")).toBe("/e/abc");
  });

  it("시각은 UTC로 못 박는다 — 로컬 시간대에 흔들리지 않는다", () => {
    const at = Date.parse("2026-12-07T04:12:34.000Z");
    expect(utcStamp(at)).toBe("2026-12-07 04:12 UTC");
    expect(utcDate(at)).toBe("2026-12-07");
    expect(utcStamp(null)).toBe("—");
    expect(utcStamp(Number.NaN)).toBe("—");
    expect(utcDate(undefined)).toBe("—");
  });

  it("ISO 문자열은 읽고, 못 읽으면 null", () => {
    expect(parseAt("2026-12-07T04:12:00Z")).toBe(Date.parse("2026-12-07T04:12:00Z"));
    expect(parseAt("nope")).toBeNull();
    expect(parseAt(null)).toBeNull();
  });
});
