import { describe, expect, it } from "vitest";
import {
  federalRegisterToday,
  federalRegisterVerdict,
  isGeoRelevant,
  isPublishableStoredDoc,
  parseFederalRegister,
  routineNoticeOf,
  topicsOf,
} from "./federalRegister";
import { candidatesOfBody } from "./ingestRows";

/**
 * 픽스처는 federalregister.gov API 실응답에서 그대로 옮겼다(2026-12-12 조회, 17개 피드 1,430건).
 * 제목·초록을 손대지 않았으므로, 규칙을 바꾸면 실제 관보에서 무엇이 빠지고 남는지 그대로 드러난다.
 */
type Fixture = { title: string; abstract?: string | null; publication_date: string; type: string; agency?: string };
const f = (title: string, publication_date: string, type: string, abstract?: string | null, agency?: string): Fixture => ({
  title,
  publication_date,
  type,
  abstract: abstract ?? null,
  agency,
});

/* ── 실제 관보 샘플 ─────────────────────────────────────────── */

const DFARS_219 = f(
  "Information Collection Requirement; Defense Federal Acquisition Regulation Supplement (DFARS) Part 219, Small Business Programs",
  "2026-12-14",
  "Notice",
  "The Defense Acquisition Regulations System has submitted to OMB for clearance the following proposal for collection of information under the provisions of the Paperwork Reduction Act.",
  "Defense Department",
);
const DFARS_247 = f(
  "Information Collection Requirement; Defense Federal Acquisition Regulation Supplement (DFARS) Part 247, Transportation",
  "2026-12-14",
  "Notice",
  "The Defense Acquisition Regulations System has submitted to OMB for clearance the following proposal for collection of information under the provisions of the Paperwork Reduction Act.",
  "Defense Department",
);
const SUCCESSION = f(
  "Providing an Order of Succession Within the Department of Justice",
  "2026-12-14",
  "Presidential Document",
  null,
  "Executive Office of the President",
);
const SUNSHINE = f(
  "Sunshine Act Meetings; Open Commission Meeting Thursday, June 25, 2026",
  "2026-06-25",
  "Notice",
  "The Commission will consider a Notice of Proposed Rule Making that would propose and seek comment on standards for when state and local statutes, regulations, and legal requirements have a prohibitive effect on the provision of wireline telecommunications services.",
);
const PRIVACY = f(
  "Privacy Act of 1974; System of Records",
  "2026-12-03",
  "Notice",
  "Fine Arts Records maintains contact information for donors, lenders, contributors, and possible contributors to Fine Arts projects.",
);
const ADVISORY = f(
  "Advisory Committee on Historical Diplomatic Documentation-Notice of Closed and Open Meeting in December 2026",
  "2026-11-19",
  "Notice",
  null,
);
const SAFETY_ZONE = f(
  "Safety Zone; Sandusky Bay, Sandusky, OH",
  "2026-12-11",
  "Rule",
  "The Coast Guard is establishing a temporary safety zone for navigable waters of the Sandusky Bay within a 100-yard radius of 41[deg]27'33.1\" N in Sandusky, OH.",
);
const SPECIAL_LOCAL = f(
  "Special Local Regulation; Protestant Cay, St. Croix, USVI",
  "2026-12-11",
  "Rule",
  "The Coast Guard is establishing a temporary special local regulation for certain waters of Christiansted Harbor during a Christmas Boat Parade and Fireworks Display.",
);
const SMALL_BUSINESS = f(
  "Information Collection; Small Business Size Rerepresentation",
  "2026-12-10",
  "Notice",
  "In accordance with the Paperwork Reduction Act of 1995 and OMB regulations, OFPP, DoD, GSA, and NASA invite the public to comment on an extension concerning small business size rerepresentation.",
);
const CONTROLLED = f(
  "Schedules of Controlled Substances: Temporary Placement of MGM-15 and MGM-16 in Schedule I",
  "2026-12-09",
  "Rule",
  "The Drug Enforcement Administration (DEA) is issuing this temporary order to maintain two 7-hydroxymitragynine-related substances.",
);
const ENDANGERED = f(
  "Endangered and Threatened Wildlife and Plants; 90-Day Findings for 14 Species",
  "2026-12-08",
  "Proposed Rule",
  "We, the U.S. Fish and Wildlife Service, announce 90-day findings on 13 petitions to add species to and 2 petitions to remove species from the Lists of Endangered and Threatened Wildlife and Plants.",
);
const SRO_AI = f(
  "Self-Regulatory Organizations: Long-Term Stock Exchange, Inc.; Notice of Filing of Proposed Rule Change To Adopt a Voluntary Listing Segment With Standards Applicable To Operating Companies That Build or Rely Upon Artificial Intelligence Systems",
  "2026-12-07",
  "Notice",
  null,
);
const SI_EXPORTS = f(
  "American SI Exports Program; On-Demand Consortia for Specific Foreign Opportunities",
  "2026-11-27",
  "Notice",
  "The Department of Commerce establishes the On-Demand Consortia pathway under the Super Intelligence (SI) Exports Program authorized by Executive Order 14320.",
);
const EXTEND_DEADLINES = f(
  "Extending Deadlines for Submissions by Importers of Automobiles Qualifying for Preferential Tariff Treatment Under the USMCA To Determine U.S. Content",
  "2026-11-27",
  "Notice",
  "In Proclamation 10908, the President imposed additional tariffs on imports of specified automobiles and automobile parts to eliminate the threat to national security.",
);

const OFAC = f(
  "Notice of OFAC Sanctions Action",
  "2026-12-11",
  "Notice",
  "The U.S. Department of the Treasury's Office of Foreign Assets Control (OFAC) is publishing the names of one or more persons that have been placed on OFAC's Specially Designated Nationals and Blocked Persons List (SDN List).",
  "Treasury Department",
);
const TPS_LEBANON = f(
  "Termination of the Designation of Lebanon for Temporary Protected Status",
  "2026-12-14",
  "Notice",
  "Through this notice, the Department of Homeland Security announces that the Secretary is terminating the designation of Lebanon for Temporary Protected Status (TPS).",
  "Homeland Security Department",
);
const ENTITY_LIST = f(
  "Additions to the Entity List",
  "2026-11-25",
  "Rule",
  "In this rule, the Bureau of Industry and Security (BIS) amends the Export Administration Regulations (EAR) by adding 7 entities to the Entity List, under the destinations of Malaysia, Singapore, and Thailand.",
  "Industry and Security Bureau",
);
const SECTION_301 = f(
  "Notice of Modification of Section 301 Action: China's Targeting of the Maritime, Logistics, and Shipbuilding Sectors for Dominance",
  "2026-11-10",
  "Notice",
  "To allow for further discussion with China, the U.S. Trade Representative is modifying the action taken in this investigation to further suspend that action.",
);
const NATIONAL_EMERGENCY_IRAN = f(
  "Continuation of the National Emergency With Respect to Iran",
  "2026-11-05",
  "Presidential Document",
  null,
  "Executive Office of the President",
);
const ARMS_SALES = f(
  "Arms Sales Notification",
  "2026-11-20",
  "Notice",
  'The DoD (referred to herein as "the Department of War") is publishing the unclassified text of an arms sales notification.',
  "Defense Department",
);
const ITAR_SYRIA = f(
  "International Traffic in Arms Regulations: Syria Country Policy Revision",
  "2026-10-01",
  "Rule",
  "The Department of State is amending the International Traffic in Arms Regulations (ITAR) to remove Syria from the list of countries subject to a policy of denial for licenses and other approvals.",
  "State Department",
);
const FREEDOM_SUPPORT = f(
  "Presidential Determination Pursuant to Section 907 of the FREEDOM Support Act",
  "2026-12-08",
  "Presidential Document",
  null,
  "Executive Office of the President",
);
const TANKER_AGREEMENT = f(
  "Voluntary Tanker Agreement: Proposed Changes Regarding Vessels Built or Repaired in Countries Subject to a United States Arms Embargo",
  "2026-12-14",
  "Notice",
  "MARAD announces that it will no longer enter into a Voluntary Tanker Agreement (VTA) to enroll vessels constructed or reconstructed in a country or by persons with respect to which the United States maintains an arms embargo.",
  "Transportation Department",
);

const ROUTINE: Fixture[] = [
  DFARS_219,
  DFARS_247,
  SUCCESSION,
  SUNSHINE,
  PRIVACY,
  ADVISORY,
  SAFETY_ZONE,
  SPECIAL_LOCAL,
  SMALL_BUSINESS,
  CONTROLLED,
  ENDANGERED,
  SRO_AI,
  SI_EXPORTS,
  EXTEND_DEADLINES,
];
const KEEP: Fixture[] = [
  OFAC,
  TPS_LEBANON,
  ENTITY_LIST,
  SECTION_301,
  NATIONAL_EMERGENCY_IRAN,
  ARMS_SALES,
  ITAR_SYRIA,
  FREEDOM_SUPPORT,
  TANKER_AGREEMENT,
];

describe("연방관보 판정 — 실제 응답 픽스처", () => {
  it.each(ROUTINE)("절차·행정 공고는 버린다: $title", (row) => {
    expect(federalRegisterVerdict(row.title, row.abstract ?? "").keep).toBe(false);
  });

  it.each(KEEP)("대외 행동 문서는 남긴다: $title", (row) => {
    expect(federalRegisterVerdict(row.title, row.abstract ?? "").keep).toBe(true);
  });

  /**
   * 이 한 건이 실서버 "공식 성명" 상단을 차지했던 문제의 직접 원인이다.
   * 대통령 문서를 종류만으로 통과시키던 예외(`if (!presidential && …)`)를 없애야 잡힌다.
   */
  it("대통령 문서라는 이유만으로 통과시키지 않는다", () => {
    expect(federalRegisterVerdict(SUCCESSION.title, "").reason).toBe("routine");
    expect(federalRegisterVerdict("Thanksgiving Day, 2026", "").keep).toBe(false);
    expect(federalRegisterVerdict("National Adoption Month, 2026", "").keep).toBe(false);
    expect(federalRegisterVerdict("Continuation of the National Emergency With Respect to Iran", "").keep).toBe(true);
  });

  it("DFARS는 제목의 정보수집 문구에서 먼저 걸린다", () => {
    expect(routineNoticeOf(DFARS_219.title)).toBe("paperwork");
    expect(routineNoticeOf("Defense Federal Acquisition Regulation Supplement: Modifications to Printed Circuit Board Acquisition Restrictions")).toBe("procurement");
  });

  it("기관의 사무 공고를 종류별로 알아본다", () => {
    expect(routineNoticeOf(SAFETY_ZONE.title)).toBe("coast-guard-local");
    expect(routineNoticeOf(PRIVACY.title)).toBe("privacy-act");
    expect(routineNoticeOf(SUCCESSION.title)).toBe("succession");
    expect(routineNoticeOf(SUNSHINE.title)).toBe("sunshine-act");
    expect(routineNoticeOf(SMALL_BUSINESS.title)).toBe("paperwork");
    expect(routineNoticeOf(CONTROLLED.title)).toBe("controlled-substances");
  });

  it("초록의 'national security' 한 마디로 조달 공고를 통과시키지 않는다", () => {
    // USMCA 자동차 관세 마감 연장 — 초록에는 national security·additional tariffs가 있다
    expect(federalRegisterVerdict(EXTEND_DEADLINES.title, EXTEND_DEADLINES.abstract ?? "").keep).toBe(false);
  });
});

/* ── 미래 발행일 ─────────────────────────────────────────────── */

describe("발행일이 오지 않은 문서", () => {
  const body = {
    results: [
      { ...TANKER_AGREEMENT, html_url: "https://www.federalregister.gov/documents/2026/12/14/2026-25370/voluntary-tanker" },
      { ...TPS_LEBANON, html_url: "https://www.federalregister.gov/documents/2026/12/14/2026-25000/tps-lebanon" },
      { ...SUCCESSION, html_url: "https://www.federalregister.gov/documents/2026/12/14/2026-25001/succession" },
      { ...OFAC, html_url: "https://www.federalregister.gov/documents/2026/12/11/2026-24900/ofac" },
    ].map((r) => ({ ...r, agencies: r.agency ? [{ name: r.agency }] : [] })),
  };

  it("한국 12-13(미국 동부 12-12)에는 12-14자 문서를 싣지 않는다", () => {
    const now = new Date("2026-12-13T03:48:00+09:00"); // = 2026-12-12 18:48 UTC = 13:48 ET
    expect(federalRegisterToday(now)).toBe("2026-12-12");
    const rows = parseFederalRegister(body, "us", { now });
    expect(rows.map((r) => r.title)).toEqual([OFAC.title]);
  });

  it("발행일이 오면 그때 싣는다", () => {
    const rows = parseFederalRegister(body, "us", { today: "2026-12-14" });
    expect(rows.map((r) => r.title)).toEqual([TANKER_AGREEMENT.title, TPS_LEBANON.title, OFAC.title]);
  });

  it("한국 날짜가 아니라 미국 동부 날짜로 '오늘'을 센다", () => {
    // 한국 12-14 00:30 = 미국 동부 12-13 10:30
    expect(federalRegisterToday(new Date("2026-12-14T00:30:00+09:00"))).toBe("2026-12-13");
    // 한국 12-14 15:00 = 미국 동부 12-14 01:00
    expect(federalRegisterToday(new Date("2026-12-14T15:00:00+09:00"))).toBe("2026-12-14");
  });
});

/* ── 읽기 쪽 방어 ────────────────────────────────────────────── */

describe("이미 적재된 행", () => {
  it("규칙을 고치기 전에 들어간 DFARS 행은 화면에서도 뺀다", () => {
    expect(
      isPublishableStoredDoc({
        url: "https://www.federalregister.gov/documents/2026/12/14/2026-25002/dfars",
        title: DFARS_219.title,
        summary: DFARS_219.abstract,
      }),
    ).toBe(false);
  });

  it("관보가 아닌 문서와 손으로 고른 문서는 건드리지 않는다", () => {
    expect(isPublishableStoredDoc({ url: "https://www.state.gov/joint-statement", title: "Joint Statement", summary: "" })).toBe(true);
    expect(isPublishableStoredDoc({ url: "https://www.federalregister.gov/d/1", title: OFAC.title, summary: "" })).toBe(true);
  });
});

/* ── 나머지 계약 ─────────────────────────────────────────────── */

describe("연방관보 읽기", () => {
  it("지정학과 닿는 규칙·고시와 대통령 문서만 남기고 기관을 붙인다", () => {
    const rows = parseFederalRegister({
      results: [
        { ...ENTITY_LIST, html_url: "https://www.federalregister.gov/documents/2026/11/25/2026-12345/entity", agencies: [{ name: "Industry and Security Bureau" }] },
        { ...NATIONAL_EMERGENCY_IRAN, html_url: "https://www.federalregister.gov/documents/2026/11/05/2026-12000/iran", agencies: [{ name: "Executive Office of the President" }] },
        { ...SMALL_BUSINESS, html_url: "https://www.federalregister.gov/documents/2026/12/10/2026-11000/small", agencies: [{ name: "Defense Department" }] },
        { title: "No url", html_url: "http://insecure.example/x", publication_date: "2026-11-09", type: "Notice" },
      ],
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ publishedAt: "2026-11-25", kind: "statement", agency: "Industry and Security Bureau" });
    expect(rows[1].title).toContain("Iran");
    expect(rows[1].agency).toBe("Executive Office of the President");
  });

  it("본문이 JSON이 아니거나 모양이 다르면 빈 목록", () => {
    expect(parseFederalRegister({})).toEqual([]);
    expect(candidatesOfBody("<html>", { issuerId: "us", url: "https://x", label: "x", format: "federal-register" })).toEqual([]);
  });

  it("소스 종류에 맞는 읽기 함수를 고른다", () => {
    const body = {
      results: [{ ...OFAC, html_url: "https://www.federalregister.gov/d/1", agencies: [{ name: "Treasury Department" }] }],
    };
    const rows = candidatesOfBody(JSON.stringify(body), { issuerId: "us", url: "https://x", label: "x", format: "federal-register" });
    expect(rows).toHaveLength(1);
  });

  it("반도체·방산·핵심광물 같은 주제 태그는 그대로 붙인다", () => {
    expect(topicsOf("Export Controls on Advanced Computing Items and Semiconductor Manufacturing Equipment", "")).toEqual(
      expect.arrayContaining(["semiconductor", "export-control"]),
    );
    expect(topicsOf("Defense Federal Acquisition Regulation Supplement: Munitions Industrial Base", "")).toContain("defense-industry");
    expect(topicsOf("Critical Minerals List Update", "gallium and germanium")).toContain("critical-minerals");
    expect(isGeoRelevant("Sanctions designations", "")).toBe(true);
    expect(isGeoRelevant("Notice of Meeting of the Advisory Committee on Tire Safety", "")).toBe(false);
  });
});

/* ── 미국 동부 날짜 계산(서머타임) ───────────────────────────── */

describe("federalRegisterToday — 미국 동부 날짜", () => {
  it.each([
    // 한국 2026-12-13 03:48 = 미국 동부 12-12 13:48 (EST)
    ["2026-12-13T03:48:00+09:00", "2026-12-12"],
    // 한국 2026-12-14 00:30 = 미국 동부 12-13 10:30 (EST)
    ["2026-12-14T00:30:00+09:00", "2026-12-13"],
    // 한국 2026-12-14 15:00 = 미국 동부 12-14 01:00 (EST)
    ["2026-12-14T15:00:00+09:00", "2026-12-14"],
    // 서머타임: 한국 2026-07-02 04:00 = 미국 동부 07-01 15:00 (EDT)
    ["2026-07-02T04:00:00+09:00", "2026-07-01"],
    // 서머타임 경계: 2026-03-08 02:00 EST → 03:00 EDT (07:00 UTC)
    ["2026-03-08T07:30:00Z", "2026-03-08"], // 서머타임 시작 뒤 — EDT
    ["2026-03-08T04:30:00Z", "2026-03-07"], // 서머타임 시작 전 23:30 EST
    ["2026-11-02T04:30:00Z", "2026-11-01"], // 서머타임 끝난 뒤 23:30 EST
  ])("%s → %s", (iso, expected) => {
    expect(federalRegisterToday(new Date(iso))).toBe(expected);
  });
});
