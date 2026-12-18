import { describe, expect, it, vi } from "vitest";
import {
  CENTRAL_BANKS,
  classifyCentralBankTier,
  extractCentralBankKeywords,
  loadCentralBankFeed,
} from "@/lib/centralBankFeed";

/**
 * 중앙은행 직통 피드 — RSS 파싱·중요도·핵심어·부분 실패·전체 실패.
 * 실제 피드에서 확인한 2026-12-18 형식을 줄여 픽스처로 쓴다.
 */

const FED_MONETARY = CENTRAL_BANKS.FED.feeds[0]!;
const FED_ALL = CENTRAL_BANKS.FED.feeds[1]!;
const ECB_FEED = CENTRAL_BANKS.ECB.feeds[0]!;
const BOJ_FEED = CENTRAL_BANKS.BOJ.feeds[0]!;

const FED_MONETARY_XML = `<?xml version="1.0" encoding="utf-8" ?>
<rss version="2.0"><channel><title>FRB: Press Release - Monetary Policy</title>
<item>
  <title>Federal Reserve issues FOMC statement</title>
  <link><![CDATA[https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm]]></link>
  <description><![CDATA[Federal Reserve issues FOMC statement]]></description>
  <category>Monetary Policy</category>
  <pubDate><![CDATA[Wed, 9 Dec 2026 19:00:00 GMT]]></pubDate>
</item>
<item>
  <title>Minutes of the Federal Open Market Committee, October 27-28, 2026</title>
  <link>https://www.federalreserve.gov/newsevents/pressreleases/monetary20261118a.htm</link>
  <description>Minutes of the Federal Open Market Committee, October 27-28, 2026</description>
  <pubDate>Wed, 18 Nov 2026 19:00:00 GMT</pubDate>
</item>
<item>
  <title>Minutes of the Board&#39;s discount rate meetings on October 19 and October 28, 2026</title>
  <link>https://www.federalreserve.gov/newsevents/pressreleases/monetary20261124a.htm</link>
  <description></description>
  <pubDate>Tue, 24 Nov 2026 19:00:00 GMT</pubDate>
</item>
<item>
  <title>Federal Reserve announces revised tentative schedule of Federal Open Market Committee meetings in 2027</title>
  <link>https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm</link>
  <description></description>
  <pubDate>Thu, 12 Nov 2026 17:45:00 GMT</pubDate>
</item>
</channel></rss>`;

const FED_ALL_XML = `<?xml version="1.0" encoding="utf-8" ?>
<rss version="2.0"><channel><title>FRB: Press Release - All</title>
<item>
  <title>Federal Reserve Board issues enforcement action with former employee of Heritage State Bank</title>
  <link>https://www.federalreserve.gov/newsevents/pressreleases/enforcement20261217a.htm</link>
  <description></description>
  <category>Enforcement Actions</category>
  <pubDate>Thu, 17 Dec 2026 16:00:00 GMT</pubDate>
</item>
<item>
  <title>Federal Reserve issues FOMC statement</title>
  <link>https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm</link>
  <description>Federal Reserve issues FOMC statement</description>
  <category>Monetary Policy</category>
  <pubDate>Wed, 9 Dec 2026 19:00:00 GMT</pubDate>
</item>
<item>
  <title>Federal Reserve Board announces establishment of a standing U.S. dollar liquidity swap line with the Bank of Japan</title>
  <link>https://www.federalreserve.gov/newsevents/pressreleases/monetary20261201x.htm</link>
  <description>Swap line details</description>
  <category>Monetary Policy</category>
  <pubDate>Tue, 1 Dec 2026 15:00:00 GMT</pubDate>
</item>
</channel></rss>`;

const ECB_XML = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>ECB - European Central Bank</title>
<item><title> ECB wage tracker at 2.7% in 2027</title><link>https://www.ecb.europa.eu//press/pr/date/2026/html/ecb.pr261218~93a5f27344.en.html</link><pubDate>Fri, 18 Dec 2026 10:00:00 +0100</pubDate></item>
<item><title> Christine Lagarde, Boris Vujčić: Monetary policy statement (with Q&amp;A)</title><link>https://www.ecb.europa.eu//press/press_conference/monetary-policy-statement/2026/html/ecb.is261217~6ec8abb070.en.html</link><pubDate>Thu, 17 Dec 2026 15:00:00 +0100</pubDate></item>
<item><title> Monetary policy decisions</title><link>https://www.ecb.europa.eu//press/pr/date/2026/html/ecb.mp261217~97b834c192.en.html</link><pubDate>Thu, 17 Dec 2026 14:15:00 +0100</pubDate></item>
<item><title> Frank Elderson: Interview with Milano Finanza</title><link>https://www.ecb.europa.eu//press/inter/date/2026/html/ecb.in261209~58445ec832.en.html</link><pubDate>Thu, 10 Dec 2026 08:00:00 +0100</pubDate></item>
</channel></rss>`;

const BOJ_XML = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0"><channel><title>Bank of Japan：RSS</title>
<item>
  <title>Change in the Guideline for Money Market Operations</title>
  <description></description>
  <pubDate>Fri, 18 Dec 2026 12:40:00 +0900</pubDate>
  <link>http://www.boj.or.jp/en/mopo/mpmdeci/mpr_2026/k261218a.pdf</link>
</item>
<item>
  <title>Amendment to &quot;Principal Terms and Conditions of Complementary Deposit Facility&quot;</title>
  <description></description>
  <pubDate>Fri, 18 Dec 2026 12:08:00 +0900</pubDate>
  <link>http://www.boj.or.jp/en/mopo/mpmdeci/mpr_2026/mpr261218a.pdf</link>
</item>
<item>
  <title>Tankan (Dec.): Summary and Outline</title>
  <description></description>
  <pubDate>Mon, 14 Dec 2026 08:50:00 +0900</pubDate>
  <link>http://www.boj.or.jp/en/statistics/tk/tankan12a.htm</link>
</item>
<item>
  <title>(Research Paper) IMES DPS: Nonlinearities in Passive Demand Shocks: An Explainable AI Approach to the Bank of Japan&#39;s ETF Purchases</title>
  <description></description>
  <pubDate>Thu, 10 Dec 2026 11:00:00 +0900</pubDate>
  <link>http://www.boj.or.jp/en/research/imes/dps/dpse261210a.htm</link>
</item>
</channel></rss>`;

const EMPTY_XML = `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>empty</title></channel></rss>`;

type FeedOptions = {
  fail?: readonly string[];
  bodies?: Partial<Record<string, string>>;
};

function stubFetch(options: FeedOptions = {}) {
  const bodies: Record<string, string> = {
    [FED_MONETARY]: FED_MONETARY_XML,
    [FED_ALL]: FED_ALL_XML,
    [ECB_FEED]: ECB_XML,
    [BOJ_FEED]: BOJ_XML,
    ...(options.bodies as Record<string, string> | undefined),
  };
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (options.fail?.some((part) => url.includes(part))) {
      throw new Error("network down");
    }
    const body = bodies[url];
    if (!body) return new Response("not found", { status: 404 });
    return new Response(body, { status: 200, headers: { "content-type": "application/xml" } });
  });
}

async function load(options: FeedOptions = {}) {
  return loadCentralBankFeed({ fetchImpl: stubFetch(options) as unknown as typeof fetch });
}

describe("중앙은행 직통 피드 — 파싱", () => {
  it("Fed·ECB·BOJ 공식 RSS를 한 목록으로 합친다", async () => {
    const payload = await load();
    expect(payload.ok).toBe(true);
    expect(payload.sources).toEqual([
      { bank: "FED", ok: true, count: expect.any(Number) },
      { bank: "ECB", ok: true, count: expect.any(Number) },
      { bank: "BOJ", ok: true, count: expect.any(Number) },
    ]);
    const banks = new Set(payload.items.map((item) => item.bank));
    expect(banks).toEqual(new Set(["FED", "ECB", "BOJ"]));
  });

  it("항목마다 기관·본부 좌표·원문 링크·발표 시각(UTC ISO)을 싣는다", async () => {
    const payload = await load();
    const fed = payload.items.find((item) => item.title === "Federal Reserve issues FOMC statement");
    expect(fed).toBeDefined();
    expect(fed).toMatchObject({
      bank: "FED",
      bankName: "Federal Reserve",
      publishedAt: "2026-12-09T19:00:00.000Z",
      sourceUrl: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",
      lat: CENTRAL_BANKS.FED.lat,
      lng: CENTRAL_BANKS.FED.lng,
      tier: "high",
    });
    expect(fed!.id).toMatch(/^cb-fed-[0-9a-f]{8}$/);

    const ecb = payload.items.find((item) => item.title === "Monetary policy decisions");
    expect(ecb).toMatchObject({
      bank: "ECB",
      bankName: "European Central Bank",
      publishedAt: "2026-12-17T13:15:00.000Z",
      lat: CENTRAL_BANKS.ECB.lat,
      lng: CENTRAL_BANKS.ECB.lng,
      tier: "high",
    });

    const boj = payload.items.find(
      (item) => item.title === "Change in the Guideline for Money Market Operations",
    );
    expect(boj).toMatchObject({
      bank: "BOJ",
      bankName: "Bank of Japan",
      publishedAt: "2026-12-18T03:40:00.000Z",
      sourceUrl: "http://www.boj.or.jp/en/mopo/mpmdeci/mpr_2026/k261218a.pdf",
      lat: CENTRAL_BANKS.BOJ.lat,
      lng: CENTRAL_BANKS.BOJ.lng,
      tier: "high",
    });
  });

  it("제목과 같은 설명은 요약으로 되풀이하지 않는다", async () => {
    const payload = await load();
    const fomc = payload.items.find((item) => item.title === "Federal Reserve issues FOMC statement");
    expect(fomc!.summary).toBe("");
    const swap = payload.items.find((item) => /liquidity swap line/i.test(item.title));
    expect(swap!.summary).toBe("Swap line details");
  });

  it("Fed 두 피드에 겹친 항목은 한 번만 싣고, 전체 피드의 집행 조치는 뺀다", async () => {
    const payload = await load();
    const fed = payload.items.filter((item) => item.bank === "FED");
    expect(fed.filter((item) => item.title === "Federal Reserve issues FOMC statement")).toHaveLength(1);
    expect(payload.items.some((item) => /enforcement action/i.test(item.title))).toBe(false);
    const swap = payload.items.find((item) => /liquidity swap line/i.test(item.title));
    expect(swap).toBeDefined();
    expect(swap!.tier).toBe("high");
    expect(swap!.keywords).toEqual(expect.arrayContaining(["liquidity", "swap"]));
  });

  it("발표 시각 내림차순으로 섞고 기관별 상한을 지킨다", async () => {
    const payload = await load();
    for (let i = 1; i < payload.items.length; i += 1) {
      expect(Date.parse(payload.items[i - 1]!.publishedAt)).toBeGreaterThanOrEqual(
        Date.parse(payload.items[i]!.publishedAt),
      );
    }
    expect(payload.items[0]!.title).toContain("ECB wage tracker");

    const manyBoj = Array.from({ length: 15 }, (_, index) => {
      const day = String(18 - index).padStart(2, "0");
      return `<item><title>BOJ notice ${index + 1}</title><description></description><pubDate>Fri, ${day} Dec 2026 10:00:00 +0900</pubDate><link>https://www.boj.or.jp/en/news/${index + 1}.htm</link></item>`;
    }).join("");
    const payloadMany = await load({
      bodies: { [BOJ_FEED]: `<rss version="2.0"><channel><title>BOJ</title>${manyBoj}</channel></rss>` },
    });
    const boj = payloadMany.items.filter((item) => item.bank === "BOJ");
    expect(boj).toHaveLength(10);
    expect(boj[0]!.title).toBe("BOJ notice 1");
    expect(boj.some((item) => item.title === "BOJ notice 11")).toBe(false);
  });

  it("같은 입력이면 id가 같고 항목마다 다르다", async () => {
    const first = await load();
    const second = await load();
    expect(first.items.map((item) => item.id)).toEqual(second.items.map((item) => item.id));
    expect(new Set(first.items.map((item) => item.id)).size).toBe(first.items.length);
  });
});

describe("중앙은행 직통 피드 — 중요도와 핵심어", () => {
  it("금리 결정·통화정책 성명·의사록·긴급 유동성·스왑은 high다", async () => {
    const payload = await load();
    const tierOf = (pattern: RegExp) => payload.items.find((item) => pattern.test(item.title))?.tier;
    expect(tierOf(/FOMC statement/)).toBe("high");
    expect(tierOf(/Minutes of the Federal Open Market Committee/)).toBe("high");
    expect(tierOf(/liquidity swap line/)).toBe("high");
    expect(tierOf(/^Monetary policy decisions$/)).toBe("high");
    expect(tierOf(/Monetary policy statement/)).toBe("high");
    expect(tierOf(/Change in the Guideline for Money Market Operations/)).toBe("high");
    expect(tierOf(/Complementary Deposit Facility/)).toBe("high");
  });

  it("연설·통계·단칸·연구논문·일정 공지는 normal이다", async () => {
    const payload = await load();
    const tierOf = (pattern: RegExp) => payload.items.find((item) => pattern.test(item.title))?.tier;
    expect(tierOf(/ECB wage tracker/)).toBe("normal");
    expect(tierOf(/Interview with Milano Finanza/)).toBe("normal");
    expect(tierOf(/Tankan/)).toBe("normal");
    expect(tierOf(/Research Paper/)).toBe("normal");
    expect(tierOf(/discount rate meetings/)).toBe("normal");
    expect(tierOf(/tentative schedule of Federal Open Market Committee/)).toBe("normal");
  });

  it("추가 규칙: 금리 인상·인하, 긴급 유동성, 외환 개입, QT/QE", () => {
    expect(classifyCentralBankTier("ECB raises rates by 25 basis points")).toBe("high");
    expect(classifyCentralBankTier("BOJ announces emergency liquidity facility")).toBe("high");
    expect(classifyCentralBankTier("Finance ministry confirms foreign exchange intervention")).toBe("high");
    expect(classifyCentralBankTier("ECB starts quantitative tightening and bond purchases end")).toBe("high");
    expect(classifyCentralBankTier("ECB publishes new digital euro progress report")).toBe("normal");
  });

  it("제목에서 핵심어 태그를 뽑는다", async () => {
    const payload = await load();
    const byPattern = (pattern: RegExp) => payload.items.find((item) => pattern.test(item.title))!;
    expect(byPattern(/FOMC statement/).keywords).toEqual(
      expect.arrayContaining(["rate-decision", "fomc", "monetary-policy"]),
    );
    expect(byPattern(/^Monetary policy decisions$/).keywords).toEqual(
      expect.arrayContaining(["rate-decision", "monetary-policy"]),
    );
    expect(byPattern(/Change in the Guideline/).keywords).toEqual(
      expect.arrayContaining(["rate-decision", "monetary-policy"]),
    );
    expect(byPattern(/Complementary Deposit Facility/).keywords).toContain("liquidity");
    expect(byPattern(/ECB wage tracker/).keywords).toContain("inflation");
    expect(byPattern(/Interview with Milano Finanza/).keywords).toContain("speech");
    expect(byPattern(/Tankan/).keywords).toContain("tankan");
  });

  it("ECB 연설 제목의 «이름: 제목» 꼴만 speech로 잡고 BOJ 통계 제목에는 붙이지 않는다", async () => {
    expect(extractCentralBankKeywords("ECB", "Philip R. Lane: The euro yield curve: 2026 versus 2019")).toContain(
      "speech",
    );
    expect(extractCentralBankKeywords("BOJ", "Tankan (Dec.): Comprehensive Data Set")).not.toContain("speech");
    expect(extractCentralBankKeywords("BOJ", "Flow of Funds Accounts (3rd Quarter 2026, Preliminary Figures)")).not.toContain(
      "speech",
    );
  });

  it("핵심어는 최대 4개까지 단다", async () => {
    const keywords = extractCentralBankKeywords(
      "FED",
      "FOMC statement on monetary policy liquidity swap foreign exchange quantitative easing balance sheet inflation",
    );
    expect(keywords.length).toBeLessThanOrEqual(4);
  });
});

describe("중앙은행 직통 피드 — 실패 처리", () => {
  it("한 기관이 실패해도 나머지 기관 항목은 그대로 싣는다", async () => {
    const payload = await load({ fail: ["federalreserve.gov"] });
    expect(payload.ok).toBe(true);
    expect(payload.items.some((item) => item.bank === "FED")).toBe(false);
    expect(payload.items.some((item) => item.bank === "ECB")).toBe(true);
    expect(payload.items.some((item) => item.bank === "BOJ")).toBe(true);
    const fedSource = payload.sources.find((source) => source.bank === "FED");
    expect(fedSource).toMatchObject({ ok: false, count: 0 });
    expect(fedSource!.error).toBeTruthy();
    expect(payload.sources.find((source) => source.bank === "ECB")).toMatchObject({ ok: true });
  });

  it("Fed 통화정책 피드가 죽어도 전체 피드에서 통화정책 항목을 건진다", async () => {
    const payload = await load({ fail: ["press_monetary.xml"] });
    expect(payload.ok).toBe(true);
    const fedSource = payload.sources.find((source) => source.bank === "FED");
    expect(fedSource).toMatchObject({ ok: true });
    expect(payload.items.some((item) => item.title === "Federal Reserve issues FOMC statement")).toBe(true);
    expect(payload.items.some((item) => /enforcement action/i.test(item.title))).toBe(false);
  });

  it("전부 실패하면 ok:false와 빈 배열이다 — 발표를 지어내지 않는다", async () => {
    const payload = await load({ fail: ["federalreserve.gov", "ecb.europa.eu", "boj.or.jp"] });
    expect(payload.ok).toBe(false);
    expect(payload.items).toEqual([]);
    expect(payload.sources).toHaveLength(3);
    expect(payload.sources.every((source) => !source.ok && source.count === 0)).toBe(true);
    expect(Number.isFinite(Date.parse(payload.fetchedAt))).toBe(true);
  });

  it("피드가 빈 XML이거나 RSS가 아니면 실패로 본다", async () => {
    const empty = await load({
      bodies: { [FED_MONETARY]: EMPTY_XML, [FED_ALL]: EMPTY_XML, [ECB_FEED]: EMPTY_XML, [BOJ_FEED]: EMPTY_XML },
    });
    expect(empty.ok).toBe(false);
    expect(empty.items).toEqual([]);

    const html = await load({
      bodies: {
        [FED_MONETARY]: "<html><body>blocked</body></html>",
        [FED_ALL]: "<html><body>blocked</body></html>",
        [ECB_FEED]: "<html><body>blocked</body></html>",
        [BOJ_FEED]: "<html><body>blocked</body></html>",
      },
    });
    expect(html.ok).toBe(false);
    expect(html.items).toEqual([]);
  });

  it("피드 응답이 404면 그 기관은 실패로 센다", async () => {
    const fetchMock = stubFetch();
    const payload = await loadCentralBankFeed({
      fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) === BOJ_FEED) return new Response("not found", { status: 404 });
        return (fetchMock as unknown as typeof fetch)(input, init);
      }) as typeof fetch,
    });
    expect(payload.sources.find((source) => source.bank === "BOJ")).toMatchObject({ ok: false, count: 0 });
    expect(payload.items.some((item) => item.bank === "BOJ")).toBe(false);
    expect(payload.items.some((item) => item.bank === "ECB")).toBe(true);
  });
});
