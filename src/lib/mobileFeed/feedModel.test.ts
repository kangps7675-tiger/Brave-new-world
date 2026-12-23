import { describe, expect, it } from "vitest";
import {
  MOBILE_FEED_FILTERS,
  filterMobileFeedRows,
  mobileFeedCounts,
  mobileFeedEmptyText,
  mobileFeedPaneLabel,
  mobileFeedPlace,
  mobileFeedRowFrom,
  mobileFeedSummary,
  mobileFeedUtcStamp,
  nextMobileFeedPane,
  sortMobileFeedRows,
  visibleMobileFeedRows,
  type MobileFeedRow,
} from "@/lib/mobileFeed/feedModel";

function row(id: string, at: number, verdict: MobileFeedRow["verdict"] = "likely"): MobileFeedRow {
  return {
    id,
    title: `사건 ${id}`,
    place: "베이루트",
    at,
    lat: 33.89,
    lng: 35.5,
    verdict,
    sourceCount: verdict === "confirmed" ? 3 : verdict === "likely" ? 1 : 0,
    docCount: 0,
    summary: "",
  };
}

describe("sortMobileFeedRows", () => {
  it("최신 사건이 먼저 온다", () => {
    const sorted = sortMobileFeedRows([row("old", 1_000), row("new", 3_000), row("mid", 2_000)]);
    expect(sorted.map((r) => r.id)).toEqual(["new", "mid", "old"]);
  });

  it("같은 시각이면 id 순으로 고정한다", () => {
    const sorted = sortMobileFeedRows([row("b", 5_000), row("a", 5_000), row("c", 5_000)]);
    expect(sorted.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("들어온 배열을 바꾸지 않는다", () => {
    const input = [row("old", 1_000), row("new", 3_000)];
    const before = input.map((r) => r.id);
    sortMobileFeedRows(input);
    expect(input.map((r) => r.id)).toEqual(before);
  });

  it("시각이 비어 있으면(0) 맨 뒤로 보낸다", () => {
    const sorted = sortMobileFeedRows([row("no-time", Number.NaN), row("dated", 2_000)]);
    expect(sorted.map((r) => r.id)).toEqual(["dated", "no-time"]);
  });
});

describe("filterMobileFeedRows / mobileFeedCounts", () => {
  const rows = [
    row("c1", 3_000, "confirmed"),
    row("c2", 2_000, "confirmed"),
    row("l1", 1_500, "likely"),
    row("n1", 1_000, "nodata"),
  ];

  it("상태 칸으로 거른다", () => {
    expect(filterMobileFeedRows(rows, "confirmed").map((r) => r.id)).toEqual(["c1", "c2"]);
    expect(filterMobileFeedRows(rows, "likely").map((r) => r.id)).toEqual(["l1"]);
    expect(filterMobileFeedRows(rows, "nodata").map((r) => r.id)).toEqual(["n1"]);
  });

  it("전체 칸은 하나도 빼지 않는다", () => {
    expect(filterMobileFeedRows(rows, "all")).toHaveLength(4);
  });

  it("칩 숫자는 거르기 전 목록을 센다", () => {
    expect(mobileFeedCounts(rows)).toEqual({ all: 4, confirmed: 2, likely: 1, solo: 0, nodata: 1 });
  });

  it("필터 칸 순서는 전체·확인·유력·단독 보도·자료 없음", () => {
    expect(MOBILE_FEED_FILTERS).toEqual(["all", "confirmed", "likely", "solo", "nodata"]);
  });
});

describe("visibleMobileFeedRows", () => {
  it("정렬한 뒤 거르고 상한에서 자른다", () => {
    const rows = [row("a", 1_000), row("b", 4_000), row("c", 2_000), row("d", 3_000)];
    expect(visibleMobileFeedRows(rows, "all", 3).map((r) => r.id)).toEqual(["b", "d", "c"]);
  });

  it("상한이 0이면 빈 목록", () => {
    expect(visibleMobileFeedRows([row("a", 1_000)], "all", 0)).toEqual([]);
  });
});

describe("nextMobileFeedPane / mobileFeedPaneLabel", () => {
  it("누를 때마다 피드 ↔ 지도", () => {
    expect(nextMobileFeedPane("feed")).toBe("map");
    expect(nextMobileFeedPane("map")).toBe("feed");
  });

  it("지구본이 있는 화면은 지구본, 폰은 지도라고 적는다", () => {
    expect(mobileFeedPaneLabel("feed", "globe")).toBe("피드");
    expect(mobileFeedPaneLabel("map", "globe")).toBe("지구본");
    expect(mobileFeedPaneLabel("map", "map")).toBe("지도");
    expect(mobileFeedPaneLabel("map", "map", true)).toBe("Map");
  });
});

describe("mobileFeedPlace / mobileFeedUtcStamp", () => {
  it("지명이 있으면 지명을 쓴다", () => {
    expect(mobileFeedPlace(" 하르키우 ", 49.99, 36.23)).toBe("하르키우");
  });

  it("지명이 없으면 좌표를 쓴다", () => {
    expect(mobileFeedPlace("", -33.9, -70.6)).toBe("33.90°S 70.60°W");
  });

  it("좌표까지 없으면 위치 미상", () => {
    expect(mobileFeedPlace(null, Number.NaN, Number.NaN)).toBe("위치 미상");
    expect(mobileFeedPlace(null, 0, 0, true)).toBe("No place");
  });

  it("시각은 분 단위 UTC로 적는다", () => {
    expect(mobileFeedUtcStamp(Date.UTC(2026, 11, 6, 18, 52, 31))).toBe("12-06 18:52 UTC");
    expect(mobileFeedUtcStamp(null)).toBe("—");
  });
});

describe("mobileFeedRowFrom / mobileFeedSummary", () => {
  it("속보 본문을 요약으로 쓰고 여러 줄은 한 줄로 편다", () => {
    const item = {
      id: "x1",
      title: "제목",
      place: "",
      at: 1_000,
      lat: 10,
      lng: 20,
      detail: "첫 줄",
      liveua: { bodyKo: "  도시가\n 공격을 받았다  " },
    } as unknown as Parameters<typeof mobileFeedRowFrom>[0];
    expect(mobileFeedSummary(item)).toBe("도시가 공격을 받았다");
    const built = mobileFeedRowFrom(item, "likely", 1, 2);
    expect(built.place).toBe("10.00°N 20.00°E");
    expect(built.summary).toBe("도시가 공격을 받았다");
    expect(built.sourceCount).toBe(1);
    expect(built.docCount).toBe(2);
  });

  it("본문이 없으면 요약은 빈 문자열", () => {
    const item = {
      id: "x2",
      title: "제목",
      place: "키이우",
      at: 1_000,
      lat: 50.45,
      lng: 30.52,
      detail: null,
    } as unknown as Parameters<typeof mobileFeedRowFrom>[0];
    expect(mobileFeedSummary(item)).toBe("");
  });

  it("긴 본문은 한 줄 요약으로 자른다", () => {
    const long = "가".repeat(400);
    const item = { detail: long } as unknown as Parameters<typeof mobileFeedSummary>[0];
    const out = mobileFeedSummary(item);
    expect(out.length).toBeLessThanOrEqual(160);
    expect(out.endsWith("…")).toBe(true);
  });

  it("요약에 섞인 생 URL은 글자로 남기지 않는다", () => {
    const item = {
      liveua: { body: "General Staff reports clashes https://example.com/b" },
    } as unknown as Parameters<typeof mobileFeedSummary>[0];
    const out = mobileFeedSummary(item);
    expect(out).toBe("General Staff reports clashes");
    expect(out).not.toContain("https://");
  });

  it("음수 출처·문서 수는 0으로 막는다", () => {
    const item = {
      id: "x3",
      title: "제목",
      place: "가자",
      at: 1_000,
      lat: 31.4,
      lng: 34.3,
      detail: "",
    } as unknown as Parameters<typeof mobileFeedRowFrom>[0];
    const built = mobileFeedRowFrom(item, "nodata", -2, -1);
    expect(built.sourceCount).toBe(0);
    expect(built.docCount).toBe(0);
  });
});

describe("mobileFeedEmptyText", () => {
  it("칸마다 왜 비었는지 다른 말을 쓴다", () => {
    const all = mobileFeedEmptyText("all");
    const confirmed = mobileFeedEmptyText("confirmed");
    expect(all.title).not.toBe(confirmed.title);
    expect(confirmed.note).toContain("독립 매체");
    expect(mobileFeedEmptyText("nodata", true).title).toBe("Nothing without a source");
  });
});
