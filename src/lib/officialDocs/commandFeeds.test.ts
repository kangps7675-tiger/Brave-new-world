import { describe, expect, it } from "vitest";
import feedsJson from "@/data/officialFeeds.json";
import { isValidIssuerId } from "@/data/officialDocs";
import { docIssuerName } from "@/lib/officialDocs/issuerDisplay";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";
import { officialFeedSources, rowsFromOfficialFeed } from "@/lib/officialDocs/ingestRows";
import { parseOfficialFeed, type DocCandidate } from "@/lib/officialDocs/feed";
import { weightOf } from "@/lib/officialDocs/classify";
import { extractFeedMedia, safeFeedMediaUrl } from "@/lib/officialDocs/media";
import {
  applyCommandSourceRules,
  contractAmountsOf,
  defenseTickersOf,
  isDodContractsItem,
  militaryOpsRelevant,
  publicBriefingRelevant,
} from "@/lib/officialDocs/commandFeeds";

type FeedRow = { issuerId: string; url: string; label: string; filter?: string; agency?: string; format?: string };

const feeds = feedsJson as FeedRow[];
const FILTERS = new Set(["security", "military-ops", "dod-contracts", "public-briefings", "defense-ops", "spokesperson"]);
const candidate = (title: string, summary = ""): DocCandidate => ({
  issuerId: "us",
  title,
  summary,
  url: "https://www.navy.mil/News/1",
  publishedAt: "2026-12-18",
  kind: "press-release",
  weight: weightOf("press-release"),
});

describe("군 사령부·국방부 작전 관련성 게이트", () => {
  it("작전·전개·훈련·타격·요격·자산 이동 글을 통과시킨다", () => {
    const keep = [
      ["U.S. Forces Conduct Strike Targeting al-Shabaab", "In coordination with the Federal Government of Somalia, U.S. Africa Command conducted an airstrike."],
      ["USS John Finn Returns to Yokosuka Following Combat Deployment", ""],
      ["US and Japan launch joint exercise in the East China Sea", ""],
      ["Coast Guard Cutter seizes 19,000 pounds of cocaine in Operation Pacific Viper", ""],
      ["Global Thunder 27 nuclear readiness exercise concludes", ""],
      ["Army Launches First Theater Resupply Autonomous Surface Vessel", ""],
      ["CYBER FLAG exercise concludes at Suffolk", ""],
      ["Red Sea intercept: destroyer downs missile", ""],
    ];
    for (const [title, summary] of keep) expect(militaryOpsRelevant(title, summary), title).toBe(true);
  });

  it("기념식·의장대·인사 발령·스포츠·복지·지역 행사 글은 버린다", () => {
    const drop = [
      ["Change of Command Ceremony at Naval Station Norfolk", ""],
      ["Navy Band performs holiday concert for families", ""],
      ["Sailor earns promotion, recognized at awards ceremony", ""],
      ["Marine Corps hosts sports day for children", ""],
      ["Base chapel holds Christmas toy drive and blood drive", ""],
      ["Command welcomes new director at ribbon-cutting ceremony", ""],
      ["Week in Photos: top stories across the force", ""],
      ["Hiring fair connects spouses and students with jobs", ""],
    ];
    for (const [title, summary] of drop) expect(militaryOpsRelevant(title, summary), title).toBe(false);
  });

  it("일상 낱말이 섞여도 실제 작전 낱말이 있으면 남긴다(예: ceremony와 exercise)", () => {
    expect(militaryOpsRelevant("U.S., Colombia launch Exercise Southern Vanguard 2027 during ceremony", "")).toBe(true);
    expect(militaryOpsRelevant("US Forces conduct strike targeting al-Shabaab leadership", "")).toBe(true);
  });

  it("대변인 브리핑·성명·연설과 안보 사안을 통과시킨다", () => {
    expect(publicBriefingRelevant("Secretary of War Pete Hegseth Holds a Press Briefing", "")).toBe(true);
    expect(publicBriefingRelevant("Department Press Briefing – December 18, 2026", "")).toBe(true);
    expect(publicBriefingRelevant("Press Secretary Statement on Iran sanctions", "")).toBe(true);
    expect(publicBriefingRelevant("Presidential Message on the 390th Birthday of the National Guard", "")).toBe(false);
    expect(publicBriefingRelevant("First Lady hosts holiday reading event for children", "")).toBe(false);
  });

  it("계약 공고 글에서 금액과 상장 방산주 티커를 읽는다", () => {
    const text =
      "Lockheed Martin Corp., Fort Worth, Texas, was awarded a $1.25 billion contract for F-35 aircraft. RTX and Northrop Grumman will compete for $250 million.";
    expect(defenseTickersOf(text)).toEqual(["LMT", "RTX", "NOC"]);
    const amounts = contractAmountsOf(text);
    expect(amounts.map((a) => a.usd)).toEqual([1_250_000_000, 250_000_000]);
    expect(amounts[0]!.text).toBe("$1.25 billion");
    expect(defenseTickersOf("General Dynamics (GD), Huntington Ingalls (HII), Boeing (BA)")).toEqual(["GD", "BA", "HII"]);
    // USAspending 수주사 이름은 전부 대문자로 온다 — 대소문자와 관계없이 같은 티커로 잇는다
    expect(
      defenseTickersOf(
        "LOCKHEED MARTIN CORPORATION RAYTHEON COMPANY NORTHROP GRUMMAN SYSTEMS CORPORATION HUNTINGTON INGALLS INCORPORATED",
      ),
    ).toEqual(["LMT", "RTX", "NOC", "HII"]);
    expect(defenseTickersOf("BAE SYSTEMS INFORMATION & ELECTRONIC SYSTEMS INTEGRATION INC")).toEqual(["BAESY"]);
    expect(defenseTickersOf("No company here")).toEqual([]);
    expect(contractAmountsOf("No dollars here")).toEqual([]);
  });

  it("일일 계약 공고를 알아보고, 필터를 건 항목은 대변인 발표문으로 둔다", () => {
    expect(isDodContractsItem("Contracts for Dec. 18, 2026", "Today's Department of War contracts valued at $7.5 million or more are now live.")).toBe(true);
    const parsed = [
      candidate("Contracts for Dec. 18, 2026", "Today's Department of War contracts valued at $7.5 million or more are now live on War.gov."),
      candidate("Navy Band performs holiday concert", ""),
    ];
    const out = applyCommandSourceRules(parsed, { issuerId: "us", url: "https://www.war.gov/x", label: "계약", filter: "dod-contracts" });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: "statement", weight: "unilateral" });

    const locked = applyCommandSourceRules(
      [candidate("Raytheon awarded $2.1 billion missile contract", "RTX will produce interceptors.")],
      { issuerId: "us", url: "https://www.war.gov/x", label: "계약", filter: "military-ops" },
    );
    expect(locked).toHaveLength(1);
    expect(locked[0]!.tags).toEqual(["ticker:RTX", "contract-usd:2100000000"]);
    expect(locked[0]!.kind).toBe("statement");
  });
});

describe("공식 피드 미디어(사진·영상) 추출", () => {
  it("RSS enclosure 사진을 읽는다(실제 pacom 피드 모양)", () => {
    const rss = `<rss><channel><item><title>USS John Finn Returns to Yokosuka</title>
      <link>https://www.pacom.mil/News/1</link>
      <pubDate>Thu, 17 Dec 2026 14:05:00 GMT</pubDate>
      <description>Combat deployment.</description>
      <enclosure url="https://media.defense.gov/2026/Dec/16/2004046735/600/400/0/x.JPG" type="image/jpeg" /></item></channel></rss>`;
    const [row] = parseOfficialFeed(rss, "us");
    expect(row).toMatchObject({
      mediaUrl: "https://media.defense.gov/2026/Dec/16/2004046735/600/400/0/x.JPG",
      mediaType: "image",
    });
  });

  it("media:content 영상과 media:thumbnail, Atom enclosure를 읽는다", () => {
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/"><entry>
      <title>Press briefing</title><link href="https://www.state.gov/briefings/1"/>
      <updated>2026-12-18T10:00:00Z</updated>
      <media:content url="https://media.state.gov/video/briefing.mp4" type="video/mp4" medium="video"/>
      <media:thumbnail url="https://media.state.gov/video/briefing.jpg"/>
      <link rel="enclosure" href="https://media.state.gov/video/poster.png" type="image/png"/>
    </entry></feed>`;
    const [row] = parseOfficialFeed(atom, "us");
    expect(row).toMatchObject({
      mediaUrl: "https://media.state.gov/video/briefing.mp4",
      mediaType: "video",
      mediaThumbUrl: "https://media.state.gov/video/briefing.jpg",
    });
  });

  it("요약문 안의 공식 <img>와 YouTube embed를 읽는다(state.gov 브리핑 모양)", () => {
    const rss = `<rss><channel><item><title>Department Press Briefing</title><link>https://www.state.gov/briefings/x</link>
      <description><![CDATA[<p><img src="https://www.state.gov/wp-content/uploads/photo.jpg" /></p><iframe src="https://www.youtube.com/embed/Fc6-fZ6Si2Y?feature=oembed"></iframe>]]></description>
      </item></channel></rss>`;
    const [row] = parseOfficialFeed(rss, "us");
    expect(row).toMatchObject({ mediaUrl: "https://www.youtube.com/embed/Fc6-fZ6Si2Y?feature=oembed", mediaType: "video" });
    const media = extractFeedMedia('<description><![CDATA[<img src="https://www.state.gov/a.png">]]></description>');
    expect(media).toMatchObject({ mediaUrl: "https://www.state.gov/a.png", mediaType: "image" });
  });

  it("http·javascript·data 주소와 자격 증명이 붙은 주소는 버린다", () => {
    expect(safeFeedMediaUrl("http://media.defense.gov/a.jpg")).toBeNull();
    expect(safeFeedMediaUrl("javascript:alert(1)")).toBeNull();
    expect(safeFeedMediaUrl("data:image/png;base64,AAAA")).toBeNull();
    expect(safeFeedMediaUrl("https://user:pass@media.defense.gov/a.jpg")).toBeNull();
    expect(safeFeedMediaUrl("https://media.defense.gov/a.jpg")).toBe("https://media.defense.gov/a.jpg");
    const media = extractFeedMedia('<enclosure url="http://media.defense.gov/a.jpg" type="image/jpeg" /><media:thumbnail url="javascript:alert(1)" />');
    expect(media).toEqual({});
  });

  it("행으로 옮길 때 미디어 칸과 추가 태그가 붙는다", async () => {
    const xml = `<rss><channel><item><title>US Forces Conduct Strike Targeting al-Shabaab</title>
      <link>https://www.africom.mil/pressrelease/1/us-forces-conduct-strike</link>
      <pubDate>Fri, 11 Dec 2026 13:32:38 Z</pubDate>
      <description>U.S. Africa Command conducted an airstrike.</description>
      <enclosure url="https://media.africom.mil/photo.jpg" type="image/jpeg" /></item></channel></rss>`;
    const rows = await rowsFromOfficialFeed(xml, {
      issuerId: "us",
      url: "https://www.africom.mil/syndication-feed/rss/press-releases",
      label: "미 아프리카사령부(AFRICOM) 보도자료",
      filter: "military-ops",
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      media_url: "https://media.africom.mil/photo.jpg",
      media_type: "image",
      media_thumb_url: "",
      kind: "statement",
    });
  });
});

describe("officialFeeds.json — 사령부·군종·방산계약·브리핑 피드", () => {
  it("모든 항목이 칸과 형식을 지키고 주소가 겹치지 않는다", () => {
    expect(feeds.length).toBeGreaterThanOrEqual(70);
    for (const f of feeds) {
      expect(isValidIssuerId(f.issuerId), f.label).toBe(true);
      expect(f.url, f.label).toMatch(/^https?:\/\//);
      expect(() => new URL(f.url), f.label).not.toThrow();
      expect(f.label.trim().length, f.url).toBeGreaterThan(0);
      if (f.filter !== undefined) expect(FILTERS.has(f.filter), `${f.label}: ${f.filter}`).toBe(true);
    }
    const urls = feeds.map((f) => f.url);
    expect(new Set(urls).size).toBe(urls.length);
    const sources = officialFeedSources();
    expect(new Set(sources.map((s) => s.url)).size).toBe(sources.length);
  });

  it("새로 등록한 미군 사령부·군종·국방부 피드가 필터와 함께 들어 있다(2026-12-21 curl 200+XML 확인)", () => {
    const byUrl = (part: string) => feeds.find((f) => f.url.includes(part));
    expect(byUrl("pacom.mil/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=639")).toMatchObject({ issuerId: "us", filter: "military-ops" });
    expect(byUrl("c7f.navy.mil/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=757")).toMatchObject({ issuerId: "us", filter: "military-ops" });
    expect(byUrl("eucom.mil/syndication-feed/rss/press-releases")).toMatchObject({ issuerId: "us", filter: "military-ops" });
    expect(byUrl("africom.mil/syndication-feed/rss/press-releases")).toMatchObject({ issuerId: "us", filter: "military-ops" });
    expect(byUrl("cybercom.mil/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=848")).toMatchObject({ issuerId: "us", filter: "military-ops" });
    expect(byUrl("spaceforce.mil/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=1060")).toMatchObject({ issuerId: "us", filter: "military-ops" });
    expect(byUrl("war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945")).toMatchObject({ issuerId: "us", filter: "dod-contracts" });
    expect(byUrl("war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=945")).toMatchObject({ issuerId: "us", filter: "military-ops" });
    expect(byUrl("war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=13&Site=945")).toMatchObject({ issuerId: "us", filter: "public-briefings" });
    expect(byUrl("state.gov/rss-feed/department-press-briefings/feed/")).toMatchObject({ issuerId: "us", filter: "public-briefings" });
    expect(byUrl("whitehouse.gov/briefings-statements/feed/")).toMatchObject({ issuerId: "us", filter: "public-briefings" });
    expect(byUrl("navy.mil/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=1067")).toMatchObject({ issuerId: "us", filter: "military-ops" });
    expect(byUrl("af.mil/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=1")).toMatchObject({ issuerId: "us", filter: "military-ops" });
    expect(byUrl("marines.mil/DesktopModules/ArticleCS/RSS.ashx?max=10&ContentType=1&Site=481")).toMatchObject({ issuerId: "us", filter: "military-ops" });
    expect(byUrl("public.govdelivery.com/topics/USDHSCG_164/feed.rss")).toMatchObject({ issuerId: "us", filter: "military-ops", agency: "U.S. Coast Guard" });

    const added = feeds.filter((f) => f.filter === "military-ops" || f.filter === "dod-contracts" || f.filter === "public-briefings");
    expect(added.length).toBeGreaterThanOrEqual(19);
    // DVIDS 공식 유닛 피드로 Akamai 403·Site ID 비공개로 빠졌던 사령부·기지를 연결한다
    const dvids = feeds.filter((f) => f.url.startsWith("https://www.dvidshub.net/rss/unit/"));
    expect(dvids.length).toBeGreaterThanOrEqual(25);
    for (const f of dvids) {
      expect(f.filter, f.url).toBe("military-ops");
      expect((f as { agency?: string }).agency ?? "", f.url).not.toBe("");
    }
    const dv = (id: number) => feeds.find((f) => f.url === `https://www.dvidshub.net/rss/unit/${id}`);
    expect(dv(327)).toMatchObject({ issuerId: "us", agency: "U.S. Southern Command" });
    expect(dv(1433)).toMatchObject({ agency: "U.S. Strategic Command" });
    expect(dv(1251)).toMatchObject({ agency: "U.S. Forces Korea" });
    expect(dv(7629)).toMatchObject({ agency: "U.S. Forces Japan" });
    expect(dv(1470)).toMatchObject({ agency: "U.S. Special Operations Command" });
    expect(dv(164)).toMatchObject({ agency: "U.S. Naval Forces Central Command / U.S. 5th Fleet" });
    expect(dv(374)).toMatchObject({ agency: "U.S. Naval Forces Europe-Africa / U.S. Sixth Fleet" });
    expect(dv(181)).toMatchObject({ agency: "III Marine Expeditionary Force" });
    expect(dv(2171)).toMatchObject({ agency: "Joint Region Marianas" });
    expect(dv(1504)).toMatchObject({ agency: "U.S. Army V Corps" });
    expect(dv(238)).toMatchObject({ agency: "Combined Joint Task Force – Horn of Africa" });
    // 요청에서 뺀 NORTHCOM·TRANSCOM·SOCOM·육군은 넣지 않는다
    for (const f of feeds) {
      expect(f.url).not.toMatch(/(?:northcom|transcom|socom)\.mil|(?:^|\/\/)(?:www\.)?army\.mil/i);
    }
  });

  it("사령부·군종 정식 한·영 이름으로 발행처를 적고 1차 공식 원문으로 판별한다", () => {
    const cases: Array<[string, string, string, string]> = [
      ["https://www.pacom.mil/News/1", "미 인도태평양사령부", "US Indo-Pacific Command", "U.S. Indo-Pacific Command"],
      ["https://www.eucom.mil/pressrelease/1/x", "미 유럽사령부", "US European Command", "U.S. European Command"],
      ["https://www.africom.mil/pressrelease/1/x", "미 아프리카사령부", "US Africa Command", "U.S. Africa Command"],
      ["https://www.cybercom.mil/Media/News/1", "미 사이버사령부", "US Cyber Command", "U.S. Cyber Command"],
      ["https://www.spaceforce.mil/News/1", "미 우주군", "US Space Force", "U.S. Space Force"],
      ["https://www.navy.mil/News/1", "미 해군", "US Navy", "U.S. Navy"],
      ["https://www.c7f.navy.mil/News/1", "미 제7함대", "U.S. 7th Fleet", "U.S. 7th Fleet"],
      ["https://www.af.mil/News/1", "미 공군", "US Air Force", "U.S. Air Force"],
      ["https://www.marines.mil/News/1", "미 해병대", "US Marine Corps", "U.S. Marine Corps"],
      ["https://www.uscg.mil/News/1", "미 해안경비대", "US Coast Guard", "U.S. Coast Guard"],
      ["https://www.war.gov/News/1", "미국 국방부", "U.S. Department of Defense", "U.S. Department of War"],
    ];
    for (const [url, ko, en, enPrimary] of cases) {
      expect(docIssuerName({ issuerId: "us", agency: "", url }, "ko"), url).toBe(ko);
      expect(docIssuerName({ issuerId: "us", agency: "", url }, "en"), url).toBe(en);
      const match = classifyPrimaryRecordUrl(url);
      expect(match, url).not.toBeNull();
      expect(match!.issuer, url).toBe(enPrimary);
    }
    expect(classifyPrimaryRecordUrl("https://www.navy.mil/x")).toMatchObject({ authority: "military" });
    expect(classifyPrimaryRecordUrl("https://www.war.gov/x")).toMatchObject({ authority: "government" });
    // DVIDS 유닛 피드 항목: 발행처 agency를 한·영 정식 이름으로 적고 군 공식 원문으로 본다
    expect(docIssuerName({ issuerId: "us", agency: "U.S. Forces Korea", url: "https://www.dvidshub.net/news/1" }, "ko")).toBe("주한미군");
    expect(docIssuerName({ issuerId: "us", agency: "Joint Region Marianas", url: "https://www.dvidshub.net/news/1" }, "ko")).toBe("괌 합동지역사령부");
    expect(docIssuerName({ issuerId: "us", agency: "", url: "https://www.dvidshub.net/news/1" }, "en")).toBe("DVIDS (U.S. DoD distribution hub)");
    expect(classifyPrimaryRecordUrl("https://www.dvidshub.net/news/1")).toMatchObject({ authority: "military" });
  });
});
