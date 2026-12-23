import { describe, expect, it } from "vitest";
import { officialFeedSources, rowsFromOfficialFeed } from "./ingestRows";

/**
 * 2026-12-16 curl로 받은 실제 응답의 항목 모양을 그대로 줄인 픽스처.
 * (연준 press_monetary.xml · speeches.xml, EIA press_rss.xml, ECB press.html, BOJ whatsnew.xml)
 */
const FED_MONETARY = `<?xml version="1.0" encoding="utf-8" ?>
<rss version="2.0">
    <channel>
        <title>FRB: Press Release - Monetary Policy</title>
        <item>
            <title>Federal Reserve issues FOMC statement</title>
            <link><![CDATA[https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm]]></link>
            <guid><![CDATA[https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm]]></guid>
            <description><![CDATA[Federal Reserve issues FOMC statement]]></description>
            <category>Monetary Policy</category>
            <pubDate><![CDATA[Wed, 9 Dec 2026 19:00:00 GMT]]></pubDate>
        </item>
        <item>
            <title>Minutes of the Board&#39;s discount rate meetings on October 19 and October 28, 2026</title>
            <link><![CDATA[https://www.federalreserve.gov/newsevents/pressreleases/monetary20261124a.htm]]></link>
            <description><![CDATA[Minutes of the Board&#39;s discount rate meetings on October 19 and October 28, 2026]]></description>
            <pubDate><![CDATA[Tue, 24 Nov 2026 19:00:00 GMT]]></pubDate>
        </item>
    </channel>
</rss>`;

const FED_SPEECHES = `<?xml version="1.0" encoding="utf-8" ?>
<rss version="2.0">
    <channel>
        <title>FRB: Speeches</title>
        <item>
            <title>Bowman, Introductory Remarks</title>
            <link><![CDATA[https://www.federalreserve.gov/newsevents/speech/bowman20261215a.htm]]></link>
            <description><![CDATA[Speech At the Financial Stability Board Virtual Outreach Event on the Consultation Report for Regulatory and Supervisory Modernisation (via pre-recorded video)]]></description>
            <pubDate><![CDATA[Tue, 15 Dec 2026 12:00:00 GMT]]></pubDate>
        </item>
        <item>
            <title>Waller, The Economic Outlook and Some Thoughts on Labor Market Dynamism</title>
            <link><![CDATA[https://www.federalreserve.gov/newsevents/speech/waller20261110a.htm]]></link>
            <description><![CDATA[Speech At the Bank of England Watchers Conference  King’s Business School and Money, Macro and Finance Society, London, United Kingdom]]></description>
            <pubDate><![CDATA[Tue, 10 Nov 2026 09:00:00 GMT]]></pubDate>
        </item>
        <item>
            <title>Bowman, Modernizing Banking Supervision: A Shared Agenda for the Americas</title>
            <link><![CDATA[https://www.federalreserve.gov/newsevents/speech/bowman20261125a.htm]]></link>
            <description><![CDATA[Speech At the ASBA–BCBS–FSI High-Level Meeting for the Americas on Banking Supervision, Brasília, Brazil]]></description>
            <pubDate><![CDATA[Wed, 25 Nov 2026 12:25:00 GMT]]></pubDate>
        </item>
    </channel>
</rss>`;

const EIA_PRESS = `<?xml version="1.0" encoding="ISO-8859-1" ?>
<rss version="2.0">
  <channel>
    <title>EIA Press Releases</title>
    <item>
      <title>EIA sees global oil stocks increasing amidst shifting dynamics for global oil trade</title>
      <link>/pressroom/releases/press595.php</link>
      <description>EIA's Short-Term Energy Outlook forecasts crude oil and natural gas prices.</description>
      <pubDate>Tue, 8 Dec 2026 12:00:00 EST</pubDate>
    </item>
  </channel>
</rss>`;

const ECB_PRESS = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>ECB - European Central Bank</title>
<item>
  <title>ECB selects design for new euro banknotes</title>
  <link>https://www.ecb.europa.eu//press/pr/date/2026/html/ecb.pr261214~b573aaf2f2.en.html</link>
  <pubDate>Mon, 14 Dec 2026 17:40:00 +0100</pubDate>
  <description></description>
</item>
<item>
  <title>Monetary policy decisions</title>
  <link>https://www.ecb.europa.eu//press/pr/date/2026/html/ecb.mp261217~a1b2c3d4e5.en.html</link>
  <pubDate>Thu, 17 Dec 2026 14:15:00 +0100</pubDate>
  <description></description>
</item>
</channel></rss>`;

const BOJ_WHATS_NEW = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>Bank of Japan：RSS</title>
<item>
  <title>Tankan (Dec.): Summary and Outline</title>
  <link>https://www.boj.or.jp/en/statistics/tk/tankan12a.htm</link>
  <pubDate>Mon, 14 Dec 2026 08:50:00 +0900</pubDate>
  <description/>
</item>
<item>
  <title>Bank of Japan Accounts (December 10)</title>
  <link>https://www.boj.or.jp/en/statistics/boj/other/acmai/release/2026/ac261210.htm</link>
  <pubDate>Mon, 14 Dec 2026 10:00:00 +0900</pubDate>
  <description/>
</item>
<item>
  <title>Semiannual Report on Currency and Monetary Control (Summary)</title>
  <link>https://www.boj.or.jp/en/mopo/diet/d_report/hanki26b.htm</link>
  <pubDate>Fri, 11 Dec 2026 14:00:00 +0900</pubDate>
  <description/>
</item>
</channel></rss>`;

const FED_MONETARY_SOURCE = {
  issuerId: "us",
  url: "https://www.federalreserve.gov/feeds/press_monetary.xml",
  label: "미국 연준 · 통화정책 발표(FOMC 성명·의사록·경제전망)",
};

describe("거시 기관 피드 적재", () => {
  it("연준 통화정책 피드를 발행처·주제 태그와 함께 저장 행으로 만든다", async () => {
    const rows = await rowsFromOfficialFeed(FED_MONETARY, FED_MONETARY_SOURCE);
    expect(rows).toHaveLength(2);
    const fomc = rows.find((r) => r.url.endsWith("monetary20261209a.htm"));
    expect(fomc).toBeDefined();
    expect(fomc!.issuer_id).toBe("us");
    expect(fomc!.agency).toBe("Federal Reserve");
    expect(fomc!.feed).toBe(FED_MONETARY_SOURCE.label);
    expect(fomc!.published_at).toBe("2026-12-09");
    expect(fomc!.title).toBe("Federal Reserve issues FOMC statement");
    const tags = fomc!.tags.split(",");
    expect(tags).toContain("topic:macro");
    expect(tags).toContain("topic:monetary-policy");
    expect(tags).toContain("topic:rates");
    expect(tags).toContain("topic:inflation");
  });

  it("의사록 제목의 HTML 엔티티를 풀어 저장한다", async () => {
    const rows = await rowsFromOfficialFeed(FED_MONETARY, FED_MONETARY_SOURCE);
    const minutes = rows.find((r) => r.url.endsWith("monetary20261124a.htm"));
    expect(minutes?.title).toBe("Minutes of the Board's discount rate meetings on October 19 and October 28, 2026");
    expect(minutes?.tags).toContain("topic:rates");
  });

  it("연준 연설은 거시 갈래만 남기고 감독·환영사는 버린다", async () => {
    const rows = await rowsFromOfficialFeed(FED_SPEECHES, {
      issuerId: "us",
      url: "https://www.federalreserve.gov/feeds/speeches.xml",
      label: "미국 연준 · 이사 연설",
    });
    expect(rows.map((r) => r.url)).toEqual(["https://www.federalreserve.gov/newsevents/speech/waller20261110a.htm"]);
    expect(rows[0].agency).toBe("Federal Reserve");
    expect(rows[0].tags).toContain("topic:macro");
    expect(rows[0].tags).toContain("topic:labor-market");
  });

  it("EIA 보도자료의 상대 주소를 피드 주소 기준으로 절대 주소로 만든다", async () => {
    const rows = await rowsFromOfficialFeed(EIA_PRESS, {
      issuerId: "us",
      url: "https://www.eia.gov/rss/press_rss.xml",
      label: "미국 에너지정보청(EIA) · 보도자료(단기 에너지 전망)",
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].url).toBe("https://www.eia.gov/pressroom/releases/press595.php");
    expect(rows[0].agency).toBe("Energy Information Administration");
    expect(rows[0].tags).toContain("topic:energy");
    expect(rows[0].published_at).toBe("2026-12-08");
  });

  it("ECB는 통화정책 결정을 남기고 지폐 디자인은 버린다", async () => {
    const rows = await rowsFromOfficialFeed(ECB_PRESS, {
      issuerId: "eu",
      url: "https://www.ecb.europa.eu/rss/press.html",
      label: "유럽중앙은행(ECB) · 보도자료·연설(통화정책·경제만)",
    });
    expect(rows.map((r) => r.url)).toEqual([
      "https://www.ecb.europa.eu//press/pr/date/2026/html/ecb.mp261217~a1b2c3d4e5.en.html",
    ]);
    expect(rows[0].issuer_id).toBe("eu");
    expect(rows[0].agency).toBe("European Central Bank");
    expect(rows[0].tags).toContain("topic:monetary-policy");
  });

  it("일본은행은 통화정책 문면·단칸만 남기고 주간 계정은 버린다", async () => {
    const rows = await rowsFromOfficialFeed(BOJ_WHATS_NEW, {
      issuerId: "jp",
      url: "https://www.boj.or.jp/en/rss/whatsnew.xml",
      label: "일본은행(BOJ) · 신착(통화정책·단칸만)",
    });
    expect(rows.map((r) => r.url)).toEqual([
      "https://www.boj.or.jp/en/statistics/tk/tankan12a.htm",
      "https://www.boj.or.jp/en/mopo/diet/d_report/hanki26b.htm",
    ]);
    expect(rows.every((r) => r.agency === "Bank of Japan")).toBe(true);
  });

  it("거시 피드 6곳이 수집원 목록에 들어 있고 주소가 겹치지 않는다", () => {
    const sources = officialFeedSources();
    const urls = sources.map((s) => s.url);
    for (const url of [
      "https://www.federalreserve.gov/feeds/press_monetary.xml",
      "https://www.federalreserve.gov/feeds/speeches.xml",
      "https://www.eia.gov/rss/press_rss.xml",
      "https://www.eia.gov/rss/todayinenergy.xml",
      "https://www.ecb.europa.eu/rss/press.html",
      "https://www.boj.or.jp/en/rss/whatsnew.xml",
    ]) {
      expect(urls).toContain(url);
    }
    expect(new Set(urls).size).toBe(urls.length);
  });
});
