import { describe, expect, it } from "vitest";
import { KOREA_LINK_MAP, LINK_CHANNELS, channelCoverage, isStale, isUsableForCard, linkEntry, usableEntries } from "./index";

describe("한국 연결 지도 데이터", () => {
  it("항목 id는 겹치지 않고 갈래 이름으로 시작한다", () => {
    const ids = KOREA_LINK_MAP.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of KOREA_LINK_MAP) expect(e.id.startsWith(`${e.channel}.`)).toBe(true);
  });

  it("모든 갈래에 항목이 있다", () => {
    for (const c of LINK_CHANNELS) expect(KOREA_LINK_MAP.some((e) => e.channel === c)).toBe(true);
  });

  it("확인 못 한 항목은 값이 비어 있고, 나머지는 값과 출처가 있다", () => {
    for (const e of KOREA_LINK_MAP) {
      if (e.confidence === "unverified") {
        expect(e.value, e.id).toBeNull();
      } else {
        expect(e.value, e.id).not.toBeNull();
        expect(e.sources.length, e.id).toBeGreaterThan(0);
      }
    }
  });

  it("모든 항목에 기준 시점·주기가 있고, 출처는 주소와 확인일을 가진다", () => {
    for (const e of KOREA_LINK_MAP) {
      expect(e.asOf.trim().length, e.id).toBeGreaterThan(0);
      expect(e.refreshDays, e.id).toBeGreaterThan(0);
      for (const s of e.sources) {
        expect(s.url, e.id).toMatch(/^https?:\/\//);
        expect(s.retrievedAt, e.id).toMatch(/^\d{4}-\d\d-\d\d$/);
      }
    }
  });

  it("카드에 쓸 수 있는 항목에는 확인 못 한 항목이 섞이지 않는다", () => {
    const usable = usableEntries();
    expect(usable.length).toBeGreaterThan(0);
    expect(usable.every((e) => e.confidence !== "unverified" && e.value != null)).toBe(true);
    expect(usable.length).toBe(KOREA_LINK_MAP.filter(isUsableForCard).length);
  });

  it("확인일에서 주기가 지나면 낡은 값으로 본다", () => {
    const e = KOREA_LINK_MAP.find(isUsableForCard)!;
    const base = Math.min(...e.sources.map((s) => Date.parse(s.retrievedAt)));
    expect(isStale(e, base + (e.refreshDays - 1) * 86_400_000)).toBe(false);
    expect(isStale(e, base + (e.refreshDays + 1) * 86_400_000)).toBe(true);
  });

  it("갈래별 현황 합계가 전체 항목 수와 같다", () => {
    const cov = channelCoverage();
    const sum = LINK_CHANNELS.reduce((n, c) => n + cov[c].total, 0);
    expect(sum).toBe(KOREA_LINK_MAP.length);
    expect(linkEntry(KOREA_LINK_MAP[0]!.id)).toBe(KOREA_LINK_MAP[0]);
  });
});
