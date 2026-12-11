import { describe, expect, it } from "vitest";
import {
  issueCountDelta,
  issueMaterialReadKey,
  issueMonthLabel,
  issueShortDate,
  issueSlotLabel,
  issueSlotReason,
  issueTitleOf,
} from "./display";
import type { LineupEntry } from "./lineup";

const entry = (over: Partial<LineupEntry>): LineupEntry => ({
  id: "gaza",
  slot: "rotating",
  how: "ranked",
  sources: 5,
  items: 12,
  orgs: ["CSIS", "Brookings"],
  ...over,
});

describe("장기 사안 화면 글자", () => {
  it("달 이름과 짧은 날짜", () => {
    expect(issueMonthLabel("2026-12", false)).toBe("2026년 12월");
    expect(issueMonthLabel("2026-12", true)).toBe("2026-12");
    expect(issueMonthLabel("unknown", false)).toBe("날짜 미상");
    expect(issueShortDate("2026-12-09T10:00:00Z", false)).toBe("12.09");
    expect(issueShortDate("2026-03-01", true)).toBe("Mar 1");
    expect(issueShortDate("", false)).toBe("미상");
  });

  it("건수 차이", () => {
    expect(issueCountDelta(5, 5, false)).toBe("같음");
    expect(issueCountDelta(7, 4, false)).toBe("+3건");
    expect(issueCountDelta(2, 4, true)).toBe("-2");
  });

  it("자리 이름과 까닭은 웹과 같은 문장을 쓴다", () => {
    expect(issueSlotLabel(entry({ slot: "fixed", how: null }), false)).toBe("고정");
    expect(issueSlotLabel(entry({}), false)).toBe("이번 달");
    expect(issueSlotLabel(null, false)).toBe("");
    expect(issueSlotReason(entry({}), { basisMonth: "2026-11" }, false)).toBe(
      "이번 달 자리: 2026년 11월에 연구기관 5곳이 다뤘습니다(글 12건). 나머지 후보 중 가장 많습니다. CSIS, Brookings.",
    );
    expect(issueSlotReason(entry({ how: "fallback" }), { basisMonth: "2026-11" }, false)).toContain("기본 순서로 채웠습니다");
  });

  it("한국어 화면은 번역 제목을 먼저 쓴다", () => {
    expect(issueTitleOf({ title: "Front update", titleKo: "전선 소식" }, false)).toBe("전선 소식");
    expect(issueTitleOf({ title: "Front update", titleKo: "전선 소식" }, true)).toBe("Front update");
    expect(issueTitleOf({ title: "Front update", titleKo: "" }, false)).toBe("Front update");
  });

  it("읽음 열쇠 — 연구기관 글은 심층 보고서 연구 근거와 같은 열쇠", () => {
    expect(issueMaterialReadKey({ kind: "research", url: "https://x.org/a" })).toBe("research:https://x.org/a");
    expect(issueMaterialReadKey({ kind: "official", url: "https://gov/a" })).toBe("issue-doc:https://gov/a");
  });
});
