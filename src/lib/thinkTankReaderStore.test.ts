import { beforeEach, describe, expect, it } from "vitest";
import {
  closeThinkTankReader,
  getThinkTankReaderState,
  httpUrlOrNull,
  openThinkTankReader,
  resetThinkTankReader,
  subscribeThinkTankReader,
  type ThinkTankReaderTarget,
} from "@/lib/thinkTankReaderStore";

const target: ThinkTankReaderTarget = {
  title: "Russia's Missile Campaign Against Ukraine's Energy Grid",
  url: "https://www.rusi.org/explore-our-research/publications/commentary/rusia-missile-campaign",
  org: "RUSI",
  publishedAt: "2026-12-18T09:00:00.000Z",
  summary: "  A short summary from the feed.  ",
};

beforeEach(() => {
  resetThinkTankReader();
});

describe("thinkTankReaderStore · 싱크탱크 리더 열기", () => {
  it("openThinkTankReader는 글 한 벌을 싣고 구독자에게 알린다", () => {
    let calls = 0;
    const off = subscribeThinkTankReader(() => {
      calls += 1;
    });
    expect(openThinkTankReader(target, 1_000)).toBe(true);
    const state = getThinkTankReaderState();
    expect(state?.target.title).toBe(target.title);
    expect(state?.target.url).toBe(target.url);
    expect(state?.target.org).toBe("RUSI");
    expect(state?.target.summary).toBe("A short summary from the feed.");
    expect(state?.at).toBe(1_000);
    expect(calls).toBe(1);

    off();
    closeThinkTankReader();
    expect(getThinkTankReaderState()).toBeNull();
    expect(calls).toBe(1);
  });

  it("보는 사람이 없을 때 닫아도 아무 일도 하지 않는다", () => {
    let calls = 0;
    subscribeThinkTankReader(() => {
      calls += 1;
    });
    closeThinkTankReader();
    expect(calls).toBe(0);
    expect(getThinkTankReaderState()).toBeNull();
  });

  it("http(s)가 아닌 주소로는 열지 않는다", () => {
    for (const bad of ["", "   ", "javascript:alert(1)", "data:text/html,hi", "/relative/path", "ftp://example.com/a"]) {
      expect(openThinkTankReader({ ...target, url: bad })).toBe(false);
    }
    expect(getThinkTankReaderState()).toBeNull();
    expect(httpUrlOrNull("https://www.csis.org/analysis/a")).toBe("https://www.csis.org/analysis/a");
    expect(httpUrlOrNull("http://example.com/a")).toBe("http://example.com/a");
    expect(httpUrlOrNull("javascript:alert(1)")).toBeNull();
  });

  it("제목이 비면 주소의 호스트 이름을 쓰고, 빈 기관·요약은 null로 둔다", () => {
    expect(openThinkTankReader({ title: "   ", url: "https://beyondparallel.csis.org/satellite-image/", org: " ", summary: "  " })).toBe(true);
    const state = getThinkTankReaderState();
    expect(state?.target.title).toBe("beyondparallel.csis.org");
    expect(state?.target.org).toBeNull();
    expect(state?.target.summary).toBeNull();
  });
});
