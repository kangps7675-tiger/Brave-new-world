import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { peopleNewsFrom } from "@/lib/leadership/leaderIndex";
import type { NewsStreamItem } from "@/lib/news/types";
import { LeadershipTrendsPanel } from "./LeadershipTrendsPanel";

/**
 * 하단 뉴스 창의 「인물 동향」 탭.
 *
 * 인물 이름이 제목에 나온 속보만 붙는지, 인사 교체 줄이 그 사람 칸으로 가는 링크인지 본다.
 * 이름이 없는 기사가 섞이면 이 탭은 그냥 뉴스 목록이 되어 버린다.
 */

function item(overrides: Partial<NewsStreamItem>): NewsStreamItem {
  return {
    id: "n1",
    title: "Rubio meets counterparts in Brussels",
    link: "https://example.com/n1",
    source: "Reuters",
    pubDate: "2026-12-09T08:00:00Z",
    theater: "global",
    trustTier: 1,
    ...overrides,
  };
}

describe("인물 속보 고르기", () => {
  it("제목에 조직도 인물의 이름이 나온 것만 남긴다", () => {
    const rows = peopleNewsFrom(
      [
        item({ id: "a", title: "Rubio meets counterparts in Brussels", link: "https://example.com/a" }),
        item({ id: "b", title: "Ferry service resumes in the Aegean", link: "https://example.com/b" }),
      ],
      "en",
    );
    expect(rows.map((row) => row.item.id)).toEqual(["a"]);
    expect(rows[0]!.leaders.map((leader) => leader.id)).toContain("rubio");
  });

  it("최신순으로 놓고 같은 링크는 한 번만 센다", () => {
    const rows = peopleNewsFrom(
      [
        item({ id: "old", title: "Putin meets envoys", link: "https://example.com/x", pubDate: "2026-12-08T08:00:00Z" }),
        item({ id: "new", title: "Putin speaks to the cabinet", link: "https://example.com/y", pubDate: "2026-12-09T08:00:00Z" }),
        item({ id: "dup", title: "Putin speaks again", link: "https://example.com/y", pubDate: "2026-12-09T07:00:00Z" }),
      ],
      "en",
    );
    expect(rows.map((row) => row.item.id)).toEqual(["new", "old"]);
  });

  it("한국어 화면에서는 번역 제목으로 찾는다", () => {
    const rows = peopleNewsFrom(
      [item({ id: "ko", title: "Rubio in Brussels", titleKo: "루비오, 브뤼셀에서 동맹국과 회동" })],
      "ko",
    );
    expect(rows).toHaveLength(1);
  });
});

describe("인물 동향 탭 화면", () => {
  const html = renderToStaticMarkup(
    createElement(LeadershipTrendsPanel, {
      lang: "ko",
      now: Date.parse("2026-12-09T09:00:00Z"),
      peopleNews: peopleNewsFrom(
        [item({ id: "a", title: "Rubio meets counterparts", titleKo: "루비오, 브뤼셀에서 회동" })],
        "ko",
      ),
    }),
  );

  it("인물 속보와 인사 교체를 한 화면에 둔다", () => {
    expect(html).toContain("인물 속보");
    expect(html).toContain("인사 교체");
  });

  it("이름을 누르면 그 사람의 칸이 열리는 주소로 간다", () => {
    expect(html).toContain('href="/leadership?leader=rubio"');
  });

  it("제목에 이름이 나온 속보를 싣는다", () => {
    expect(html).toContain("루비오, 브뤼셀에서 회동");
  });

  it("엠대시를 쓰지 않는다", () => {
    expect(html).not.toContain("—");
  });
});
