import { describe, expect, it } from "vitest";
import { findRelatedPhoto, findRelatedPhotos } from "@/lib/news/relatedPhoto";
import type { NewsStreamItem } from "@/lib/news/types";

const now = Date.parse("2026-10-22T12:00:00Z");
const item = (o: Partial<NewsStreamItem>): NewsStreamItem =>
  ({
    id: "1", title: "", link: "https://ex.com/a", source: "Reuters", pubDate: "2026-10-22T10:00:00Z",
    theater: "ukraine", trustTier: 1, imageUrl: "https://ex.com/a.jpg", ...o,
  }) as NewsStreamItem;

describe("findRelatedPhoto", () => {
  it("같은 사건 기사의 사진과 레퍼런스를 돌려준다", () => {
    const r = findRelatedPhoto(
      { text: "Drone struck Odesa port terminal, fire reported", at: now },
      [item({ title: "Fire at Odesa port terminal after drone raid" })],
    );
    expect(r?.articleUrl).toBe("https://ex.com/a");
    expect(r?.outlet).toBe("Reuters");
  });
  it("겹치는 단어가 1개뿐이면 붙이지 않는다", () => {
    expect(
      findRelatedPhoto({ text: "Drone struck Odesa terminal", at: now }, [item({ title: "Odesa weather forecast" })]),
    ).toBeNull();
  });
  it("48시간 넘게 차이 나면 제외", () => {
    expect(
      findRelatedPhoto({ text: "Odesa port terminal fire", at: now }, [
        item({ title: "Odesa port terminal fire", pubDate: "2026-10-18T10:00:00Z" }),
      ]),
    ).toBeNull();
  });
  it("사진이나 링크가 없으면 제외 (레퍼런스 필수)", () => {
    expect(
      findRelatedPhoto({ text: "Odesa port terminal fire", at: now }, [
        item({ title: "Odesa port terminal fire", link: "" }),
        item({ title: "Odesa port terminal fire", imageUrl: undefined }),
      ]),
    ).toBeNull();
  });
});

describe("findRelatedPhotos", () => {
  const mk = (id: string, title: string, img?: string): NewsStreamItem => ({
    id,
    title,
    link: `https://news.example/${id}`,
    source: `매체${id}`,
    pubDate: "2026-12-06T10:00:00Z",
    theater: "global",
    trustTier: 2,
    imageUrl: img,
  });
  const at = Date.parse("2026-12-06T12:00:00Z");

  it("같은 사건 기사들의 사진을 여러 장 모으고, 같은 사진·사진 없는 기사·무관한 기사는 뺀다", () => {
    const pool = [
      mk("a", "Korea semiconductor export controls tighten amid chip dispute", "https://img.example/1.jpg"),
      mk("b", "Semiconductor export controls: Korea chip makers brace", "https://img.example/2.jpg"),
      mk("c", "Korea semiconductor export controls chip", "https://img.example/1.jpg"),
      mk("d", "Korea semiconductor export controls chip news", undefined),
      mk("e", "Football league results weekend roundup", "https://img.example/3.jpg"),
    ];
    const out = findRelatedPhotos({ text: "Korea semiconductor export controls chip", at }, pool);
    expect(out.map((r) => r.imageUrl).sort()).toEqual(["https://img.example/1.jpg", "https://img.example/2.jpg"]);
    expect(out.every((r) => r.outlet && r.articleUrl && r.articleTitle)).toBe(true);
  });

  it("최대 장수를 넘기지 않는다", () => {
    const pool = Array.from({ length: 12 }, (_, i) =>
      mk(String(i), "Korea semiconductor export controls chip", `https://img.example/${i}.jpg`),
    );
    expect(findRelatedPhotos({ text: "Korea semiconductor export controls chip", at }, pool, 8)).toHaveLength(8);
  });
});
