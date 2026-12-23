import { afterEach, describe, expect, it, vi } from "vitest";
import {
  classifyOfficialImportance,
  detectCountries,
  filterOfficialRecords,
  loadOfficialRecords,
  matchOfficialRecordsForEvent,
  officialEventFromStackItem,
  parseDodRss,
  parseFederalRegisterDocuments,
  parseOfacDetailBody,
  parseOfacEntries,
  parseOfacRecentActions,
  toOfficialRecord,
  type OfficialRecord,
} from "./officialRecords";

/* ── 실제 응답 구조에서 가져온 표본 ───────────────────────────── */

const FR_RESPONSE = {
  results: [
    {
      document_number: "2026-25813",
      title: "Notice of OFAC Sanctions Action",
      publication_date: "2026-12-18",
      abstract:
        "The U.S. Department of the Treasury's Office of Foreign Assets Control (OFAC) is publishing the names of one or more persons that have been placed on OFAC's Specially Designated Nationals and Blocked Persons List (SDN List) based on OFAC's determination that one or more applicable legal criteria were satisfied. All property and interests in property subject to U.S. jurisdiction of these persons are blocked, and U.S. persons are generally prohibited from engaging in transactions with them.",
      excerpts: "On December 15, 2026, OFAC determined that the property and interests in property of persons listed below are blocked.",
      html_url: "https://www.federalregister.gov/documents/2026/12/18/2026-25813/notice-of-ofac-sanctions-action",
      agencies: [
        { name: "Treasury Department" },
        { name: "Foreign Assets Control Office" },
      ],
      type: "Notice",
    },
    {
      document_number: "2026-25816",
      title: "Safety Zone; Fireworks Display, Ohio River Mile Marker 73 to 74, Wellsburg, WV",
      publication_date: "2026-12-18",
      abstract: "The Coast Guard is establishing a temporary safety zone for a fireworks display.",
      excerpts: "",
      html_url: "https://www.federalregister.gov/documents/2026/12/18/2026-25816/safety-zone-fireworks-display-ohio-river",
      agencies: [{ name: "Homeland Security Department" }, { name: "Coast Guard" }],
      type: "Rule",
    },
    {
      document_number: "2026-25839",
      title: "Certain Non-Refillable Steel Cylinders From India: Final Results of Antidumping Duty Administrative Review; 2023-2025",
      publication_date: "2026-12-18",
      abstract: "The U.S. Department of Commerce determines that producers/exporters subject to this review made sales of subject merchandise at less than normal value.",
      excerpts: "",
      html_url: "https://www.federalregister.gov/documents/2026/12/18/2026-25839/certain-non-refillable-steel-cylinders-from-india-final-results",
      agencies: [{ name: "Commerce Department" }, { name: "International Trade Administration" }],
      type: "Notice",
    },
  ],
};

const OFAC_RECENT_HTML = `
<div class="view-content">
  <div class="margin-bottom-4 search-result views-row"><div><div class="font-sans-lg"><a href="/recent-actions/20261217" hreflang="en">Venezuela-related Designation Removal</a></div></div><div><div class="font-sans-2xs">December 17, 2026 - <a href="/recent-actions/sanctions-list-updates">Sanctions List Updates</a></div></div></div>
  <div class="margin-bottom-4 search-result views-row"><div><div class="font-sans-lg"><a href="/recent-actions/20261216" hreflang="en">Counter Narcotics Designations; Counter Narcotics and North Korea Designations Removals</a></div></div><div><div class="font-sans-2xs">December 16, 2026 - <a href="/recent-actions/sanctions-list-updates">Sanctions List Updates</a></div></div></div>
  <div class="margin-bottom-4 search-result views-row"><div><div class="font-sans-lg"><a href="/recent-actions/20261215" hreflang="en">Cyber-related Designations</a></div></div><div><div class="font-sans-2xs">December 15, 2026 - <a href="/recent-actions/sanctions-list-updates">Sanctions List Updates</a></div></div></div>
</div>`;

const OFAC_DETAIL_HTML = `
<article>
  <div class="clearfix text-formatted usa-prose field field--name-field-body field--type-text-long field--label-visually_hidden">
    <div class="field__label visually-hidden">Recent Actions Body</div>
    <div class="field__item"><h3>Specially Designated Nationals List Updates</h3><h4>The following deletions have been made to OFAC's SDN List:</h4><p>CABELLO CONTRERAS, Daniella Desiree, Venezuela; DOB 11 Apr 1996; nationality Venezuela (individual) [VENEZUELA].</p><hr><h4>Unrelated Administrative List Changes:</h4><p>None</p></div>
  </div>
</article>`;

const DOD_RSS_XML = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>News Releases - U.S. Dept. of War</title>
<item>
  <title>Joint Statement Between Secretary of War Pete Hegseth and Republic of Korea Minister of National Defense Kang Shin-chul</title>
  <link>https://www.war.gov/News/Releases/Release/Article/4679776/joint-statement-between-secretary-of-war-pete-hegseth-and-republic-of-korea-min/</link>
  <description>Joint statement from the bilateral meeting at the Pentagon.</description>
  <pubDate>Thu, 17 Dec 2026 19:18:00 GMT</pubDate>
</item>
<item>
  <title>Department of War's Office of Strategic Capital Signs Conditional Loan Commitment of up to $1.125 Billion With Atomic Industries, Inc.</title>
  <link>https://www.war.gov/News/Releases/Release/Article/4679701/strategic-capital-loan-commitment/</link>
  <description>The Office of Strategic Capital signed a conditional loan commitment to support defense production.</description>
  <pubDate>Thu, 17 Dec 2026 15:00:00 GMT</pubDate>
</item>
</channel></rss>`;

function recordFrom(over: Partial<OfficialRecord> = {}): OfficialRecord {
  const base = toOfficialRecord({
    sourceId: "ofac",
    agency: "U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)",
    docNumber: "OFAC-20261208",
    publishedAt: "2026-12-08T00:00:00.000Z",
    title: "Iran-related Designations; Counter Terrorism Designations and Designation Removal; Counter Narcotics and Russia-related Designations Removals",
    summary: "OFAC is publishing the names of persons placed on the SDN List.",
    excerpt: "The following persons have been added to the SDN List: [IRAN].",
    sourceUrl: "https://ofac.treasury.gov/recent-actions/20261208",
    category: "Sanctions List Updates",
  });
  return { ...base, ...over };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/* ── 1. 3단 중요도 분류 ───────────────────────────────────────── */

describe("공식 원문 중요도 3단 분류", () => {
  it("OFAC 제재 지정은 1등급이다", () => {
    const c = classifyOfficialImportance({
      title: "Iran-related Designations; Counter Terrorism Designations",
      summary: "OFAC is publishing the names of persons placed on the SDN List.",
      sourceId: "ofac",
      category: "Sanctions List Updates",
    });
    expect(c.importanceTier).toBe(1);
    expect(c.matchedKeywords.join(" ")).toContain("sanctions");
    expect(c.countries).toContain("IR");
  });

  it("연방관보 OFAC 제재 고시와 인도 반덤핑 관세는 1등급이다", () => {
    const ofac = classifyOfficialImportance({
      title: "Notice of OFAC Sanctions Action",
      summary: "OFAC is publishing the names of persons placed on the SDN List.",
      sourceId: "federal-register",
    });
    expect(ofac.importanceTier).toBe(1);

    const ad = classifyOfficialImportance({
      title: "Certain Non-Refillable Steel Cylinders From India: Final Results of Antidumping Duty Administrative Review",
      summary: "Commerce determines sales at less than normal value.",
      sourceId: "federal-register",
    });
    expect(ad.importanceTier).toBe(1);
    expect(ad.matchedKeywords.join(" ")).toContain("tariff");
    expect(ad.countries).toContain("IN");
  });

  it("국방부 계약·무기 조달은 1등급이다", () => {
    const c = classifyOfficialImportance({
      title: "Department of War's Office of Strategic Capital Signs Conditional Loan Commitment of up to $1.125 Billion With Atomic Industries, Inc.",
      summary: "The Office of Strategic Capital signed a conditional loan commitment to support defense production.",
      sourceId: "dod",
    });
    expect(c.importanceTier).toBe(1);
    expect(c.matchedKeywords.join(" ")).toContain("defense-contract");
  });

  it("수출통제·관세·FOMC·공역·해협 통제를 각각 1등급으로 잡는다", () => {
    const exportControl = classifyOfficialImportance({
      title: "Export Administration Regulations: Entity List Additions of Chinese Companies",
      sourceId: "federal-register",
    });
    expect(exportControl.importanceTier).toBe(1);
    expect(exportControl.countries).toContain("CN");

    const tariff = classifyOfficialImportance({
      title: "Implementation of Additional Tariffs on Imports From China",
      sourceId: "federal-register",
    });
    expect(tariff.importanceTier).toBe(1);

    const fomc = classifyOfficialImportance({
      title: "Federal Reserve issues FOMC statement",
      summary: "The Committee decided to lower the target range for the federal funds rate.",
    });
    expect(fomc.importanceTier).toBe(1);
    expect(fomc.matchedKeywords.join(" ")).toContain("monetary-policy");

    const airspace = classifyOfficialImportance({
      title: "Prohibited airspace: flight restrictions over Iran (NOTAM)",
      sourceId: "federal-register",
    });
    expect(airspace.importanceTier).toBe(1);
    expect(airspace.countries).toContain("IR");

    const maritime = classifyOfficialImportance({
      title: "Shipping restrictions announced after blockade threat at Strait of Hormuz",
    });
    expect(maritime.importanceTier).toBe(1);
  });

  it("일반 외교 성명은 2등급이다", () => {
    const c = classifyOfficialImportance({
      title: "Joint Statement Between Secretary of War Pete Hegseth and Republic of Korea Minister of National Defense Kang Shin-chul",
      summary: "Joint statement from the bilateral meeting at the Pentagon.",
      sourceId: "dod",
    });
    expect(c.importanceTier).toBe(2);
    expect(c.matchedKeywords.join(" ")).toContain("joint-statement");
    expect(c.countries).toContain("KR");
  });

  it("단순 내부 행정 공고는 3등급으로 제외한다", () => {
    const info = classifyOfficialImportance({
      title: "Agency Information Collection Activities; Proposed Collection; Comment Request",
      summary: "The Department invites public comment on an information collection.",
      sourceId: "federal-register",
    });
    expect(info.importanceTier).toBe(3);

    const safety = classifyOfficialImportance({
      title: "Safety Zone; Fireworks Display, Ohio River Mile Marker 73 to 74, Wellsburg, WV",
      sourceId: "federal-register",
    });
    expect(safety.importanceTier).toBe(3);

    const housing = classifyOfficialImportance({
      title: "DoW Releases 2027 Basic Allowance for Housing Rates",
      sourceId: "dod",
    });
    expect(housing.importanceTier).toBe(3);

    const culture = classifyOfficialImportance({
      title: "Notice of Determinations; Culturally Significant Objects Being Imported for Exhibition",
      sourceId: "federal-register",
    });
    expect(culture.importanceTier).toBe(3);
  });
});

/* ── 2. 파서 ──────────────────────────────────────────────────── */

describe("출처 응답 파서", () => {
  it("연방관보 응답에서 문서번호·기관·발췌·원문 주소를 읽는다", () => {
    const rows = parseFederalRegisterDocuments(FR_RESPONSE);
    expect(rows).toHaveLength(3);
    const ofac = rows[0]!;
    expect(ofac.docNumber).toBe("2026-25813");
    expect(ofac.agency).toBe("Treasury Department · Foreign Assets Control Office");
    expect(ofac.publishedAt).toBe("2026-12-18T00:00:00.000Z");
    expect(ofac.excerpt).toContain("On December 15, 2026, OFAC determined");
    expect(ofac.sourceUrl).toContain("federalregister.gov/documents/2026/12/18/2026-25813");
  });

  it("OFAC 최근 조치 목록과 상세 본문을 읽는다", () => {
    const entries = parseOfacRecentActions(OFAC_RECENT_HTML);
    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatchObject({
      dateSlug: "20261217",
      title: "Venezuela-related Designation Removal",
      category: "sanctions list updates",
    });
    const body = parseOfacDetailBody(OFAC_DETAIL_HTML);
    expect(body).toContain("CABELLO CONTRERAS");
    expect(body).toContain("Specially Designated Nationals List Updates");

    const details = new Map([["20261217", body]]);
    const candidates = parseOfacEntries(OFAC_RECENT_HTML, details);
    expect(candidates[0]!.docNumber).toBe("OFAC-20261217");
    expect(candidates[0]!.excerpt).toContain("CABELLO CONTRERAS");
    expect(candidates[0]!.sourceUrl).toBe("https://ofac.treasury.gov/recent-actions/20261217");
  });

  it("국방부 RSS에서 기사 번호·발행 시각·설명을 읽는다", () => {
    const rows = parseDodRss(DOD_RSS_XML, "News Release");
    expect(rows).toHaveLength(2);
    expect(rows[0]!.docNumber).toBe("DoD-4679776");
    expect(rows[0]!.publishedAt).toBe("2026-12-17T19:18:00.000Z");
    expect(rows[0]!.agency).toContain("DoD");
    expect(rows[1]!.docNumber).toBe("DoD-4679701");
  });
});

/* ── 3. 사건 매칭 ─────────────────────────────────────────────── */

describe("사건-공식 원문 매칭", () => {
  const iran = recordFrom();
  const russiaEnergy = recordFrom({
    docNumber: "OFAC-20261214",
    publishedAt: "2026-12-14T00:00:00.000Z",
    title: "Issuance of Amended Russia-related General Licenses and Frequently Asked Questions",
    summary: "OFAC amended Russia-related general licenses concerning energy payments.",
    excerpt: "Russia-related General License 8K authorizes certain energy-related transactions.",
  });
  const koreaStatement = recordFrom({
    docNumber: "DoD-4679776",
    publishedAt: "2026-12-17T19:18:00.000Z",
    sourceId: "dod",
    title: "Joint Statement Between Secretary of War Pete Hegseth and Republic of Korea Minister of National Defense",
    summary: "Joint statement from the bilateral meeting at the Pentagon.",
    excerpt: "The two sides discussed the alliance.",
  });
  const records: OfficialRecord[] = [iran, russiaEnergy, koreaStatement];

  it("국가·핵심어·시간이 맞는 1등급 문서만 고른다", () => {
    const matched = matchOfficialRecordsForEvent(
      {
        title: "US sanctions Iran's oil ministry over nuclear program",
        detail: "OFAC adds Iranian entities to the SDN List.",
        at: "2026-12-09T06:00:00.000Z",
      },
      records,
    );
    expect(matched).toHaveLength(1);
    expect(matched[0]!.docNumber).toBe("OFAC-20261208");
    expect(matched[0]!.matchReason.countryMatch).toBe(true);
    expect(matched[0]!.matchReason.keywords.length).toBeGreaterThan(0);
  });

  it("국가가 다른 문서는 낱말이 겹쳐도 맞지 않는다", () => {
    const matched = matchOfficialRecordsForEvent(
      {
        title: "China announces new tariffs on US goods",
        detail: "Beijing responds to trade measures with new duties.",
        at: "2026-12-15T00:00:00.000Z",
      },
      records,
    );
    expect(matched).toEqual([]);
  });

  it("시간 창을 벗어나거나 맞는 문서가 없으면 빈 배열이다", () => {
    expect(
      matchOfficialRecordsForEvent(
        { title: "Iran sanctions", detail: "OFAC designations of Iranian entities", at: "2026-12-25T00:00:00.000Z" },
        records,
      ),
    ).toEqual([]);
    expect(matchOfficialRecordsForEvent({ title: "Iran sanctions", at: "2026-12-08T12:00:00.000Z" }, [])).toEqual([]);
  });

  it("기본 72시간 창을 48시간으로 좁히면 그 밖의 문서는 빠진다", () => {
    const at60h = "2026-12-10T12:00:00.000Z";
    expect(
      matchOfficialRecordsForEvent(
        { title: "Iran sanctions", detail: "OFAC designations of Iranian entities", at: at60h },
        records,
        { windowHours: 48 },
      ),
    ).toEqual([]);
    expect(
      matchOfficialRecordsForEvent(
        { title: "Iran sanctions", detail: "OFAC designations of Iranian entities", at: at60h },
        records,
        { windowHours: 72 },
      ),
    ).toHaveLength(1);
  });

  it("2등급 문서는 1등급 A4 매칭에 오르지 않는다", () => {
    const matched = matchOfficialRecordsForEvent(
      {
        title: "US and South Korea hold defense talks, joint statement on alliance",
        detail: "Secretary of War and Republic of Korea minister met at the Pentagon.",
        at: "2026-12-17T20:00:00.000Z",
      },
      records,
    );
    expect(matched).toEqual([]);
  });

  it("한국어 사건 제목도 핵심어를 읽어 이란 제재 문서와 맞춘다", () => {
    const matched = matchOfficialRecordsForEvent(
      {
        title: "미국, 이란 석유부 제재",
        detail: "OFAC가 이란 관련 제재 대상을 지정했다.",
        at: "2026-12-09T06:00:00.000Z",
      },
      records,
    );
    expect(matched.map((m) => m.docNumber)).toContain("OFAC-20261208");
  });

  /* ── P0-1 회귀: US 단독 교집합·규칙 id/일반어·다른 전선 오매칭 ── */
  const AT_1218 = "2026-12-18T06:00:00.000Z";
  const russiaOfac = toOfficialRecord({
    sourceId: "federal-register",
    agency: "Treasury Department · Foreign Assets Control Office",
    docNumber: "2026-25814",
    publishedAt: "2026-12-18T00:00:00.000Z",
    title: "Russia-related Designations; Counter Terrorism Designations",
    summary:
      "The U.S. Department of the Treasury's Office of Foreign Assets Control (OFAC) is publishing the names of one or more persons that have been placed on OFAC's Specially Designated Nationals and Blocked Persons List (SDN List).",
    excerpt: "Russia-related designations of persons and entities.",
    sourceUrl: "https://www.federalregister.gov/documents/2026/12/18/2026-25814/russia-related-designations",
    category: "Notice",
  });
  const iranOfac = toOfficialRecord({
    sourceId: "ofac",
    agency: "U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)",
    docNumber: "OFAC-20261218",
    publishedAt: "2026-12-18T00:00:00.000Z",
    title: "Iran-related Designations; Counter Terrorism Designations",
    summary: "OFAC is publishing the names of persons placed on the SDN List for Iran's oil ministry.",
    excerpt: "The following persons have been added to the SDN List: [IRAN].",
    sourceUrl: "https://ofac.treasury.gov/recent-actions/20261218",
    category: "Sanctions List Updates",
  });
  const dodMissileTest = toOfficialRecord({
    sourceId: "dod",
    agency: "U.S. Department of War (DoD)",
    docNumber: "DoD-4679999",
    publishedAt: "2026-12-18T00:00:00.000Z",
    title: "Department of War Announces Missile Defense Test Success",
    summary: "The U.S. Department of War announced a successful missile defense test over the Pacific.",
    excerpt: "The test intercepted a target missile.",
    sourceUrl: "https://www.war.gov/News/Releases/Release/Article/4679999/",
    category: "News Release",
  });

  it("U.S.가 들어간 이란 제재 사건에 러시아 OFAC 문서가 붙지 않는다(US 단독 교집합 금지)", () => {
    // 두 문서 모두 요약에 "U.S. Department of the Treasury"가 있어 countries에 US가 들어간다
    expect(russiaOfac.countries).toEqual(expect.arrayContaining(["RU", "US"]));
    const matched = matchOfficialRecordsForEvent(
      {
        title: "U.S. imposes sanctions on Iran's oil ministry over nuclear program",
        detail: "OFAC adds Iranian entities to the SDN List.",
        at: AT_1218,
      },
      [russiaOfac, iranOfac],
    );
    expect(matched.map((m) => m.docNumber)).toEqual(["OFAC-20261218"]);
    expect(matched[0]!.matchScore).toBeGreaterThanOrEqual(4);
    // 규칙 id·일반어(sanctions·ofac)는 핵심어로 세지 않는다
    expect(matched[0]!.matchReason.keywords).toContain("iran");
    expect(matched[0]!.matchReason.keywords).not.toContain("sanctions");
    expect(matched[0]!.matchReason.keywords).not.toContain("ofac");
  });

  it("반대 방향(러시아 사건 ↔ 이란 제재 문서)도 US 공통만으로 붙지 않는다", () => {
    const matched = matchOfficialRecordsForEvent(
      {
        title: "U.S. imposes sanctions on Russia's oil sector over Ukraine war",
        detail: "OFAC designates Russian oil companies.",
        at: AT_1218,
      },
      [iranOfac, russiaOfac],
    );
    expect(matched.map((m) => m.docNumber)).toEqual(["2026-25814"]);
  });

  it("예멘 후티 미사일 공습에 미 국방부 미사일 방어 시험 성공 문서가 붙지 않는다", () => {
    expect(dodMissileTest.tier).toBe(1);
    const matched = matchOfficialRecordsForEvent(
      {
        title: "US strikes Iran-backed Houthi missile sites in Yemen",
        detail: "U.S. military aircraft struck Houthi missile launchers.",
        at: AT_1218,
      },
      [dodMissileTest],
    );
    expect(matched).toEqual([]);
  });

  it("맞는 문서가 많아도 점수순으로 최대 4건만 돌려준다", () => {
    const many = Array.from({ length: 6 }, (_, i) =>
      toOfficialRecord({
        sourceId: "ofac",
        agency: "U.S. Department of the Treasury · OFAC",
        docNumber: `OFAC-2026121${i}`,
        publishedAt: "2026-12-18T00:00:00.000Z",
        title: `Iran-related Designations ${i}`,
        summary: "OFAC designates persons in Iran.",
        excerpt: "[IRAN]",
        sourceUrl: `https://ofac.treasury.gov/recent-actions/2026121${i}`,
        category: "Sanctions List Updates",
      }),
    );
    const matched = matchOfficialRecordsForEvent(
      { title: "U.S. imposes sanctions on Iran's oil ministry", detail: "OFAC designates Iranian entities.", at: AT_1218 },
      many,
    );
    expect(matched).toHaveLength(4);
    for (const m of matched) expect(m.matchScore).toBeGreaterThanOrEqual(4);
  });
});

/* ── 4. 출처 실패 시 graceful fallback ───────────────────────── */

describe("출처 실패 처리", () => {
  it("한 출처가 죽어도 나머지 출처의 실제 문서만 돌려주고 3등급은 싣지 않는다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("federalregister.gov")) {
          return new Response(JSON.stringify(FR_RESPONSE), { status: 200, headers: { "content-type": "application/json" } });
        }
        if (url.includes("ofac.treasury.gov")) return new Response("nope", { status: 503 });
        throw new Error("network down");
      }),
    );
    const payload = await loadOfficialRecords();
    expect(payload.ok).toBe(true);
    expect(payload.records.every((r) => r.tier !== 3)).toBe(true);
    expect(payload.records.map((r) => r.docNumber).sort()).toEqual(["2026-25813", "2026-25839"]);
    const status = Object.fromEntries(payload.sources.map((s) => [s.id, s]));
    expect(status["federal-register"]!.ok).toBe(true);
    expect(status.ofac!.ok).toBe(false);
    expect(status.dod!.ok).toBe(false);
  });

  it("모든 출처가 실패하면 빈 목록과 ok:false를 돌려주고 가짜 문서를 만들지 않는다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    const payload = await loadOfficialRecords();
    expect(payload.ok).toBe(false);
    expect(payload.records).toEqual([]);
    expect(payload.sources.every((s) => !s.ok)).toBe(true);
  });
});

/* ── 5. 기타 도우미 ───────────────────────────────────────────── */

describe("도우미", () => {
  it("국가 이름을 ISO2로 읽고 남수단과 수단을 구분한다", () => {
    expect(detectCountries("South Sudan and Sudan")).toEqual(["SS", "SD"]);
    expect(detectCountries("No country here")).toEqual([]);
  });

  it("속보 항목에서 매칭 입력을 만든다", () => {
    const ev = officialEventFromStackItem({
      title: "미국, 이란 제재",
      titleEn: "US sanctions Iran",
      detail: null,
      detailEn: "OFAC designates Iranian entities.",
      at: 123,
      place: "Tehran",
    });
    expect(ev.at).toBe(123);
    expect(ev.title).toBe("US sanctions Iran");
    expect(ev.countries).toContain("IR");
  });

  it("tier·q 필터가 목록을 좁힌다", () => {
    const iran = recordFrom();
    const rows = [iran, recordFrom({ docNumber: "x", publishedAt: "2026-12-17T00:00:00.000Z", title: "Joint Statement on trade", sourceId: "dod", agency: "U.S. Department of War (DoD)" })].map(
      (r, i) => ({ ...r, tier: (i === 0 ? 1 : 2) as 1 | 2 }),
    );
    expect(filterOfficialRecords(rows, { tier: 1 }).map((r) => r.docNumber)).toEqual([iran.docNumber]);
    expect(filterOfficialRecords(rows, { q: "joint statement" })).toHaveLength(1);
  });
});
