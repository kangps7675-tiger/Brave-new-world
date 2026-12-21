import { describe, expect, it } from "vitest";
import {
  BILL_STATUS_KO,
  billStatusOf,
  congressApiRequestUrl,
  congressBillListUrl,
  congressBillPageUrl,
  isMajorBill,
  majorBillVerdict,
  parseCongressBills,
} from "./congressBills";
import { rowsFromOfficialFeed } from "./ingestRows";
import { worthKeeping } from "./feed";

/**
 * 픽스처는 congress.gov API v3 문서(`/v3/bill`)의 목록 응답 모양과 그 문서에 실린 표준 최근 조치 문구를 따른다.
 * 예: latestAction { actionDate, text }, congress, type, number, title, updateDate.
 * 열쇠가 없어 실응답을 받을 수 없으므로(2026-12-21 api.congress.gov는 API_KEY_MISSING 403), 문서에 적힌 문구만 쓴다.
 */
const bill = (over: Record<string, unknown>) => ({
  congress: 119,
  type: "HR",
  number: "3838",
  title: "National Defense Authorization Act for Fiscal Year 2027",
  originChamber: "House",
  originChamberCode: "H",
  latestAction: { actionDate: "2026-12-18", text: "Passed/agreed to in House: On passage Passed by the Yeas and Nays: 312-110." },
  updateDate: "2026-12-19T12:00:00Z",
  ...over,
});

describe("미 의회 법안 최근 조치 → 상태", () => {
  it("서명·법률 공포를 signed로 본다", () => {
    expect(billStatusOf("Became Public Law No: 117-108.")).toBe("signed");
    expect(billStatusOf("Signed by President.")).toBe("signed");
    expect(billStatusOf("Passed over the President's veto.")).toBe("signed");
    expect(BILL_STATUS_KO.signed).toBe("서명");
  });

  it("부결·무산을 failed로 본다", () => {
    expect(billStatusOf("Failed/not passed in House: On passage Failed by the Yeas and Nays: 198-232.")).toBe("failed");
    expect(billStatusOf("Cloture motion on the motion to proceed was rejected by Yea-Nay Vote. 52-48.")).toBe("failed");
    expect(billStatusOf("Vetoed by President.")).toBe("failed");
    expect(BILL_STATUS_KO.failed).toBe("부결·무산");
  });

  it("통과·수정·상정을 가른다", () => {
    expect(billStatusOf("Passed/agreed to in House: On passage Passed by the Yeas and Nays: 342-89.")).toBe("passed");
    expect(billStatusOf("Passed Senate with an amendment by Yea-Nay Vote. 68-29.")).toBe("passed");
    expect(billStatusOf("On agreeing to the amendment Agreed to by voice vote.")).toBe("amended");
    expect(billStatusOf("Referred to the House Committee on Ways and Means.")).toBe("introduced");
    expect(billStatusOf("Introduced in House")).toBe("introduced");
    expect(billStatusOf("")).toBe("introduced");
    expect(BILL_STATUS_KO.introduced).toBe("상정");
    expect(BILL_STATUS_KO.passed).toBe("통과");
    expect(BILL_STATUS_KO.amended).toBe("수정");
  });

  it("표결 뒤 늘 붙는 절차 문구를 부결로 오인하지 않는다", () => {
    expect(billStatusOf("Motion to reconsider laid on the table Agreed to without objection.")).toBe("introduced");
  });
});

describe("주요 법안 필터", () => {
  it("NDAA·국방·제재·수출통제·관세·대외원조·핵·에너지 안보 법안을 남긴다", () => {
    expect(isMajorBill("National Defense Authorization Act for Fiscal Year 2027")).toBe(true);
    expect(
      isMajorBill(
        "To authorize appropriations for fiscal year 2027 for military activities of the Department of Defense, for military construction, and for defense activities of the Department of Energy, to prescribe military personnel strengths for such fiscal year, and for other purposes.",
      ),
    ).toBe(true);
    expect(isMajorBill("To impose sanctions with respect to the Russian Federation and to strengthen export controls, and for other purposes.")).toBe(true);
    expect(isMajorBill("To authorize the President to impose tariffs with respect to imports from the People's Republic of China, and for other purposes.")).toBe(true);
    expect(isMajorBill("Ukraine Security Supplemental Appropriations Act, 2026")).toBe(true);
    expect(isMajorBill("To strengthen nuclear nonproliferation cooperation with allies and for other purposes.")).toBe(true);
    expect(isMajorBill("Critical Minerals and Rare Earths Supply Chain Security Act")).toBe(true);
  });

  it("일반 민생 법안과 의례성 법안은 버린다", () => {
    expect(isMajorBill("To amend title XVIII of the Social Security Act to provide for coverage of telehealth services.")).toBe(false);
    expect(isMajorBill("To amend the Internal Revenue Code of 1986 to provide tax credits for domestic manufacturing.")).toBe(false);
    expect(isMajorBill("Broadband Access for Rural Communities Act of 2026")).toBe(false);
    expect(isMajorBill("To designate the facility of the United States Postal Service located at 10 Main Street as the Veterans Post Office.")).toBe(false);
    expect(majorBillVerdict("To award a Congressional Gold Medal to a distinguished military veteran.").reason).toBe("ceremonial");
    expect(majorBillVerdict("Weekly update")).toMatchObject({ keep: false, reason: "no-anchor" });
    expect(majorBillVerdict("")).toMatchObject({ keep: false, reason: "empty" });
  });
});

describe("congress.gov 주소", () => {
  it("목록 주소에는 열쇠가 없고, 요청 직전에만 붙인다", () => {
    const url = congressBillListUrl();
    expect(url.startsWith("https://api.congress.gov/v3/bill?")).toBe(true);
    expect(url).toContain("format=json");
    expect(url).toContain("sort=updateDate+desc");
    expect(url).not.toContain("api_key");

    expect(congressApiRequestUrl(url, undefined)).toBeNull();
    expect(congressApiRequestUrl(url, "  ")).toBeNull();
    const withKey = congressApiRequestUrl(url, "test-key");
    expect(withKey).toContain("api_key=test-key");
  });

  it("법안 종류별 공식 원문 주소를 만든다", () => {
    expect(congressBillPageUrl(119, "HR", "3838")).toBe("https://www.congress.gov/bill/119th-congress/house-bill/3838");
    expect(congressBillPageUrl(118, "S", "2226")).toBe("https://www.congress.gov/bill/118th-congress/senate-bill/2226");
    expect(congressBillPageUrl(121, "HJRES", "10")).toBe("https://www.congress.gov/bill/121st-congress/house-joint-resolution/10");
    expect(congressBillPageUrl(119, "XX", "1")).toBeNull();
    expect(congressBillPageUrl(119, "HR", "abc")).toBeNull();
  });
});

describe("법안 목록 응답 읽기", () => {
  it("주요 법안만 남기고 상태·최근 조치·출처 기관을 붙인다", () => {
    const rows = parseCongressBills({
      bills: [
        bill({}),
        bill({
          type: "S",
          number: "2226",
          title: "To impose sanctions with respect to the Iranian petroleum sector, and for other purposes.",
          latestAction: { actionDate: "2026-12-10", text: "Became Public Law No: 119-55." },
        }),
        bill({ type: "HR", number: "21", title: "To amend the Internal Revenue Code of 1986 to provide tax credits." }),
        bill({ type: "HR", number: "22", title: "To designate the facility of the United States Postal Service located at 5 Oak Avenue." }),
      ],
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      issuerId: "us",
      title: "H.R. 3838 — National Defense Authorization Act for Fiscal Year 2027",
      url: "https://www.congress.gov/bill/119th-congress/house-bill/3838",
      publishedAt: "2026-12-18",
      kind: "statement",
      weight: "unilateral",
      agency: "U.S. Congress",
    });
    expect(rows[0].summary).toContain("Status: Passed (passed)");
    expect(rows[0].summary).toContain("Latest action: Passed/agreed to in House");
    expect(rows[0].topics).toContain("defense-industry");
    expect(rows[1].title).toContain("S. 2226 —");
    expect(rows[1].summary).toContain("Status: Signed (signed)");
    expect(rows[1].topics).toContain("sanctions");
  });

  it("모양이 다르거나 비었으면 빈 목록", () => {
    expect(parseCongressBills(null)).toEqual([]);
    expect(parseCongressBills({})).toEqual([]);
    expect(parseCongressBills({ bills: "x" })).toEqual([]);
    expect(parseCongressBills({ bills: [] })).toEqual([]);
  });

  it("행으로 바꿀 때 worthKeeping을 통과하고 의회 법안 형식으로 읽는다", async () => {
    const body = JSON.stringify({ bills: [bill({})] });
    const rows = await rowsFromOfficialFeed(body, {
      issuerId: "us",
      url: congressBillListUrl(),
      label: "미 의회 본회의 법안(congress.gov · 주요 법안)",
      format: "congress-bill",
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe("statement");
    expect(rows[0].agency).toBe("U.S. Congress");
    expect(rows[0].url).toBe("https://www.congress.gov/bill/119th-congress/house-bill/3838");
    expect(rows[0].published_at).toBe("2026-12-18");
    expect(worthKeeping(parseCongressBills({ bills: [bill({})] })[0]!)).toBe(true);
  });
});
