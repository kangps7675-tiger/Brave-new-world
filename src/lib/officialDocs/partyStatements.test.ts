import { describe, expect, it } from "vitest";
import feedsJson from "@/data/officialFeeds.json";
import listPagesJson from "@/data/officialListPages.json";
import partyFeedsJson from "@/data/partyStatementFeeds.json";
import { parseOfficialFeed, worthKeeping } from "@/lib/officialDocs/feed";
import { officialFeedSources, rowsFromOfficialFeed, candidatesOfBody } from "@/lib/officialDocs/ingestRows";
import { extractFeedMedia, safeFeedMediaUrl } from "@/lib/officialDocs/media";
import { parsePartyListPage } from "@/lib/officialDocs/partyListPages";
import {
  PARTY_ONLY_CODE,
  PARTY_ONLY_LABEL,
  PARTY_PULSE_INNER_COLOR,
  PARTY_PULSE_OUTER_COLOR,
  PARTY_SIDES,
  isPartyStatementDoc,
  isPartyStatementRelevant,
  partyOnlyDocs,
  partyStatementLocation,
  partyStatementMarkersOf,
  partyStatementOf,
  partyStatementPulseFrames,
} from "@/lib/officialDocs/partyStatements";
import { computeFlashVerdict, applyPartyOnlyGate } from "@/lib/news/flashVerdict";
import { applyPartyGateToClaimMatrix, buildRuleBasedClaimMatrix } from "@/lib/dossierClaims";
import { dossierDepthFor } from "@/lib/dossier/depth";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { StackItem } from "@/lib/incidentStack/build";
import { SHOCKWAVE_LIFE_MS } from "@/lib/shockwave";

describe("교전국·당사자 성명 분류 (partyOnly / unverified_claim)", () => {
  const cases: Array<[string, string, string]> = [
    ["https://mil.ru/news/1", "russia", "러시아 국방부"],
    ["https://tass.com/defense/123", "russia", "타스 통신(국영)"],
    ["http://www.mod.gov.cn/gfbw/xwfyr/1.html", "china", "중국 국방부"],
    ["https://www.mfa.gov.cn/eng/xw/1", "china", "중국 외교부"],
    ["https://www.cgtn.com/news/1.html", "china", "CGTN(중국 국영방송)"],
    ["https://en.irna.ir/news/1", "iran", "이란 국영 IRNA 통신"],
    ["https://www.tasnimnews.com/en/news/1", "iran", "타스님 통신(IRGC 계열)"],
    ["https://www.presstv.ir/Detail/1", "iran", "프레스TV(국영)"],
    ["https://www.saba.ye/en/news1.htm", "houthi", "예멘 사바 통신(후티 측)"],
    ["https://english.almasirah.net/news/1", "houthi", "알마시라(후티 계열)"],
    ["https://www.26sepnews.net/2026/12/21/1/", "yemen-gov", "예멘 정부군 26 September"],
    ["http://www.kcna.kp/en/article/1", "dprk", "조선중앙통신(KCNA)"],
    ["https://www.idf.il/en/1", "israel", "이스라엘 방위군(IDF)"],
    ["https://english.almanar.com.lb/1", "hezbollah", "알마나르(헤즈볼라 계열)"],
    ["https://english.palinfo.com/1", "hamas", "팔레스타인 인포메이션 센터(하마스 계열)"],
    ["https://mod.gov.ua/en/news/1", "ukraine", "우크라이나 국방부"],
    ["https://armyinform.com.ua/2026/12/1", "ukraine", "아미인폼(국방부 통신)"],
    ["https://www.plenglish.com/news/1", "cuba", "프렌사 라티나(국영 통신)"],
    ["https://www.cubadebate.cu/1", "cuba", "쿠바데바테(국영 매체)"],
    ["https://mppre.gob.ve/1", "venezuela", "베네수엘라 외무부"],
    ["https://t.me/mod_russia/70121", "russia", "러시아 국방부 텔레그램"],
    ["https://t.me/MID_Russia/98564", "russia", "러시아 외무부 텔레그램"],
    ["https://sepahnews.ir/fa/news/44329/x", "iran", "세파 뉴스(IRGC 공식)"],
    ["http://www.81.cn/zq_208553/16506606.html", "china", "중국군망(81.cn·인민해방군 공식)"],
    ["http://www.kcna.kp/en/article/detail/abc123", "dprk", "조선중앙통신(KCNA)"],
  ];

  it("교전국·당사자 호스트를 진영별로 가르고, 언제나 unverified_claim 라벨을 단다", () => {
    for (const [url, side, source] of cases) {
      const info = partyStatementOf({ url });
      expect(info, url).not.toBeNull();
      expect(info!.side).toBe(side);
      expect(info!.sourceKo).toBe(source);
      expect(info!.verdict).toBe(PARTY_ONLY_CODE);
      expect(info!.label).toEqual(PARTY_ONLY_LABEL);
      expect(isPartyStatementDoc({ url })).toBe(true);
    }
    expect(PARTY_ONLY_CODE).toBe("unverified_claim");
    expect(PARTY_ONLY_LABEL.ko).toBe("당사자/교전국 성명 · 독립 교차확인 대기");
  });

  it("독립 매체·비당사자 정부·싱크탱크는 당사자로 찍지 않는다", () => {
    for (const url of [
      "https://www.reuters.com/world/1",
      "https://www.state.gov/1",
      "https://www.defense.gov/1",
      "https://www.centcom.mil/1",
      "https://www.understandingwar.org/1",
      "https://english.news.cn/1",
      "https://example.org/a",
      "",
      "not a url",
    ]) {
      if (url.includes("news.cn")) continue; // 신화통신은 중국 국영(당사자) — 아래 별도 확인
      expect(partyStatementOf({ url }), url).toBeNull();
    }
    expect(partyStatementOf({ url: "https://english.news.cn/20261221/abc/c.html" })?.side).toBe("china");
    // 텔레그램은 공식 채널 이름을 아는 경우에만 당사자로 본다
    expect(partyStatementOf({ url: "https://t.me/some_random_channel/123" })).toBeNull();
    expect(partyStatementOf(null)).toBeNull();
  });

  it("모든 문서가 당사자 문서일 때만 partyOnlyDocs가 true다", () => {
    expect(partyOnlyDocs([{ url: "https://mil.ru/a" }, { url: "https://www.idf.il/b" }])).toBe(true);
    expect(partyOnlyDocs([{ url: "https://mil.ru/a" }, { url: "https://www.state.gov/b" }])).toBe(false);
    expect(partyOnlyDocs([])).toBe(false);
  });
});

describe("partyStatementFeeds.json — 살아있는 피드만, 중복 없음", () => {
  it("모든 피드 주소가 절대 주소이고 issuerId·partySide가 유효하다", () => {
    expect(partyFeedsJson.length).toBeGreaterThanOrEqual(16);
    const seen = new Set<string>();
    for (const f of partyFeedsJson as Array<{ issuerId: string; url: string; label: string; partySide: string }>) {
      expect(f.url, f.url).toMatch(/^https?:\/\//);
      expect(() => new URL(f.url)).not.toThrow();
      expect(f.label.trim().length).toBeGreaterThan(0);
      expect(f.issuerId).toMatch(/^[a-z]{2}$/);
      expect(Object.keys(PARTY_SIDES)).toContain(f.partySide);
      expect(seen.has(f.url)).toBe(false);
      seen.add(f.url);
    }
  });

  it("기존 공식 피드·목록 페이지와 주소가 겹치지 않는다", () => {
    const existing = new Set<string>([
      ...(feedsJson as Array<{ url: string }>).map((f) => f.url),
      ...(listPagesJson as Array<{ url: string }>).map((f) => f.url),
    ]);
    for (const f of partyFeedsJson as Array<{ url: string }>) {
      expect(existing.has(f.url), f.url).toBe(false);
    }
  });

  it("officialFeedSources()가 당사자 피드를 포함하고, 모든 출처 주소는 한 번씩만 나온다", () => {
    const sources = officialFeedSources();
    const party = sources.filter((s) => s.partySide);
    expect(party.length).toBe(partyFeedsJson.length);
    expect(new Set(sources.map((s) => s.url)).size).toBe(sources.length);
  });
});

describe("당사자 피드 관련성 필터 — 군사·외교·성명만 남기고 일상 기사는 버린다", () => {
  it("영어·러시아어·중국어·페르시아어·우크라이나어·스페인어·아랍어 성명·작전 기사를 남긴다", () => {
    expect(isPartyStatementRelevant("Russian air defense destroyed 27 UAVs over Voronezh region")).toBe(true);
    expect(isPartyStatementRelevant("Минобороны: ПВО сбила 27 БПЛА над Воронежской областью")).toBe(true);
    expect(isPartyStatementRelevant("国防部新闻发言人就南海问题答记者问")).toBe(true);
    expect(isPartyStatementRelevant("سخنگوی سپاه درباره رزمایش موشکی اعلام کرد")).toBe(true);
    expect(isPartyStatementRelevant("Міноборони: сили ППО збили російські дрони")).toBe(true);
    expect(isPartyStatementRelevant("Ejército de Cuba denuncia maniobra militar")).toBe(true);
    expect(isPartyStatementRelevant("الناطق باسم القوات المسلحة اليمنية: هجوم على مواقع الحوثي")).toBe(true);
  });

  it("스포츠·문화·연예·날씨·요리 기사는 버린다", () => {
    expect(isPartyStatementRelevant("Russia's football team wins friendly match")).toBe(false);
    expect(isPartyStatementRelevant("Film festival opens in Moscow")).toBe(false);
    expect(isPartyStatementRelevant("Футбол: сборная России победила в товарищеском матче")).toBe(false);
    expect(isPartyStatementRelevant("中国春节联欢晚会彩排")).toBe(false);
    expect(isPartyStatementRelevant("Weather forecast for the weekend")).toBe(false);
    expect(isPartyStatementRelevant("")).toBe(false);
  });
});

describe("공식 보도 사진·영상 추출 (mediaUrl / mediaType)", () => {
  it("https 주소만 통과시키고 http·javascript·data·자격 증명 주소는 버린다", () => {
    expect(safeFeedMediaUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    expect(safeFeedMediaUrl("http://cdn.example.com/a.jpg")).toBeNull();
    expect(safeFeedMediaUrl("javascript:alert(1)")).toBeNull();
    expect(safeFeedMediaUrl("data:image/png;base64,AAAA")).toBeNull();
    expect(safeFeedMediaUrl("https://user:pass@cdn.example.com/a.jpg")).toBeNull();
    expect(safeFeedMediaUrl("")).toBeNull();
  });

  it("RSS <enclosure> 사진·영상을 뽑는다 (RIA·mod.gov.ua 모양)", () => {
    const block = `<item><title>t</title><link>https://mil.ru/a</link>
      <enclosure url="https://cdnn21.imgria.ru/images/07e9/a.jpg" type="image/jpeg"/></item>`;
    expect(extractFeedMedia(block)).toEqual({ mediaUrl: "https://cdnn21.imgria.ru/images/07e9/a.jpg", mediaType: "image" });
    const video = `<item><enclosure url="https://ai-videos.cdn.express/videos/a.mp4" length="0" type="video/mp4" /></item>`;
    expect(extractFeedMedia(video)).toMatchObject({ mediaUrl: "https://ai-videos.cdn.express/videos/a.mp4", mediaType: "video" });
  });

  it("<media:content>·<media:thumbnail>·Atom enclosure·본문 <video src>를 읽는다 (CGTN·ArmyInform 모양)", () => {
    const cgtn = `<item><media:content medium="image" type="image/png" url="https://video.cgtn.com/a-1920.png" />
      <content:encoded>&lt;video src='https://video.cgtn.com/a.m3u8' poster='https://video.cgtn.com/a.png'&gt;&lt;/video&gt;</content:encoded></item>`;
    const m = extractFeedMedia(cgtn);
    expect(m.mediaType).toBe("video");
    expect(m.mediaUrl).toBe("https://video.cgtn.com/a.m3u8");
    expect(m.mediaThumbUrl).toBe("https://video.cgtn.com/a-1920.png"); // 명시적 media:content 이미지가 썸네일

    const withThumb = `<item><enclosure url="https://cdn.example.com/pic.jpg" type="image/jpeg"/>
      <media:thumbnail url="https://cdn.example.com/small.jpg" /></item>`;
    expect(extractFeedMedia(withThumb)).toEqual({
      mediaUrl: "https://cdn.example.com/pic.jpg",
      mediaType: "image",
      mediaThumbUrl: "https://cdn.example.com/small.jpg",
    });

    const atom = `<entry><title>t</title><link rel="alternate" href="https://x.example/a"/>
      <link rel="enclosure" href="https://cdn.example.com/clip.mp4" type="video/mp4"/></entry>`;
    expect(extractFeedMedia(atom)).toMatchObject({ mediaUrl: "https://cdn.example.com/clip.mp4", mediaType: "video" });

    const htmlDesc = `<item><description><![CDATA[<p><img src="https://english.palinfo.com/wp-content/uploads/2026/12/vv.jpg" /></p>]]></description></item>`;
    expect(extractFeedMedia(htmlDesc)).toMatchObject({ mediaUrl: "https://english.palinfo.com/wp-content/uploads/2026/12/vv.jpg", mediaType: "image" });
  });

  it("http 미디어·스크립트·임베드가 아닌 iframe은 버린다", () => {
    const bad = `<item><enclosure url="http://cdn.example.com/insecure.jpg" type="image/jpeg"/>
      <description><![CDATA[<img src="https://cdn.example.com/evil.svg" onerror="alert(1)"/><iframe src="https://evil.example.com/x"></iframe>]]></description></item>`;
    expect(extractFeedMedia(bad)).toEqual({});
    const yt = `<item><description><![CDATA[<iframe src="https://www.youtube.com/embed/abc"></iframe>]]></description></item>`;
    expect(extractFeedMedia(yt)).toMatchObject({ mediaUrl: "https://www.youtube.com/embed/abc", mediaType: "video" });
  });

  it("피드 파싱과 저장 행에 media_url·media_type·media_thumb_url이 실린다", async () => {
    const rss = `<rss><channel><item>
      <title>Russian air defense intercepts drones over Rostov region</title>
      <link>https://tass.com/defense/1</link>
      <pubDate>Mon, 21 Dec 2026 06:11:20 +0300</pubDate>
      <description>Defense Ministry said 27 UAVs were downed.</description>
      <enclosure url="https://cdn.example.com/photo.jpg" type="image/jpeg"/>
    </item></channel></rss>`;
    const rows = await rowsFromOfficialFeed(rss, {
      issuerId: "ru",
      url: "https://tass.com/rss/v2.xml",
      label: "러시아 타스(TASS) — 국방부·외무부 발표 중계(국영 통신)",
      partySide: "russia",
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].media_url).toBe("https://cdn.example.com/photo.jpg");
    expect(rows[0].media_type).toBe("image");
    expect(rows[0].media_thumb_url).toBe("");
    expect(rows[0].feed).toContain("타스");
  });

  it("중국 국방부 정례 기자회견 목록 페이지도 당사자 피드로 읽는다", () => {
    const html = `<ul><li><a href="http://www.mod.gov.cn/gfbw/xwfyr/lxjzh_246940/16502173.html"><h3><p class="title"> 国防部新闻发言人就南海问题答记者问 </p><small class="time hidden-xs">2026-11-26 10:00</small></h3></li></ul>`;
    const source = {
      issuerId: "cn",
      url: "http://www.mod.gov.cn/gfbw/xwfyr/lxjzh_246940/index.html",
      label: "중국 국방부 例行记者会(정례 기자회견) — 대변인 발표 전문(목록 페이지)",
      partySide: "china",
      page: true,
    };
    const cands = candidatesOfBody(html, source);
    expect(cands).toHaveLength(1);
    expect(cands[0].title).toContain("国防部新闻发言人");
    expect(cands[0].url).toBe("http://www.mod.gov.cn/gfbw/xwfyr/lxjzh_246940/16502173.html");
    expect(cands[0].partySide).toBe("china");
    expect(cands.filter(worthKeeping)).toHaveLength(1);
  });

  it("당사자 피드에서는 스포츠·문화 기사를 저장하지 않고, 성명 기사는 남긴다", async () => {
    const rss = `<rss><channel>
      <item><title>Russian football club signs new striker</title><link>https://tass.com/sport/1</link><pubDate>Mon, 21 Dec 2026 05:00:00 +0300</pubDate></item>
      <item><title>Defense Ministry statement on missile strikes</title><link>https://tass.com/defense/2</link><pubDate>Mon, 21 Dec 2026 06:00:00 +0300</pubDate></item>
    </channel></rss>`;
    const source = { issuerId: "ru", url: "https://tass.com/rss/v2.xml", label: "타스", partySide: "russia" };
    const parsed = parseOfficialFeed(rss, "ru", source.url).map((c) => ({ ...c, partySide: "russia" }));
    expect(parsed.filter(worthKeeping).map((r) => r.title)).toEqual(["Defense Ministry statement on missile strikes"]);
    const rows = await rowsFromOfficialFeed(rss, source);
    expect(rows.map((r) => r.url)).toEqual(["https://tass.com/defense/2"]);
  });
});

describe("HTML 목록 페이지 파서 — Telegram·KCNA·세파뉴스·중국군망", () => {
  it("텔레그램 공개 채널 미리보기: 본문·시각·사진을 읽고 이모지 이미지는 버린다", () => {
    const html = `<div class="tgme_widget_message_wrap"><div class="tgme_widget_message js-widget_message" data-post="mod_russia/70121">
      <div class="tgme_widget_message_text js-message_text" dir="auto">Russian air defense destroyed 27 UAVs over Voronezh region.<br/><br/>More details follow.</div>
      <i class="emoji" style="background-image:url('https://telegram.org/img/emoji/40/E29EA1.png')"></i>
      <a class="tgme_widget_message_photo_wrap" style="width:100%;background-image:url('https://cdn1.telesco.pe/file/abc')"></a>
      <time datetime="2026-12-20T11:57:30+00:00" class="time">11:57</time>
    </div></div>`;
    const c = parsePartyListPage(html, "https://t.me/s/mod_russia", "ru", "telegram");
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({
      title: "Russian air defense destroyed 27 UAVs over Voronezh region.",
      url: "https://t.me/mod_russia/70121",
      publishedAt: "2026-12-20",
      mediaUrl: "https://cdn1.telesco.pe/file/abc",
      mediaType: "image",
    });
    expect(partyStatementOf({ url: c[0]!.url })?.side).toBe("russia");
    expect(isPartyStatementRelevant(c[0]!.title, c[0]!.summary)).toBe(true);
  });

  it("조선중앙통신 영문 목록: 상세 링크·제목·[YYYY.MM.DD.] 날짜를 읽는다", () => {
    const home = `<h5 class="text-center"><a target="_blank" href="/en/article/detail/27cc9671bb60180bf5cc54d2276880ed">Second-day Sitting Held</a><span class="publish_date"><nobr>[2026.12.20.]</nobr></span></h5>`;
    const list = `<h5 class="block"><a href="/en/article/detail/a1a5ef77ad568579104ba8f7f60afa00" target="_blank"><i class="fa fa-angle-right"></i> Press Statement of Spokesman for DPRK Foreign Ministry <i class="fa fa-camera"></i> </a> <span><nobr>[2026.12.19.]</nobr></span></h5>`;
    const a = parsePartyListPage(home, "http://www.kcna.kp/en/", "kp", "kcna");
    expect(a[0]).toMatchObject({
      title: "Second-day Sitting Held",
      url: "http://www.kcna.kp/en/article/detail/27cc9671bb60180bf5cc54d2276880ed",
      publishedAt: "2026-12-20",
    });
    const b = parsePartyListPage(list, "http://www.kcna.kp/en/article/list/1afa", "kp", "kcna");
    expect(b[0]!.title).toBe("Press Statement of Spokesman for DPRK Foreign Ministry");
    expect(b[0]!.publishedAt).toBe("2026-12-19");
    expect(isPartyStatementRelevant(b[0]!.title)).toBe(true);
  });

  it("세파뉴스(IRGC 공식): 기사 번호가 큰 순으로 정리한다(날짜는 워커가 상세 페이지에서 보충)", () => {
    const html = `<a href="/fa/news/43961/x">خبر قدیمی درباره موشک</a><a href="/fa/news/44329/y">شب پرخسارت ارتش آمریکا در خلیج فارس؛ انفجار سه نفتکش در تنگه هرمز</a>`;
    const c = parsePartyListPage(html, "https://sepahnews.ir/", "ir", "sepah");
    expect(c.map((x) => x.url)).toEqual(["https://sepahnews.ir/fa/news/44329/y", "https://sepahnews.ir/fa/news/43961/x"]);
    expect(c[0]!.publishedAt).toBeNull();
    expect(partyStatementOf({ url: c[0]!.url })?.side).toBe("iran");
    expect(isPartyStatementRelevant(c[0]!.title)).toBe(true);
  });

  it("중국군망(81.cn): li.article의 제목·시각·링크를 읽는다", () => {
    const html = `<li data-type="single-manuscript" class="article" data-filter="16506606"><a href="http://www.81.cn/zq_208553/16506606.html" target="_blank">
      <div class="text"><div class="title"> <!--HTMLMULTIPLE--> 西部战区空军某雷达站与友邻部队完善常态化对抗训练机制 <!--HTMLMULTIPLE--> </div>
      <small class="time"><i class="icon icon-clock"></i>2026-12-18 06:15</small></div></a></li>`;
    const c = parsePartyListPage(html, "http://www.81.cn/zq_208553/index.html", "cn", "cn81");
    expect(c).toHaveLength(1);
    expect(c[0]!.title).toBe("西部战区空军某雷达站与友邻部队完善常态化对抗训练机制");
    expect(c[0]!.publishedAt).toBe("2026-12-18");
    expect(isPartyStatementRelevant(c[0]!.title)).toBe(true);
    expect(partyStatementOf({ url: c[0]!.url })?.side).toBe("china");
  });

  it("키워드 예문: KCNA 조약 비준 보도와 rus MFA 텔레그램 글이 관련성 필터를 통과한다", () => {
    expect(isPartyStatementRelevant("Treaty on Friendship and Cooperation between DPRK and Belarus Ratified")).toBe(true);
    expect(isPartyStatementRelevant("МИД России: дипломатическое заявление о переговорах")).toBe(true);
  });
});

describe("당사자 성명의 검증된 지명 좌표 — 추측 금지", () => {
  it("해역·도시 이름이 명시되면 지명 사전 좌표를 돌려준다", () => {
    const hormuz = partyStatementLocation("IRGC statement on a tanker seizure in the Strait of Hormuz");
    expect(hormuz?.placeId).toBe("hormuz");
    expect(hormuz?.lat).toBeCloseTo(26.5667, 3);
    expect(hormuz?.lng).toBeCloseTo(56.25, 3);

    const voronezh = partyStatementLocation("Russian air defense destroyed 27 UAVs over Voronezh region");
    expect(voronezh?.placeId).toBe("voronezh");
    expect(voronezh?.precision).toBe("city");
  });

  it("나라 이름뿐이거나 지명이 없으면 null — 좌표를 지어내지 않는다", () => {
    expect(partyStatementLocation("Iran says talks with the United States remain possible")).toBeNull();
    expect(partyStatementLocation("Russia condemns the sanctions")).toBeNull();
    expect(partyStatementLocation("DoD statement on readiness")).toBeNull();
    expect(partyStatementLocation("")).toBeNull();
    expect(partyStatementLocation(null)).toBeNull();
  });
});

describe("지구본 마커와 시뻘건 폭발 파동 (#dc2626 / #ef4444)", () => {
  const docs = [
    {
      id: "a",
      url: "https://www.presstv.ir/Detail/1",
      title: "IRGC statement on Strait of Hormuz exercise",
      publishedAt: "2026-12-21",
      mediaUrl: "https://cdn.example.com/a.jpg",
      mediaType: "image",
    },
    {
      id: "b",
      url: "https://mil.ru/2",
      title: "Russian Defense Ministry statement",
      summary: "No specific location named.",
      publishedAt: "2026-12-20",
    },
    {
      id: "c",
      url: "https://www.reuters.com/world/x",
      title: "Reporting from the Strait of Hormuz",
      publishedAt: "2026-12-21",
    },
    { id: "d", url: "https://www.idf.il/en/3", title: "IDF strikes near Beirut", publishedAt: "2026-12-19" },
  ];

  it("당사자 문서이면서 명시된 지명이 검증 좌표로 잡힐 때만 마커를 만든다", () => {
    const markers = partyStatementMarkersOf(docs);
    expect(markers.map((m) => m.docId)).toEqual(["a", "d"]);
    expect(markers[0]).toMatchObject({ placeId: "hormuz", side: "iran", mediaUrl: "https://cdn.example.com/a.jpg" });
    expect(markers[1]).toMatchObject({ side: "israel", placeId: "beirut" });
    expect(markers.some((m) => m.docId === "b")).toBe(false); // 위치 없음
    expect(markers.some((m) => m.docId === "c")).toBe(false); // 비당사자
  });

  it("파동은 기존 파동 계산 그대로 시뻘건 색만 쓴다", () => {
    expect(PARTY_PULSE_INNER_COLOR).toBe("#dc2626");
    expect(PARTY_PULSE_OUTER_COLOR).toBe("#ef4444");
    const start = partyStatementPulseFrames(0);
    expect(start[0]?.color).toBe("#dc2626");
    const later = partyStatementPulseFrames(300);
    expect(later.some((r) => r.color === "#ef4444")).toBe(true);
    expect(partyStatementPulseFrames(SHOCKWAVE_LIFE_MS + 1)).toEqual([]);
  });
});

describe("partyOnly 배지 비오염 — 독립 교차확인 없이 confirmed로 올리지 않는다", () => {
  it("3등급(국영·당사자) 매체만 있는 속보 클러스터는 여러 곳이어도 nodata·partyOnly다", () => {
    const info = computeFlashVerdict([
      { publisher: "TASS", source: "TASS", trustTier: 3, title: "MoD statement" },
      { publisher: "Press TV", source: "Press TV", trustTier: 3, title: "IRGC statement" },
      { publisher: "Sputnik", source: "Sputnik", trustTier: 3, title: "Kremlin statement" },
    ]);
    expect(info.verdict).toBe("nodata");
    expect(info.partyOnly).toBe(true);
    expect(info.tier1Confirmed).toBe(false);
  });

  it("partyOnly인데 confirmed가 들어오면 게이트가 likely로 내린다", () => {
    const base = { independentCount: 2, sources: ["A", "B"], partyOnly: true, tier1Confirmed: true };
    const gated = applyPartyOnlyGate({ ...base, verdict: "confirmed" });
    expect(gated.verdict).toBe("likely");
    expect(gated.tier1Confirmed).toBe(false);
    // 독립 교차가 실제로 붙은(partyOnly=false) 확인은 그대로 둔다
    expect(applyPartyOnlyGate({ ...base, partyOnly: false, verdict: "confirmed" }).verdict).toBe("confirmed");
    expect(applyPartyOnlyGate({ ...base, verdict: "nodata" }).verdict).toBe("nodata");
  });

  it("사건 파일 규칙 표: 당사자 성명뿐이면 「공식 발표」 칸은 확인이 아니라 partyOnly(유력)다", () => {
    const item = {
      id: "evt-1",
      at: Date.parse("2026-12-21T00:00:00Z"),
      title: "Russia says its air defense downed 27 UAVs over Voronezh",
      place: "Voronezh",
      detail: "Russian Defense Ministry statement",
      source: "rss",
      lat: 51.67,
      lng: 39.18,
    } as unknown as StackItem;
    const partyDoc = (url: string, title: string): OfficialDocMeta =>
      ({
        id: url,
        issuerIds: ["ru"],
        kind: "statement",
        weight: "unilateral",
        title,
        publishedAt: "2026-12-21",
        sourceUrl: url,
        fetchedAt: "2026-12-21",
        sha256: "x",
        language: "en",
        relatedTags: [],
        terms: "확인 전",
      }) as OfficialDocMeta;

    const partyMatrix = buildRuleBasedClaimMatrix({
      item,
      verdict: { verdict: "nodata", independentCount: 0, sources: [], partyOnly: true },
      articles: [],
      officialDocs: [partyDoc("https://mil.ru/news/1", "Russian Defense Ministry statement")],
      en: false,
    });
    const officialRow = partyMatrix.rows.find((r) => r.n === "02")!;
    expect(officialRow.status).toBe("likely");
    expect(officialRow.partyOnly).toBe(true);
    expect(officialRow.summary).toContain("당사자/교전국 성명 · 독립 교차확인 대기");
    expect(partyMatrix.conclusion.confirmedCount).toBe(0);

    // 비당사자 공식 문서가 섞이면 기존대로 확인
    const mixed = buildRuleBasedClaimMatrix({
      item,
      verdict: { verdict: "nodata", independentCount: 0, sources: [], partyOnly: true },
      articles: [],
      officialDocs: [
        partyDoc("https://mil.ru/news/1", "Russian Defense Ministry statement"),
        partyDoc("https://www.iaea.org/news/1", "IAEA statement"),
      ],
      en: false,
    });
    expect(mixed.rows.find((r) => r.n === "02")!.status).toBe("confirmed");
  });

  it("당사자 성명 문서만으로는 심층 검증표를 열지 않고 단신(partyOnly)으로 남긴다", () => {
    const item = {
      id: "evt-2",
      at: Date.parse("2026-12-21T00:00:00Z"),
      title: "IRGC statement on the Strait of Hormuz",
      place: "Strait of Hormuz",
      detail: "IRGC statement text",
      source: "rss",
      lat: 26.57,
      lng: 56.25,
    } as unknown as StackItem;
    const meta = (sourceUrl: string): OfficialDocMeta =>
      ({
        id: sourceUrl,
        issuerIds: ["ir"],
        kind: "statement",
        weight: "unilateral",
        title: "IRGC statement",
        publishedAt: "2026-12-21",
        sourceUrl,
        fetchedAt: "2026-12-21",
        sha256: "x",
        language: "en",
        relatedTags: [],
        terms: "확인 전",
      }) as OfficialDocMeta;
    const verdict = { verdict: "nodata" as const, independentCount: 0, sources: [], partyOnly: true };
    expect(dossierDepthFor({ item, verdict, officialDocs: [meta("https://www.presstv.ir/a")], collectedDocs: 0, signals: null }).depth).toBe("flash");
    expect(dossierDepthFor({ item, verdict, officialDocs: [meta("https://www.state.gov/a")], collectedDocs: 0, signals: null }).depth).toBe("deep");
  });

  it("모델 응답 표에 확인으로 적힌 당사자 공식 칸도 게이트를 지나면 유력으로 내려간다", () => {
    const matrix = {
      targetClaim: { claim: "c", context: "x" },
      rows: [
        { n: "01", claim: "교차 보도", sourceType: "독립 매체", status: "likely" as const, summary: "s" },
        { n: "02", claim: "공식 발표·관보", sourceType: "공식 문서", status: "confirmed" as const, summary: "Russian MoD statement." },
        { n: "03", claim: "당사자 입장", sourceType: "당사자", status: "likely" as const, summary: "s" },
      ],
      nextChecks: [{ label: "l", target: "t", statusText: "s" }],
      actors: [],
      conclusion: { confirmedCount: 1, likelyCount: 2, noDataCount: 0, summary: "확인 1칸." },
    };
    const gated = applyPartyGateToClaimMatrix(matrix, [{ sourceUrl: "https://mil.ru/a" }], "ko");
    const row2 = gated.rows.find((r) => r.n === "02")!;
    expect(row2.status).toBe("likely");
    expect(row2.partyOnly).toBe(true);
    expect(row2.summary).toContain("당사자/교전국 성명 · 독립 교차확인 대기");
    expect(gated.conclusion.confirmedCount).toBe(0);
    // 비당사자 문서면 그대로
    expect(applyPartyGateToClaimMatrix(matrix, [{ sourceUrl: "https://www.state.gov/a" }], "ko")).toBe(matrix);
  });
});
