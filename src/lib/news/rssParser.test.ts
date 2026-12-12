import { describe, expect, it } from "vitest";
import { parseRssXml } from "@/lib/news/rssParser";

function feed(itemXml: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Wire</title>
    ${itemXml}
  </channel>
</rss>`;
}

describe("parseRssXml — 사진 자리에는 사진만", () => {
  it("실제 기사 사진(media:content·enclosure)은 그대로 싣는다", () => {
    const items = parseRssXml(
      feed(`
      <item>
        <title>Fire at Odesa port terminal after drone raid - Reuters</title>
        <link>https://ex.com/a</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <media:content url="https://cdn.ex.com/odesa-fire.jpg" />
      </item>
      <item>
        <title>Grain exports resume from Odesa - Reuters</title>
        <link>https://ex.com/b</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <enclosure url="https://cdn.ex.com/grain.jpg" type="image/jpeg" />
      </item>`),
    );
    expect(items[0]!.imageUrl).toBe("https://cdn.ex.com/odesa-fire.jpg");
    expect(items[0]!.publisher).toBe("Reuters");
    expect(items[1]!.imageUrl).toBe("https://cdn.ex.com/grain.jpg");
  });

  it("enclosure에 로고·벡터 파일을 넣은 피드는 사진 없이 둔다", () => {
    const items = parseRssXml(
      feed(`
      <item>
        <title>Drone hits Odesa port - Wire</title>
        <link>https://ex.com/a</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <enclosure url="https://ex.com/assets/site-logo.svg" type="image/svg+xml" />
      </item>`),
    );
    expect(items[0]!.imageUrl).toBeUndefined();
  });

  it("본문 첫 이미지가 로고여도 그 뒤의 기사 사진을 고른다", () => {
    const items = parseRssXml(
      feed(`
      <item>
        <title>Drone hits Odesa port - Wire</title>
        <link>https://ex.com/a</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <description><![CDATA[<p><img src="https://ex.com/static/logo.png" alt="logo" /></p><p><img src="https://cdn.ex.com/odesa.jpg" alt="Odesa port fire" /></p>]]></description>
      </item>`),
    );
    expect(items[0]!.imageUrl).toBe("https://cdn.ex.com/odesa.jpg");
  });

  it("워터마크가 박힌 스톡 미리보기·기본 배너는 imageUrl로 남기지 않는다", () => {
    const items = parseRssXml(
      feed(`
      <item>
        <title>Odesa port fire - Wire</title>
        <link>https://ex.com/a</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <media:content url="https://media.gettyimages.com/id/123/photo/odesa.jpg" />
      </item>
      <item>
        <title>Grain exports resume - Wire</title>
        <link>https://ex.com/b</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <media:content url="https://cdn.ex.com/default-share.jpg" />
      </item>
      <item>
        <title>Port talks resume - Wire</title>
        <link>https://ex.com/c</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <media:content url="https://cdn.ex.com/photo.jpg?watermark=1" />
      </item>`),
    );
    expect(items.map((i) => i.imageUrl)).toEqual([undefined, undefined, undefined]);
  });

  it("사진이 아예 없는 피드는 imageUrl을 비워 둔다", () => {
    const items = parseRssXml(
      feed(`
      <item>
        <title>Briefing - Wire</title>
        <link>https://ex.com/a</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
      </item>`),
    );
    expect(items[0]!.imageUrl).toBeUndefined();
  });
});
