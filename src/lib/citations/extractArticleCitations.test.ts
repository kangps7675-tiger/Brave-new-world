import { describe, expect, it } from "vitest";
import {
  ARTICLE_CITATION_KIND_LABEL,
  MAX_ARTICLE_CITATIONS,
  classifyCitationUrl,
  extractArticleCitations,
  isPdfUrl,
  normalizeCitationUrl,
  sortArticleCitations,
  type ArticleCitation,
} from "./extractArticleCitations";
import { checkArticleCitationUrl } from "./fetchArticleCitations";

const ARTICLE_URL = "https://www.example-news.com/world/story-about-sanctions-2026-12-26/";

const HTML = `<!doctype html>
<html>
  <head>
    <title>Story</title>
    <script>const x = '<a href="https://www.reuters.com/world/europe/script-link-2026-12-26/">x</a>';</script>
    <style>.a > .b { color: red; }</style>
  </head>
  <body>
    <header><a href="https://www.state.gov/header-briefing-2026/">Header</a></header>
    <nav>
      <a href="https://www.reuters.com/world/europe/nav-link-2026-12-26/">Home</a>
      <a href="https://www.bbc.com/news/articles/c2e8x9y7z1wq">World</a>
    </nav>
    <main>
      <article>
        <h1>Sanctions package</h1>
        <p>The Treasury announced the measure. <a href="https://www.state.gov/briefings/department-press-briefing-december-26-2026/?utm_source=example-news&amp;utm_medium=referral#notes">the State Department briefing</a> lists the entities.</p>
        <p>Analysts at <a href="https://www.foreignaffairs.com/united-states/america-china-competition-2026">Foreign Affairs</a> argued the opposite in <a href="https://www.csis.org/analysis/china-military-power-2026?utm_campaign=share">a CSIS analysis</a>.</p>
        <p>Wire coverage: <a href="https://www.reuters.com/world/europe/russia-says-ukraine-drone-attack-2026-12-26/?utm_source=x&amp;fbclid=abc">Reuters</a> and <a href="https://apnews.com/article/russia-ukraine-war-sanctions-2026">AP</a>.</p>
        <p>Same copy with tracking: <a href="https://www.reuters.com/world/europe/russia-says-ukraine-drone-attack-2026-12-26/?utm_medium=email">Reuters again</a>.</p>
        <p>Primary docs: <a href="https://www.eia.gov/outlooks/steo/pdf/steo_full.pdf">EIA outlook (PDF)</a>, <a href="https://www.sec.gov/newsroom/press-releases/2026-123">SEC release</a>, <a href="https://www.nato.int/cps/en/natohq/news_123456.htm">NATO</a>.</p>
        <p>Think tanks: <a href="https://www.understandingwar.org/backgrounder/russian-offensive-campaign-assessment-december-25-2026">ISW</a>, <a href="https://ecfr.eu/publication/europe-security-after-ukraine-war/">ECFR</a>.</p>
        <div class="share-tools">
          <a href="https://twitter.com/intent/tweet?url=https%3A%2F%2Fwww.example-news.com%2Fworld%2Fstory-2026-12-26%2F">Share on X</a>
          <a href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fwww.example-news.com%2Fworld%2Fstory-2026-12-26%2F">Facebook</a>
          <a href="https://www.linkedin.com/shareArticle?mini=true&amp;url=https%3A%2F%2Fwww.example-news.com%2Fworld%2Fstory-2026-12-26%2F">LinkedIn</a>
          <a href="https://t.me/share/url?url=https%3A%2F%2Fwww.example-news.com%2Fworld%2Fstory-2026-12-26%2F">Telegram</a>
        </div>
        <p>Internal: <a href="/world/other-story-2026-12-25/">other story</a>, <a href="https://www.example-news.com/world/another-story-2026-12-24/">another</a>, <a href="https://www.reuters.com/">Reuters home</a>, <a href="https://www.bbc.com/news/world">BBC section</a>, <a href="https://random-site.org/about">about</a>.</p>
      </article>
    </main>
    <aside><a href="https://www.cfr.org/article/aside-link-2026">Aside</a></aside>
    <footer><a href="https://www.wsj.com/world/europe/footer-link-2026-12-26-0123456789">Footer</a></footer>
  </body>
</html>`;

describe("extractArticleCitations — 기사 본문 외부 인용 추출", () => {
  const citations = extractArticleCitations(HTML, ARTICLE_URL);

  it("nav·header·footer·aside·script 안 링크는 뽑지 않는다", () => {
    const urls = citations.map((c) => c.url).join("\n");
    expect(urls).not.toContain("header-briefing");
    expect(urls).not.toContain("nav-link");
    expect(urls).not.toContain("c2e8x9y7z1wq");
    expect(urls).not.toContain("script-link");
    expect(urls).not.toContain("aside-link");
    expect(urls).not.toContain("footer-link");
  });

  it("1차 원문·기관지/싱크탱크·인용 보도를 구별한다", () => {
    const kindOf = (part: string) => citations.find((c) => c.url.includes(part))?.kind;
    expect(kindOf("state.gov/briefings")).toBe("primary");
    expect(kindOf("eia.gov")).toBe("primary");
    expect(kindOf("sec.gov")).toBe("primary");
    expect(kindOf("nato.int")).toBe("primary");

    expect(kindOf("foreignaffairs.com")).toBe("analysis");
    expect(kindOf("csis.org")).toBe("analysis");
    expect(kindOf("understandingwar.org")).toBe("analysis");
    expect(kindOf("ecfr.eu")).toBe("analysis");

    expect(kindOf("reuters.com")).toBe("reporting");
    expect(kindOf("apnews.com")).toBe("reporting");
  });

  it("정렬은 1차 원문 → 기관지·싱크탱크 → 인용 보도 순이다", () => {
    const order = citations.map((c) => c.kind);
    const firstAnalysis = order.indexOf("analysis");
    const firstReporting = order.indexOf("reporting");
    const lastPrimary = order.lastIndexOf("primary");
    expect(lastPrimary).toBeGreaterThanOrEqual(0);
    expect(lastPrimary).toBeLessThan(firstAnalysis);
    expect(firstAnalysis).toBeLessThan(firstReporting);
    expect(ARTICLE_CITATION_KIND_LABEL.primary).toBe("[1차 원문]");
    expect(ARTICLE_CITATION_KIND_LABEL.analysis).toBe("[기관지·싱크탱크]");
    expect(ARTICLE_CITATION_KIND_LABEL.reporting).toBe("[인용 보도]");
  });

  it(".pdf 직접 문서 링크는 isPdf=true 로 표시한다", () => {
    const pdf = citations.find((c) => c.url.includes("steo_full.pdf"));
    expect(pdf?.isPdf).toBe(true);
    expect(pdf?.kind).toBe("primary");
    expect(citations.find((c) => c.url.includes("sec.gov"))?.isPdf).toBe(false);
  });

  it("소셜 공유·같은 사이트·홈/섹션 허브·비콘텐츠 링크는 뺀다", () => {
    const urls = citations.map((c) => c.url).join("\n");
    expect(urls).not.toMatch(/twitter\.com|facebook\.com|linkedin\.com|t\.me/);
    expect(urls).not.toContain("example-news.com");
    expect(urls).not.toContain("https://www.reuters.com/\"");
    expect(citations.some((c) => c.url === "https://www.reuters.com")).toBe(false);
    expect(citations.some((c) => c.url.includes("bbc.com/news/world"))).toBe(false);
    expect(citations.some((c) => c.url.includes("random-site.org"))).toBe(false);
  });

  it("utm_* 등 추적 파라미터와 해시를 지우고 같은 주소는 한 번만 센다", () => {
    const stateLinks = citations.filter((c) => c.url.includes("state.gov/briefings"));
    expect(stateLinks).toHaveLength(1);
    expect(stateLinks[0]!.url).toBe("https://www.state.gov/briefings/department-press-briefing-december-26-2026");
    expect(stateLinks[0]!.url).not.toContain("utm_");
    expect(stateLinks[0]!.url).not.toContain("#notes");

    const reuters = citations.filter((c) => c.url.includes("russia-says-ukraine-drone-attack"));
    expect(reuters).toHaveLength(1);
    expect(reuters[0]!.url).toBe("https://www.reuters.com/world/europe/russia-says-ukraine-drone-attack-2026-12-26");
    expect(reuters[0]!.url).not.toContain("fbclid");

    const csis = citations.find((c) => c.url.includes("csis.org"));
    expect(csis?.url).toBe("https://www.csis.org/analysis/china-military-power-2026");
  });

  it("항목 필드 — url·host·kind·title·snippet·isPdf", () => {
    const state = citations.find((c) => c.url.includes("state.gov/briefings"))!;
    expect(state.host).toBe("state.gov");
    expect(state.title).toBe("the State Department briefing");
    expect(state.snippet).toBeTruthy();
    expect(state.snippet).toContain("Treasury");
    for (const c of citations) {
      expect(c.url).toMatch(/^https?:\/\//);
      expect(c.host).toBeTruthy();
      expect(c.host).not.toMatch(/^www\./);
      expect(c.title).toBeTruthy();
      expect(["primary", "analysis", "reporting"]).toContain(c.kind);
      expect(typeof c.isPdf).toBe("boolean");
    }
  });

  it("최대 12건 제한 — 1차 원문이 밀려나지 않는다", () => {
    const reportingLinks = Array.from(
      { length: 20 },
      (_, i) => `<a href="https://apnews.com/article/story-number-${i + 1}-2026-12-26">AP ${i + 1}</a>`,
    ).join("");
    const html = `<article><p><a href="https://www.state.gov/briefings/first-doc-2026">doc</a>${reportingLinks}</p></article>`;
    const out = extractArticleCitations(html, ARTICLE_URL);
    expect(out).toHaveLength(MAX_ARTICLE_CITATIONS);
    expect(out[0]!.kind).toBe("primary");
    expect(out.filter((c) => c.kind === "primary")).toHaveLength(1);
    // 상한을 넘는 링크는 잘라 낸다
    const small = extractArticleCitations(html, ARTICLE_URL, { max: 3 });
    expect(small).toHaveLength(3);
  });

  it("링크 글자가 없으면 title 속성·이미지 alt·호스트 순으로 대신한다 (지어내지 않음)", () => {
    const html = `<article><p>
      <a href="https://www.state.gov/briefings/photo-2026"><img src="x.png" alt="State Department photo"></a>
      <a href="https://www.sec.gov/newsroom/speech-2026" title="SEC chair remarks">here</a>
      <a href="https://www.csis.org/analysis/blank-2026"></a>
    </p></article>`;
    const out = extractArticleCitations(html, ARTICLE_URL);
    expect(out.find((c) => c.url.includes("state.gov"))?.title).toBe("State Department photo");
    expect(out.find((c) => c.url.includes("sec.gov"))?.title).toBe("SEC chair remarks");
    expect(out.find((c) => c.url.includes("csis.org"))?.title).toBe("csis.org");
  });

  it("빈 입력·잘못된 기본 주소는 빈 배열", () => {
    expect(extractArticleCitations("", ARTICLE_URL)).toEqual([]);
    expect(extractArticleCitations(HTML, "not a url")).toEqual([]);
  });
});

describe("classifyCitationUrl — 분류 규칙", () => {
  it("기관지·싱크탱크 호스트는 analysis", () => {
    for (const url of [
      "https://www.foreignaffairs.com/united-states/america-china-competition-2026",
      "https://foreignpolicy.com/2026/12/26/china-taiwan-risk/",
      "https://www.csis.org/analysis/china-military-power-2026",
      "https://www.cfr.org/article/china-taiwan-risk-2026",
      "https://www.rusi.org/explore-our-research/publications/commentary/russia-ukraine-war-2026",
      "https://www.understandingwar.org/backgrounder/russian-offensive-campaign-assessment-december-25-2026",
      "https://www.chathamhouse.org/2026/12/ukraine-war-outlook",
      "https://www.iiss.org/online-analysis/military-balance/2026/12/china-navy-review",
      "https://www.brookings.edu/articles/us-china-tech-competition/",
      "https://www.rand.org/pubs/research_reports/RRA1234-1.html",
      "https://carnegieendowment.org/emissary/2026/12/iran-nuclear-talks",
      "https://www.atlanticcouncil.org/blogs/new-atlanticist/china-military-2026/",
      "https://warontherocks.com/2026/12/why-the-pentagon-needs-this/",
      "https://thediplomat.com/2026/12/japans-new-defense-strategy/",
      "https://www.sipri.org/commentary/essay/2026/arms-control-outlook",
      "https://ecfr.eu/publication/europe-security-after-ukraine-war/",
      "https://www.lowyinstitute.org/the-interpreter/china-pacific-security-2026",
      "https://www.jstor.org/stable/27018945",
      "https://arxiv.org/abs/2412.12345",
    ]) {
      expect(classifyCitationUrl(url)?.kind, url).toBe("analysis");
    }
  });

  it("정부·군·국제기구·.pdf 는 primary", () => {
    for (const url of [
      "https://www.state.gov/briefings/department-press-briefing-december-26-2026/",
      "https://www.centcom.mil/MEDIA/PRESS-RELEASES/Press-Release-View/Article/123456/",
      "https://press.un.org/en/2026/sc12345.doc.htm",
      "https://www.nato.int/cps/en/natohq/news_123456.htm",
      "https://www.iaea.org/newscenter/pressreleases/2026-statement",
      "https://www.imf.org/en/News/Articles/2026/12/26/pr26001",
      "https://www.worldbank.org/en/news/press-release/2026/12/26/outlook",
      "https://www.eia.gov/outlooks/steo/pdf/steo_full.pdf",
      "https://www.sec.gov/newsroom/press-releases/2026-123",
      "https://www.ukmto.org/incident-reports",
      "https://www.gov.uk/government/news/sanctions-package-2026",
      "https://www.iea.org/reports/world-energy-outlook-2026",
      "https://www.osce.org/chairmanship/2026/12/statement",
      "https://ec.europa.eu/commission/presscorner/detail/en/ip_26_1234",
      "https://example.org/files/annual-report.pdf",
    ]) {
      expect(classifyCitationUrl(url)?.kind, url).toBe("primary");
    }
  });

  it("언론 보도는 reporting — 화이트리스트 기사형 경로와 뉴스 호스트 휴리스틱", () => {
    for (const url of [
      "https://www.reuters.com/world/europe/russia-says-ukraine-drone-attack-2026-12-26/",
      "https://apnews.com/article/russia-ukraine-war-sanctions-2026",
      "https://www.bbc.com/news/articles/c2e8x9y7z1wq",
      "https://www.bloomberg.com/news/articles/2026-12-26/oil-prices-jump",
      "https://www.ft.com/content/12345678-abcd-ef01-2345-6789abcdef01",
      "https://www.wsj.com/world/europe/sanctions-package-2026-12-26-0123456789",
      "https://www.aljazeera.com/news/2026/12/26/gazans-face-new-strikes",
      "https://www.theguardian.com/world/2026/dec/26/russia-ukraine-war-latest",
      "https://www.nytimes.com/2026/12/26/world/europe/ukraine-war.html",
      "https://www.yna.co.kr/view/AKR20261226123400001",
      "https://www.taiwannews.com.tw/news/6012345",
    ]) {
      expect(classifyCitationUrl(url)?.kind, url).toBe("reporting");
    }
  });

  it("홈·섹션·소셜·트래킹·비콘텐츠 경로는 인용이 아니다(null)", () => {
    for (const url of [
      "https://www.reuters.com/",
      "https://www.reuters.com/business/",
      "https://www.bbc.com/news/world",
      "https://twitter.com/intent/tweet?url=https%3A%2F%2Fexample.com%2Fa",
      "https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fexample.com%2Fa",
      "https://www.linkedin.com/shareArticle?mini=true&url=https%3A%2F%2Fexample.com%2Fa",
      "https://t.me/share/url?url=https%3A%2F%2Fexample.com%2Fa",
      "https://doubleclick.net/ad/12345",
      "https://www.state.gov/",
      "https://www.state.gov/about",
      "https://www.state.gov/authors/john-doe",
      "https://www.csis.org/",
      "https://random-site.org/about",
    ]) {
      expect(classifyCitationUrl(url), url).toBeNull();
    }
  });
});

describe("정규화·정렬·PDF 판별 도우미", () => {
  it("normalizeCitationUrl 은 추적 파라미터·해시·끝 슬래시를 정리한다", () => {
    const out = normalizeCitationUrl(
      new URL(
        "https://www.Reuters.com/world/foo-2026-12-26/?utm_source=x&b=2&a=1&utm_campaign=y&fbclid=z#top",
      ),
    );
    expect(out.host).toBe("reuters.com");
    expect(out.url).toBe("https://www.reuters.com/world/foo-2026-12-26?a=1&b=2");
    expect(out.canonicalKey).toBe("reuters.com/world/foo-2026-12-26?a=1&b=2");
  });

  it("isPdfUrl 은 .pdf 확장자만 문서로 본다", () => {
    expect(isPdfUrl(new URL("https://www.eia.gov/outlooks/steo/pdf/steo_full.pdf"))).toBe(true);
    expect(isPdfUrl(new URL("https://www.eia.gov/outlooks/steo/pdf/steo_full.PDF"))).toBe(true);
    expect(isPdfUrl(new URL("https://www.eia.gov/outlooks/steo/"))).toBe(false);
  });

  it("sortArticleCitations 는 primary → analysis → reporting 안정 정렬", () => {
    const rows: ArticleCitation[] = [
      { url: "https://apnews.com/article/a-2026-12-26", host: "apnews.com", kind: "reporting", title: "a", isPdf: false },
      { url: "https://www.csis.org/analysis/b-2026", host: "csis.org", kind: "analysis", title: "b", isPdf: false },
      { url: "https://www.state.gov/c-2026", host: "state.gov", kind: "primary", title: "c", isPdf: false },
      { url: "https://www.reuters.com/world/d-2026-12-26/", host: "reuters.com", kind: "reporting", title: "d", isPdf: false },
    ];
    expect(sortArticleCitations(rows).map((r) => r.title)).toEqual(["c", "b", "a", "d"]);
  });
});

describe("SSRF 가드 — checkArticleCitationUrl", () => {
  it("공개 http/https 기사 주소는 통과한다", () => {
    for (const url of [
      "https://www.reuters.com/world/europe/russia-says-ukraine-drone-attack-2026-12-26/",
      "http://www.defense.gov/News/1",
      "https://www.state.gov/briefings/1",
    ]) {
      expect(checkArticleCitationUrl(url).ok, url).toBe(true);
    }
  });

  it("형식 오류·비허용 스킴·자격 증명·비기본 포트를 거부한다", () => {
    const cases: Array<[string, string]> = [
      ["", "missing"],
      ["not a url", "bad-url"],
      ["javascript:alert(1)", "scheme"],
      ["ftp://www.reuters.com/x", "scheme"],
      ["file:///etc/passwd", "scheme"],
      ["https://user:pass@www.reuters.com/x", "credentials"],
      ["https://www.reuters.com:8443/x", "port"],
    ];
    for (const [url, reason] of cases) {
      const out = checkArticleCitationUrl(url);
      expect(out.ok, url).toBe(false);
      if (!out.ok) expect(out.reason, url).toBe(reason);
    }
  });

  it("localhost·사설/내부 IPv4·IPv6·메타데이터·내부 도메인·리바인딩 주소를 거부한다", () => {
    const blocked = [
      "http://localhost/admin",
      "http://127.0.0.1/admin",
      "http://127.1.1.1/",
      "http://10.0.0.5/internal",
      "http://172.16.0.1/",
      "http://192.168.0.1/router",
      "http://169.254.169.254/latest/meta-data/",
      "http://0.0.0.0/",
      "http://[::1]/",
      "http://[fd00::1]/",
      "http://[fe80::1]/",
      "http://2130706433/", // 10진수 IPv4 → 127.0.0.1 로 정규화
      "http://0x7f000001/", // 16진수 IPv4 → 127.0.0.1 로 정규화
      "http://metadata.google.internal/computeMetadata/v1/",
      "http://foo.local/",
      "http://printer.lan/",
      "http://intranet/",
      "http://127.0.0.1.nip.io/",
      "https://www.kcna.kp/en/article/1",
    ];
    for (const url of blocked) {
      expect(checkArticleCitationUrl(url).ok, url).toBe(false);
    }
  });
});
