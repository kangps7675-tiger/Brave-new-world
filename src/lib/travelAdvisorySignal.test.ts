import { describe, expect, it, vi } from "vitest";
import {
  TRAVEL_ADVISORY_FRESHNESS_WINDOW_MS,
  TRAVEL_ADVISORY_SOURCES,
  buildTravelAdvisoryPayload,
  classifyKrMofaNotice,
  classifyUkFcdoAdvice,
  classifyUsStateAdvisory,
  fetchTravelAdvisoryFeeds,
  isAllowedAdvisoryUrl,
  parseAdvisoryDate,
  parseKrMofaTravelNotices,
  parseUkFcdoTravelAdvice,
  parseUsStateTravelAdvisories,
  resolveActiveTravelAdvisories,
  resolveAdvisoryLink,
  sanitizeAdvisoryText,
  travelAdvisoryExpiryMs,
  unavailableTravelAdvisories,
  type TravelAdvisoryItem,
} from "./travelAdvisorySignal";

/**
 * 여행경보 공개 피드 파서·분류기.
 *  - 실제 피드 모양(RSS 2.0 CDATA · Atom xhtml · 외교부 HTML 목록 행)을 그대로 잘라 넣는다.
 *  - 분류는 키워드 규칙 — 철수·대피 / Level 4 / Level 3 만 급상향, 해제·연장·2단계는 아니다.
 *  - 「medical evacuation」 같은 보험 안내를 철수 권고로 잘못 잡지 않는다.
 *  - 공식 호스트가 아닌 URL·깨진 HTML·없는 날짜는 지어내지 않는다.
 */

function usRss(items: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>test</title>${items.join("")}</channel></rss>`;
}

function usItem(title: string, pubDate: string, description: string, link = "https://travel.state.gov/content/tsg_aem/us/en/home/international-travel/travel-advisories/destination.are.html"): string {
  return `<item><title>${title}</title><link>${link}</link><pubDate>${pubDate}</pubDate><description><![CDATA[${description}]]></description></item>`;
}

const US_LEVEL3 = usItem(
  "United Arab Emirates - Level 3: Reconsider Travel",
  "Mon, 21 Dec 2026",
  "Reconsider travel<p>to the <b>United Arab Emirates</b> due to <b>terrorism </b>and <b>armed conflict</b>.</p>",
);

const US_LEVEL4_EVAC = usItem(
  "Afghanistan - Level 4: Do Not Travel",
  "Tue, 24 Nov 2026",
  "Do not travel to Afghanistan for any reason. We urge U.S. citizens in Afghanistan to leave immediately. The U.S. Embassy in Kabul suspended operations in 2021.",
);

const US_LEVEL2_MEDEVAC = usItem(
  "Kenya - Level 3: Reconsider Travel",
  "Mon, 19 Oct 2026",
  "Reconsider travel to Kenya due to health. Many health issues may require medical evacuation at your own expense. We strongly recommend supplemental insurance to cover medical evacuation.",
);

const UK_ATOM = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>https://www.gov.uk/foreign-travel-advice/colombia#2026-12-18T16:59:31+00:00</id>
    <updated>2026-12-18T16:59:31+00:00</updated>
    <link rel="alternate" type="text/html" href="https://www.gov.uk/foreign-travel-advice/colombia"/>
    <title>Colombia</title>
    <summary type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><p>FCDO now advises against all travel to the Catatumbo region of Norte de Santander Department and against all but essential travel to the southern part of Cesar Department. FCDO continues to advise against all travel to other parts.</p></div></summary>
  </entry>
  <entry>
    <id>https://www.gov.uk/foreign-travel-advice/mozambique#2026-12-24T12:59:53+00:00</id>
    <updated>2026-12-24T12:59:53+00:00</updated>
    <link rel="alternate" type="text/html" href="https://www.gov.uk/foreign-travel-advice/mozambique"/>
    <title>Mozambique</title>
    <summary type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><p>FCDO now advises against all but essential travel to the district of Nipepe in Niassa Province. FCDO continues to advise against all and all but essential travel to other parts of Mozambique.</p></div></summary>
  </entry>
  <entry>
    <id>https://www.gov.uk/foreign-travel-advice/kenya#2026-12-24T13:52:22+00:00</id>
    <updated>2026-12-24T13:52:22+00:00</updated>
    <link rel="alternate" type="text/html" href="https://www.gov.uk/foreign-travel-advice/kenya"/>
    <title>Kenya</title>
    <summary type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><p>New information about Ebola screening.</p></div></summary>
  </entry>
</feed>`;

function krRow(
  id: string,
  date: string,
  country: string,
  title: string,
  tag = "안내",
): string {
  return `<tr><td class="pc-only">502</td><td class="pc-only">${country}</td><td class="tlt"><span class="box-tag-02 mo-only">${country}</span><a href="/bbs/travelAlertAjmt/${id}/detail" class="btn title"><span class="box-tag-01" style="min-width: 45px;">${tag}</span>${title}</a></td><td class="pc-only">2992</td><td> ${date}</td></tr>`;
}

const KR_LIST = `<html><body><table><tbody>
${krRow("ATC0000000048708", "2026-12-22", "부르키나파소", "2026년도 하반기 여행경보 정기 조정")}
${krRow("ATC0000000048694", "2026-12-02", "엘살바도르", "엘살바도르, 멕시코 등 12개국 특별여행주의보 연장 또는 해제")}
${krRow("ATC0000000048684", "2026-11-17", "인도네시아", "인도네시아 중부칼리만탄주 특별여행주의보 해제")}
${krRow("ATC0000000048682", "2026-11-10", "알바니아", "알바니아 전역에 여행경보 2단계(여행자제) 발령")}
${krRow("ATC0000000048671", "2026-10-23", "인도네시아", "인도네시아 중부칼리만탄주 특별여행주의보 발령")}
${krRow("ATC0000000048657", "2026-10-11", "사우디아라비아", "사우디아라비아 여행경보 상향 조정(3단계 출국권고)")}
${krRow("ATC0000000048631", "2026-08-31", "파키스탄", "파키스탄 발루치스탄 주 여행금지 발령")}
${krRow("ATC0000000048576", "2026-07-09", "소말리아", "2026 상반기 여행경보 정기 조정(여행금지 국가 및 지역 지정 기간 연장)")}
</tbody></table></body></html>`;

describe("SSRF·URL 가드", () => {
  it("공식 호스트의 https 주소만 허용한다", () => {
    expect(isAllowedAdvisoryUrl("https://travel.state.gov/_res/rss/TAsTWs.xml")).toBe(true);
    expect(isAllowedAdvisoryUrl("https://www.gov.uk/foreign-travel-advice.atom")).toBe(true);
    expect(isAllowedAdvisoryUrl("https://www.0404.go.kr/bbs/travelAlertAjmt/list")).toBe(true);
  });

  it("http·사설 IP·다른 호스트·계정·포트가 붙은 주소를 거부한다", () => {
    expect(isAllowedAdvisoryUrl("http://travel.state.gov/_res/rss/TAsTWs.xml")).toBe(false);
    expect(isAllowedAdvisoryUrl("https://127.0.0.1/latest/meta-data")).toBe(false);
    expect(isAllowedAdvisoryUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isAllowedAdvisoryUrl("https://evil.example/travel.state.gov")).toBe(false);
    expect(isAllowedAdvisoryUrl("https://user:pass@travel.state.gov/x")).toBe(false);
    expect(isAllowedAdvisoryUrl("https://travel.state.gov:8443/x")).toBe(false);
    expect(isAllowedAdvisoryUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedAdvisoryUrl("")).toBe(false);
  });

  it("원문 링크는 공식 호스트일 때만 돌려주고 상대 경로는 피드 주소 기준으로 푼다", () => {
    expect(resolveAdvisoryLink("/bbs/travelAlertAjmt/ATC1/detail", "https://www.0404.go.kr/bbs/travelAlertAjmt/list")).toBe(
      "https://www.0404.go.kr/bbs/travelAlertAjmt/ATC1/detail",
    );
    expect(resolveAdvisoryLink("https://example.com/news", "https://www.gov.uk/x")).toBeNull();
    expect(resolveAdvisoryLink("javascript:alert(1)")).toBeNull();
    expect(resolveAdvisoryLink(null)).toBeNull();
  });

  it("살아 있는 공식 피드 3곳만 등록돼 있다", () => {
    expect(TRAVEL_ADVISORY_SOURCES.map((s) => s.url)).toEqual([
      "https://travel.state.gov/_res/rss/TAsTWs.xml",
      "https://www.gov.uk/foreign-travel-advice.atom",
      "https://www.0404.go.kr/bbs/travelAlertAjmt/list",
    ]);
  });
});

describe("텍스트 정제 가드", () => {
  it("script/style 블록과 태그·제어문자를 걷어 내고 공백을 정리한다", () => {
    const raw = `<p>Reconsider travel</p><script>alert(1)</script><style>p{color:red}</style><b>UAE</b> &amp; region\u0007`;
    expect(sanitizeAdvisoryText(raw)).toBe("Reconsider travel UAE & region");
  });

  it("길이 상한을 넘으면 자른다", () => {
    const out = sanitizeAdvisoryText("a".repeat(100), 20);
    expect(out.length).toBe(20);
    expect(out.endsWith("…")).toBe(true);
  });

  it("빈 값은 빈 문자열", () => {
    expect(sanitizeAdvisoryText(null)).toBe("");
    expect(sanitizeAdvisoryText(undefined)).toBe("");
  });
});

describe("날짜 해석", () => {
  it("미 국무부 「Mon, 21 Dec 2026」은 날짜만(UTC 00:00)으로 읽는다", () => {
    const d = parseAdvisoryDate("Mon, 21 Dec 2026");
    expect(d).toEqual({ ms: Date.UTC(2026, 11, 21), iso: "2026-12-21T00:00:00.000Z", precision: "date" });
  });

  it("ISO 시각은 시각까지, YYYY-MM-DD는 날짜만, 해석 불가는 null", () => {
    expect(parseAdvisoryDate("2026-12-24T13:52:22+00:00")?.precision).toBe("datetime");
    expect(parseAdvisoryDate("2026-12-24T13:52:22+00:00")?.iso).toBe("2026-12-24T13:52:22.000Z");
    expect(parseAdvisoryDate("2026-12-22")).toEqual({
      ms: Date.UTC(2026, 11, 22),
      iso: "2026-12-22T00:00:00.000Z",
      precision: "date",
    });
    expect(parseAdvisoryDate("언젠가")).toBeNull();
    expect(parseAdvisoryDate("")).toBeNull();
  });
});

describe("미 국무부 RSS 파서", () => {
  it("제목의 Level 로 국가·레벨을 뽑고 Level 3/4 를 급상향으로 분류한다", () => {
    const items = parseUsStateTravelAdvisories(usRss([US_LEVEL3, US_LEVEL4_EVAC, US_LEVEL2_MEDEVAC]));
    expect(items).toHaveLength(3);

    const [uae, afg, kenya] = items;
    expect(uae!.country).toBe("United Arab Emirates");
    expect(uae!.level).toBe(3);
    expect(uae!.severity).toBe("level_3_elevated");
    expect(uae!.escalated).toBe(true);
    expect(uae!.urgent).toBe(false);
    expect(uae!.levelLabelKo).toBe("Level 3 · 여행 재고");
    expect(uae!.matchedTerms).toContain("Level 3: Reconsider Travel");
    expect(uae!.url).toBe(
      "https://travel.state.gov/content/tsg_aem/us/en/home/international-travel/travel-advisories/destination.are.html",
    );
    expect(uae!.publishedAt).toBe("2026-12-21T00:00:00.000Z");
    expect(uae!.publishedPrecision).toBe("date");
    expect(uae!.summary).not.toContain("<");

    // Level 4 + 본문에 「leave immediately」 → 철수·대피가 최우선
    expect(afg!.level).toBe(4);
    expect(afg!.severity).toBe("evacuation_or_departure");
    expect(afg!.urgent).toBe(true);
    expect(afg!.matchedTerms).toContain("leave immediately");

    // Level 3 + 「medical evacuation」 보험 안내 → 철수 권고로 잡지 않는다
    expect(kenya!.severity).toBe("level_3_elevated");
    expect(kenya!.matchedTerms).not.toContain("evacuate");
  });

  it("item 이 없으면 빈 배열 — 지어내지 않는다", () => {
    expect(parseUsStateTravelAdvisories(usRss([]))).toEqual([]);
    expect(parseUsStateTravelAdvisories("")).toEqual([]);
  });

  it("공식 호스트가 아닌 링크는 null 로 둔다", () => {
    const [item] = parseUsStateTravelAdvisories(
      usRss([usItem("Testland - Level 4: Do Not Travel", "Mon, 21 Dec 2026", "Do not travel.", "https://evil.example/x")]),
    );
    expect(item!.url).toBeNull();
    expect(item!.severity).toBe("level_4_do_not_travel");
    expect(item!.urgent).toBe(true);
  });
});

describe("영국 FCDO Atom 파서", () => {
  it("「now advises against all travel」을 Level 4, 「all but essential」을 Level 3 로 본다", () => {
    const items = parseUkFcdoTravelAdvice(UK_ATOM);
    expect(items).toHaveLength(3);
    const byCountry = new Map(items.map((i) => [i.country, i]));

    const colombia = byCountry.get("Colombia")!;
    expect(colombia.severity).toBe("level_4_do_not_travel");
    expect(colombia.level).toBe(4);
    expect(colombia.urgent).toBe(true);
    expect(colombia.matchedTerms).toContain("advises against all travel");
    expect(colombia.publishedPrecision).toBe("datetime");
    expect(colombia.url).toBe("https://www.gov.uk/foreign-travel-advice/colombia");

    // 「continues to advise against all travel…」가 뒤에 있어도 「now advises all but essential」 절만 본다
    const mozambique = byCountry.get("Mozambique")!;
    expect(mozambique.severity).toBe("level_3_elevated");
    expect(mozambique.matchedTerms).toContain("advises against all but essential travel");

    const kenya = byCountry.get("Kenya")!;
    expect(kenya.severity).toBe("advisory");
    expect(kenya.escalated).toBe(false);
  });

  it("「no longer advises」는 완화·해제로 본다", () => {
    expect(classifyUkFcdoAdvice("FCDO no longer advises against all travel to the region.").severity).toBe("downgrade");
  });

  it("FCDO 요약에 철수 문구가 있으면 철수·대피로 본다", () => {
    const c = classifyUkFcdoAdvice("British nationals should leave immediately. The FCDO has authorised departure of staff.");
    expect(c.severity).toBe("evacuation_or_departure");
    expect(c.matchedTerms).toContain("leave immediately");
    expect(c.matchedTerms).toContain("authorized departure");
  });
});

describe("외교부 목록 파서·분류기", () => {
  it("목록 행에서 국가·제목·등록일·링크를 뽑는다 (「안내」 태그 글자는 제목에서 뺀다)", () => {
    const items = parseKrMofaTravelNotices(KR_LIST);
    expect(items).toHaveLength(8);
    expect(items[0]!.id).toBe("kr-mofa:ATC0000000048708");
    expect(items[0]!.title).toBe("2026년도 하반기 여행경보 정기 조정");
    expect(items[0]!.country).toBe("부르키나파소");
    expect(items[0]!.publishedAt).toBe("2026-12-22T00:00:00.000Z");
    expect(items[0]!.url).toBe("https://www.0404.go.kr/bbs/travelAlertAjmt/ATC0000000048708/detail");
  });

  it("분류: 특별여행주의보 발령·3단계 상향·여행금지 발령만 급상향", () => {
    const byId = new Map(parseKrMofaTravelNotices(KR_LIST).map((i) => [i.id, i]));
    // 정기 조정(제목만으론 방향 모름) · 연장 또는 해제 · 해제 · 2단계 발령 · 연장 → 급상향 아님
    expect(byId.get("kr-mofa:ATC0000000048708")!.severity).toBe("advisory");
    expect(byId.get("kr-mofa:ATC0000000048694")!.severity).toBe("advisory");
    expect(byId.get("kr-mofa:ATC0000000048684")!.severity).toBe("downgrade");
    expect(byId.get("kr-mofa:ATC0000000048682")!.severity).toBe("advisory");
    expect(byId.get("kr-mofa:ATC0000000048576")!.severity).toBe("advisory");

    const special = byId.get("kr-mofa:ATC0000000048671")!;
    expect(special.severity).toBe("level_3_elevated");
    expect(special.escalated).toBe(true);
    expect(special.matchedTerms).toContain("특별여행주의보");

    const saudi = byId.get("kr-mofa:ATC0000000048657")!;
    expect(saudi.severity).toBe("level_3_elevated");
    expect(saudi.level).toBe(3);
    expect(saudi.levelLabelKo).toBe("3단계 출국권고");

    const pakistan = byId.get("kr-mofa:ATC0000000048631")!;
    expect(pakistan.severity).toBe("level_4_do_not_travel");
    expect(pakistan.level).toBe(4);
    expect(pakistan.urgent).toBe(true);
  });

  it("철수 권고·4단계·여행금지 단독 문구도 분류한다", () => {
    expect(classifyKrMofaNotice("예멘 전역 철수 권고 발령").severity).toBe("evacuation_or_departure");
    expect(classifyKrMofaNotice("리비아 여행경보 4단계(여행금지) 발령").severity).toBe("level_4_do_not_travel");
    expect(classifyKrMofaNotice("이란 여행경보 3단계 상향").severity).toBe("level_3_elevated");
    expect(classifyKrMofaNotice("태국 여행경보 하향 조정").severity).toBe("downgrade");
    expect(classifyKrMofaNotice("어느 나라 여행경보 정기 조정").severity).toBe("advisory");
  });
});

describe("분류 경계 — 철수 문구 오탐 방지", () => {
  it("「medical evacuation insurance」는 철수 권고가 아니다", () => {
    const c = classifyUsStateAdvisory(
      "Nigeria - Level 3: Reconsider Travel",
      "We strongly recommend getting traveler's insurance, including medical evacuation insurance.",
    );
    expect(c.severity).toBe("level_3_elevated");
  });

  it("「ordered departure」「authorized departure」는 Level 2 여도 철수·대피로 올린다", () => {
    const c = classifyUsStateAdvisory("Trinidad - Level 2: Exercise Increased Caution", "Ordered departure for embassy families.");
    expect(c.severity).toBe("evacuation_or_departure");
    expect(c.matchedTerms).toContain("ordered departure");
  });
});

describe("페치 — 부분 실패를 정직하게 적는다", () => {
  it("한 소스가 500 이어도 나머지 소스를 살리고 실패를 statuses 에 적는다", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("travel.state.gov")) return new Response(usRss([US_LEVEL3]), { status: 200 });
      if (url.includes("gov.uk")) return new Response("nope", { status: 503 });
      return new Response(KR_LIST, { status: 200 });
    }) as unknown as typeof fetch;

    const result = await fetchTravelAdvisoryFeeds({ fetchImpl, now: Date.UTC(2026, 11, 26) });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    // 모든 요청은 허용 목록의 https 주소다
    for (const call of (fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls) {
      expect(isAllowedAdvisoryUrl(String(call[0]))).toBe(true);
    }
    expect(result.statuses.find((s) => s.id === "us-state")).toMatchObject({ ok: true, parsed: 1, escalated: 1 });
    expect(result.statuses.find((s) => s.id === "uk-fcdo")).toMatchObject({ ok: false, parsed: 0, error: "http_503" });
    expect(result.statuses.find((s) => s.id === "kr-mofa")).toMatchObject({ ok: true, parsed: 8, escalated: 3 });
    expect(result.unavailableSources).toEqual(["uk-fcdo"]);
    expect(result.items.length).toBe(9);
  });

  it("타임아웃·네트워크 오류도 소스별 error 로 남는다", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("socket hang up");
    }) as unknown as typeof fetch;
    const result = await fetchTravelAdvisoryFeeds({ fetchImpl, now: Date.UTC(2026, 11, 26) });
    expect(result.items).toEqual([]);
    expect(result.statuses.every((s) => !s.ok && s.error === "socket hang up")).toBe(true);
    expect(result.unavailableSources).toEqual(["us-state", "uk-fcdo", "kr-mofa"]);
  });
});

describe("응답 모델", () => {
  const feeds = {
    items: parseUsStateTravelAdvisories(
      usRss([
        US_LEVEL3,
        usItem(
          "Trinidad and Tobago - Level 2: Exercise Increased Caution",
          "Fri, 18 Dec 2026",
          "Exercise increased caution.",
        ),
      ]),
    ),
    statuses: TRAVEL_ADVISORY_SOURCES.map((def) => ({
      id: def.id,
      nameKo: def.nameKo,
      nameEn: def.nameEn,
      url: def.url,
      ok: true,
      parsed: 1,
      escalated: 1,
      error: null,
    })),
    unavailableSources: [] as const,
  };

  it("급상향만 최신순으로 싣고 급상향 0건이면 빈 배열·0건이다", () => {
    const payload = buildTravelAdvisoryPayload(
      { ...feeds, unavailableSources: [] },
      Date.UTC(2026, 11, 26),
    );
    expect(payload.ok).toBe(true);
    expect(payload.status).toBe("live");
    expect(payload.items).toHaveLength(1);
    expect(payload.items[0]!.country).toBe("United Arab Emirates");
    expect(payload.counts.parsed).toBe(2);
    expect(payload.counts.escalated).toBe(1);
    expect(payload.counts.bySeverity.level_3_elevated).toBe(1);
    expect(payload.counts.bySeverity.advisory).toBe(1);

    const empty = buildTravelAdvisoryPayload(
      { items: [], statuses: feeds.statuses, unavailableSources: [] },
      Date.UTC(2026, 11, 26),
    );
    expect(empty.ok).toBe(true);
    expect(empty.items).toEqual([]);
    expect(empty.counts.escalated).toBe(0);
  });

  it("소스가 전부 실패하면 unavailable · ok:false · items 빈 배열", () => {
    const payload = buildTravelAdvisoryPayload(
      {
        items: [],
        statuses: feeds.statuses.map((s) => ({ ...s, ok: false, parsed: 0, escalated: 0, error: "timeout" })),
        unavailableSources: ["us-state", "uk-fcdo", "kr-mofa"],
      },
      Date.UTC(2026, 11, 26),
    );
    expect(payload.ok).toBe(false);
    expect(payload.status).toBe("unavailable");
    expect(payload.items).toEqual([]);
  });

  it("unavailableTravelAdvisories — 503 본문 모양", () => {
    const payload = unavailableTravelAdvisories(Date.UTC(2026, 11, 26));
    expect(payload.ok).toBe(false);
    expect(payload.status).toBe("unavailable");
    expect(payload.items).toEqual([]);
    expect(payload.sources.every((s) => !s.ok)).toBe(true);
    expect(payload.counts.bySeverity.evacuation_or_departure).toBe(0);
  });
});

describe("활성·최신 규칙 — resolveActiveTravelAdvisories", () => {
  const NOW = Date.UTC(2026, 11, 26, 12, 0);
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const daysBefore = (days: number) => NOW - days * DAY;

  function advisory(over: Partial<TravelAdvisoryItem> = {}, publishedAtMs: number | null = daysBefore(1)): TravelAdvisoryItem {
    return {
      id: "us-state:haiti",
      source: "us-state",
      agencyKo: "미국 국무부",
      agencyEn: "U.S. Department of State",
      country: "Haiti",
      title: "Haiti - Level 4: Do Not Travel",
      summary: "Do not travel to Haiti.",
      url: null,
      publishedAt: publishedAtMs == null ? null : new Date(publishedAtMs).toISOString(),
      publishedAtMs,
      publishedPrecision: "date",
      level: 4,
      levelLabelKo: "Level 4 · 여행 금지",
      levelLabelEn: "Level 4 · Do not travel",
      severity: "level_4_do_not_travel",
      escalated: true,
      urgent: true,
      matchedTerms: ["Level 4: Do Not Travel"],
      ...over,
    };
  }

  const okStatuses = TRAVEL_ADVISORY_SOURCES.map((def) => ({
    id: def.id,
    nameKo: def.nameKo,
    nameEn: def.nameEn,
    url: def.url,
    ok: true,
    parsed: 1,
    escalated: 1,
    error: null,
  }));

  it("신선한 최신 긴급 경보는 그대로 남는다", () => {
    const fresh = advisory({ id: "us-state:haiti" }, daysBefore(2));
    expect(resolveActiveTravelAdvisories([fresh], NOW).map((i) => i.id)).toEqual(["us-state:haiti"]);
  });

  it("오래된 경보는 내린다 — 7일 창을 넘기면 빼고, 경계는 지킨다", () => {
    expect(TRAVEL_ADVISORY_FRESHNESS_WINDOW_MS).toBe(7 * DAY);
    const freshL3 = advisory(
      { id: "us-state:uae", country: "United Arab Emirates", level: 3, severity: "level_3_elevated", urgent: false },
      NOW - 6 * DAY,
    );
    const staleL4 = advisory({ id: "us-state:haiti" }, NOW - 8 * DAY);
    expect(resolveActiveTravelAdvisories([freshL3, staleL4], NOW).map((i) => i.id)).toEqual(["us-state:uae"]);

    const edgeIn = advisory({ id: "us-state:edge-in", country: "Edge In" }, NOW - TRAVEL_ADVISORY_FRESHNESS_WINDOW_MS);
    const edgeOut = advisory(
      { id: "us-state:edge-out", country: "Edge Out" },
      NOW - TRAVEL_ADVISORY_FRESHNESS_WINDOW_MS - 1,
    );
    expect(resolveActiveTravelAdvisories([edgeIn, edgeOut], NOW).map((i) => i.id)).toEqual(["us-state:edge-in"]);
  });

  it("만료 시각(validUntil·expiresAt)이 지난 경보는 발령이 최근이어도 내린다", () => {
    const expired = advisory(
      { id: "us-state:expired", country: "Expired", validUntil: new Date(NOW - HOUR).toISOString() },
      daysBefore(1),
    );
    const expiresAtNow = advisory(
      { id: "us-state:expires", country: "Expires", expiresAt: new Date(NOW).toISOString() },
      daysBefore(1),
    );
    const stillValid = advisory(
      { id: "us-state:valid", country: "Still Valid", validUntil: new Date(NOW + HOUR).toISOString() },
      daysBefore(1),
    );
    expect(resolveActiveTravelAdvisories([expired, expiresAtNow, stillValid], NOW).map((i) => i.id)).toEqual([
      "us-state:valid",
    ]);
    expect(travelAdvisoryExpiryMs(expired)).toBe(NOW - HOUR);
    expect(travelAdvisoryExpiryMs(advisory())).toBeNull();
  });

  it("같은 국가의 최신 기록이 하향(Level 3)이면 예전 Level 4 는 사라진다", () => {
    const oldL4 = advisory({ id: "us-state:colombia", country: "Colombia" }, daysBefore(3));
    const newL3 = advisory(
      {
        id: "us-state:colombia",
        country: "Colombia",
        title: "Colombia - Level 3: Reconsider Travel",
        level: 3,
        levelLabelKo: "Level 3 · 여행 재고",
        levelLabelEn: "Level 3 · Reconsider travel",
        severity: "level_3_elevated",
        urgent: false,
        matchedTerms: ["Level 3: Reconsider Travel"],
      },
      daysBefore(1),
    );
    const active = resolveActiveTravelAdvisories([oldL4, newL3], NOW);
    expect(active).toHaveLength(1);
    expect(active[0]!.severity).toBe("level_3_elevated");
    expect(active[0]!.urgent).toBe(false);
  });

  it("같은 국가의 최신 기록이 해제(downgrade)면 활성 목록에서도 빠진다", () => {
    const oldL4 = advisory({ id: "kr-mofa:ATC1", source: "kr-mofa", country: "인도네시아" }, daysBefore(3));
    const lifted = advisory(
      {
        id: "kr-mofa:ATC2",
        source: "kr-mofa",
        country: "인도네시아",
        level: null,
        severity: "downgrade",
        escalated: false,
        urgent: false,
        matchedTerms: ["해제"],
      },
      daysBefore(1),
    );
    expect(resolveActiveTravelAdvisories([oldL4, lifted], NOW).filter((i) => i.escalated)).toEqual([]);
  });

  it("같은 국가·기관에 긴급이 여러 건이면 가장 최신 1건만 남는다", () => {
    const older = advisory({ id: "us-state:lebanon", country: "Lebanon" }, daysBefore(3));
    const newer = advisory(
      {
        id: "us-state:lebanon",
        country: "Lebanon",
        severity: "evacuation_or_departure",
        matchedTerms: ["ordered departure"],
      },
      daysBefore(1),
    );
    const active = resolveActiveTravelAdvisories([older, newer], NOW);
    expect(active).toHaveLength(1);
    expect(active[0]!.severity).toBe("evacuation_or_departure");
  });

  it("기관이 다르면 같은 국가라도 따로 센다", () => {
    const us = advisory({ id: "us-state:haiti", source: "us-state", country: "Haiti" }, daysBefore(2));
    const uk = advisory(
      {
        id: "uk-fcdo:haiti",
        source: "uk-fcdo",
        agencyKo: "영국 외무·연방·개발부(FCDO)",
        agencyEn: "UK Foreign, Commonwealth & Development Office",
        country: "Haiti",
      },
      daysBefore(1),
    );
    expect(resolveActiveTravelAdvisories([us, uk], NOW).map((i) => i.id)).toEqual(["uk-fcdo:haiti", "us-state:haiti"]);
  });

  it("발령 시각이 없거나 24시간 넘게 미래인 기록은 내린다", () => {
    const noDate = advisory({ id: "us-state:nodate", country: "No Date" }, null);
    const farFuture = advisory({ id: "us-state:future", country: "Future" }, NOW + 48 * HOUR);
    const slightFuture = advisory({ id: "us-state:skew", country: "Skew" }, NOW + 2 * HOUR);
    expect(resolveActiveTravelAdvisories([noDate, farFuture, slightFuture], NOW).map((i) => i.id)).toEqual([
      "us-state:skew",
    ]);
  });

  it("같은 시각이면 덜 급한 쪽(해제)을 남긴다", () => {
    const issued = advisory({ id: "kr-mofa:ATC9", source: "kr-mofa", country: "태국" }, daysBefore(1));
    const lifted = advisory(
      {
        id: "kr-mofa:ATC10",
        source: "kr-mofa",
        country: "태국",
        level: null,
        severity: "downgrade",
        escalated: false,
        urgent: false,
      },
      daysBefore(1),
    );
    expect(resolveActiveTravelAdvisories([issued, lifted], NOW).filter((i) => i.escalated)).toEqual([]);
  });

  it("buildTravelAdvisoryPayload 는 활성 긴급만 싣는다", () => {
    const items = [
      advisory({ id: "us-state:stale", country: "Stale" }, daysBefore(30)),
      advisory({ id: "us-state:downgraded", country: "Downgraded" }, daysBefore(3)),
      advisory(
        {
          id: "us-state:downgraded",
          country: "Downgraded",
          level: 3,
          levelLabelKo: "Level 3 · 여행 재고",
          levelLabelEn: "Level 3 · Reconsider travel",
          severity: "level_3_elevated",
          urgent: false,
        },
        daysBefore(1),
      ),
      advisory({ id: "kr-mofa:lifted-old", source: "kr-mofa", country: "인도네시아" }, daysBefore(3)),
      advisory(
        {
          id: "kr-mofa:lifted-new",
          source: "kr-mofa",
          country: "인도네시아",
          level: null,
          severity: "downgrade",
          escalated: false,
          urgent: false,
        },
        daysBefore(1),
      ),
      advisory({ id: "us-state:fresh", country: "Fresh" }, daysBefore(1)),
    ];
    const payload = buildTravelAdvisoryPayload({ items, statuses: okStatuses, unavailableSources: [] }, NOW);
    expect(payload.items.map((i) => i.id)).toEqual(["us-state:fresh", "us-state:downgraded"]);
    expect(payload.counts.escalated).toBe(2);
    expect(payload.counts.parsed).toBe(6);
  });

  it("활성 급상향이 0건이면 items 는 빈 배열이다", () => {
    const items = [
      advisory({ id: "us-state:stale", country: "Stale" }, daysBefore(30)),
      advisory({ id: "us-state:expired", country: "Expired", validUntil: new Date(NOW - HOUR).toISOString() }),
    ];
    const payload = buildTravelAdvisoryPayload({ items, statuses: okStatuses, unavailableSources: [] }, NOW);
    expect(payload.ok).toBe(true);
    expect(payload.items).toEqual([]);
    expect(payload.counts.escalated).toBe(0);
  });

  it("외교부 목록 예시 — 해제된 인도네시아·오래된 파키스탄은 지금 활성 급상향이 아니다", () => {
    const items = parseKrMofaTravelNotices(KR_LIST);
    // 원시 분류로는 급상향 3건(인도네시아 발령 · 사우디 상향 · 파키스탄 여행금지)이지만
    expect(items.filter((i) => i.escalated)).toHaveLength(3);
    // 지금 시점에는 인도네시아는 해제됐고(11-17), 나머지는 모두 7일 창을 넘겼다
    expect(resolveActiveTravelAdvisories(items, NOW).filter((i) => i.escalated)).toEqual([]);
  });
});
