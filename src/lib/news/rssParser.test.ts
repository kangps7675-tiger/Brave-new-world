import { describe, expect, it } from "vitest";
import { SECTION_TAIL_RE, looksLikeOutletName, parseRssXml, truncateSummary } from "@/lib/news/rssParser";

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

  it("피드 주소의 &amp;를 풀어서 싣는다 — 서명 쿼리가 깨지면 사진이 안 뜬다", () => {
    const items = parseRssXml(
      feed(`
      <item>
        <title>Port fire - Wire</title>
        <link>https://ex.com/a</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <media:content url="https://cdn.ex.com/odesa.jpg?w=1200&amp;auth=abc&amp;h=630" medium="image" />
      </item>`),
    );
    expect(items[0]!.imageUrl).toBe("https://cdn.ex.com/odesa.jpg?w=1200&auth=abc&h=630");
  });

  it("오디오·비디오 첨부와 작다고 밝힌 그림은 사진으로 쓰지 않는다", () => {
    const items = parseRssXml(
      feed(`
      <item>
        <title>Podcast: Odesa after the raid - Wire</title>
        <link>https://ex.com/a</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <enclosure url="https://cdn.ex.com/stream/12345" type="audio/mpeg" />
      </item>
      <item>
        <title>Video: port burns - Wire</title>
        <link>https://ex.com/b</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <media:content url="https://cdn.ex.com/clip/9876" medium="video" />
      </item>
      <item>
        <title>Tiny thumb only - Wire</title>
        <link>https://ex.com/c</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <media:thumbnail url="https://cdn.ex.com/t/abc.jpg" width="96" height="54" />
      </item>`),
    );
    expect(items.map((i) => i.imageUrl)).toEqual([undefined, undefined, undefined]);
  });

  it("첨부가 여럿이면 가장 넓은 사진을 고른다", () => {
    const items = parseRssXml(
      feed(`
      <item>
        <title>Port fire - Wire</title>
        <link>https://ex.com/a</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <media:thumbnail url="https://cdn.ex.com/odesa-s.jpg" width="320" height="180" />
        <media:content url="https://cdn.ex.com/odesa-l.jpg" medium="image" width="1280" height="720" />
      </item>`),
    );
    expect(items[0]!.imageUrl).toBe("https://cdn.ex.com/odesa-l.jpg");
  });

  it("본문의 이모지·아바타·작은 아이콘·추적 이미지는 건너뛰고 그 뒤의 기사 사진을 고른다", () => {
    const html =
      '<img src="https://ex.com/a/emoji-smile.png" class="wp-smiley">' +
      '<img src="https://ex.com/a/face.jpg" width="48" height="48">' +
      '<img src="https://feeds.feedburner.com/~r/Wire/~4/abc">' +
      '<img src="https://ex.com/a/authors/jane.jpg">' +
      '<img src="https://ex.com/wp-content/uploads/odesa-port-fire.jpg" width="900" height="600" alt="Port fire">';
    const items = parseRssXml(
      feed(`
      <item>
        <title>Port fire - Wire</title>
        <link>https://ex.com/a</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <description><![CDATA[${html}<p>Body</p>]]></description>
      </item>`),
    );
    expect(items[0]!.imageUrl).toBe("https://ex.com/wp-content/uploads/odesa-port-fire.jpg");
  });

  it("description에 그림이 없고 content:encoded에만 있으면 거기서 찾는다", () => {
    const items = parseRssXml(
      feed(`
      <item>
        <title>Port fire - Wire</title>
        <link>https://ex.com/a</link>
        <pubDate>Tue, 22 Oct 2026 10:00:00 GMT</pubDate>
        <description>Short text only</description>
        <content:encoded><![CDATA[<img data-src="https://ex.com/up/odesa-fire.jpg" src="data:image/gif;base64,R0lGOD">]]></content:encoded>
      </item>`),
    );
    expect(items[0]!.imageUrl).toBe("https://ex.com/up/odesa-fire.jpg");
  });
});

describe("parseRssXml — 구글 뉴스의 실제 발행 매체", () => {
  it("<source url>에서 발행 매체 주소와 이름을 읽는다", () => {
    const xml = `<rss><channel><item>
      <title>North Korea fires ballistic missile into East Sea - The Korea Times</title>
      <link>https://news.google.com/rss/articles/CBMiabc</link>
      <pubDate>Sun, 20 Dec 2026 01:00:00 GMT</pubDate>
      <source url="https://www.koreatimes.co.kr">The Korea Times</source>
    </item></channel></rss>`;
    const [item] = parseRssXml(xml);
    expect(item?.publisher).toBe("The Korea Times");
    expect(item?.publisherUrl).toBe("https://www.koreatimes.co.kr");
    expect(item?.title).toBe("North Korea fires ballistic missile into East Sea");
  });

  it("제목에 매체 이름이 없으면 <source> 이름을 쓰고, 절대 주소가 아니면 주소는 버린다", () => {
    const xml = `<rss><channel><item>
      <title>Short headline</title>
      <link>https://news.google.com/rss/articles/xyz</link>
      <pubDate>Sun, 20 Dec 2026 01:00:00 GMT</pubDate>
      <source url="javascript:alert(1)">NHKニュース</source>
    </item></channel></rss>`;
    const [item] = parseRssXml(xml);
    expect(item?.publisher).toBe("NHKニュース");
    expect(item?.publisherUrl).toBeUndefined();
  });
});


describe("제목 꼬리를 발행처로 떼는 기준 (2026-12-23)", () => {
  it("매체 이름은 떼고, report·analysis·제목 조각은 제목에 남긴다", () => {
    expect(looksLikeOutletName("Reuters")).toBe(true);
    expect(looksLikeOutletName("The Times of Israel")).toBe(true);
    expect(looksLikeOutletName("report")).toBe(false);
    expect(looksLikeOutletName("Analysis")).toBe(false);
    expect(looksLikeOutletName("…פרסום ראשון")).toBe(false);
    expect(looksLikeOutletName("כעת מתקיימת פגישת הצוותים המצומצמים")).toBe(false);
    expect(looksLikeOutletName("וואלה")).toBe(true);
  });

  it("JPost 「… - report」는 발행처가 report가 되지 않는다", () => {
    const items = parseRssXml(
      feed(`
      <item>
        <title>US agencies find Nvidia chips inside AI-guided Iranian drones used to target US forces - report</title>
        <link>https://www.jpost.com/international/article-919065</link>
        <pubDate>Wed, 23 Dec 2026 00:46:13 GMT</pubDate>
      </item>`),
    );
    expect(items[0]!.publisher).toBeUndefined();
    expect(items[0]!.title).toMatch(/- report$/);
  });
});

describe("섹션 꼬리", () => {
  it("「 | World News」를 뗀다", () => {
    expect("Pakistan hit by $1.5 billion trade loss from Afghan border closure | World News".replace(SECTION_TAIL_RE, "")).toBe(
      "Pakistan hit by $1.5 billion trade loss from Afghan border closure",
    );
    expect("Israel | Gaza ceasefire holds".replace(SECTION_TAIL_RE, "")).toBe("Israel | Gaza ceasefire holds");
  });
});

describe("요약 자르기 (2026-12-23 19차 점검: 낱말 한가운데서 잘림)", () => {
  it("상한 안의 마지막 문장 끝에서 끊는다", () => {
    const text =
      "Ukraine's military has been adapting to its disadvantage in manpower and ammunition by relying on its technological edge. Lord Ashcroft reports on how Ukrainians have radically changed how war is fought. And the West needs to learn from this.";
    const out = truncateSummary(text);
    expect(out.length).toBeLessThanOrEqual(220);
    expect(out.endsWith("how war is fought.")).toBe(true);
  });

  it("문장 끝이 없으면 낱말 경계에서 끊고 말줄임표를 붙인다", () => {
    const text = `${"word ".repeat(60)}tail`;
    const out = truncateSummary(text);
    expect(out.endsWith("word…")).toBe(true);
  });

  it("짧은 글은 그대로 둔다", () => {
    expect(truncateSummary("Short summary.")).toBe("Short summary.");
  });
});
