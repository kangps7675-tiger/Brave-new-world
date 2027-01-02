import { describe, expect, it } from "vitest";
import {
  czibSlug,
  easaDateToIso,
  fetchEasaCzib,
  parseCsv,
  parseEasaCzibCsv,
} from "@/lib/easaCzib";

const HEADER =
  'Subject,"CZIB number","Issue date","Valid until","Valid until description",Status,Revision,"Affected Airspace","Affected Country",Applicability,"Applicability description",Description,Recommendation(s),"Referenced publication(s)"';

// 실제 EASA CSV(2027-01-02 받음)의 모양 그대로: 줄바꿈이 든 큰따옴표 칸, 여러 나라, 종료·빈 유효일
const CSV = [
  HEADER,
  '"Airspace of Cuba",CZIB-2026-10,28/12/2026,04/01/2027,"4/01/2027, unless reviewed earlier.\n",Active,,"All altitudes/flight levels in the airspace of FIR Habana (MUFH).\n",Cuba,"Applies to operators","Air operators:\n\nsubject to the provisions.\n","On 28 December 2026, the United States conducted strikes.","Do not operate.","NOTAM"',
  '"Airspace of the Persian Gulf and Gulf of Oman",CZIB-2026-07R4,14/07/2026,31/01/2027,"x",Active,,"All altitudes",' +
    '"Bahrain, Kuwait, Qatar, Oman, United Arab Emirates","a","b","c","d","e"',
  '"Airspace of the Russian Federation",2025-01 R3,09/01/2025,31/01/2027,"x",Active,,"All altitudes",Russia,"a","b","c","d","e"',
  '"Airspace of Iran",2025-03,07/07/2025,31/07/2025,"x",Withdrawn,,"All altitudes",Iran,"a","b","c","d","e"',
  '"Airspace of Syria",CZIB-2017-03R21,31/03/2017,30/11/2026,"x",Active,,"FIR Damascus",Syria,"a","b","c","d","e"',
  '"Airspace of Nowhere",CZIB-2099-01,01/01/2026,31/01/2027,"x",Active,,"x","Atlantis","a","b","c","d","e"',
].join("\n");

describe("parseCsv", () => {
  it("큰따옴표 안의 쉼표·줄바꿈·겹따옴표를 한 칸으로 읽는다", () => {
    const rows = parseCsv('a,"b,\nc","d ""q"""\n1,2,3\n');
    expect(rows).toEqual([
      ["a", "b,\nc", 'd "q"'],
      ["1", "2", "3"],
    ]);
  });
});

describe("날짜·주소", () => {
  it("DD/MM/YYYY를 ISO로 바꾸고 모양이 다르면 null", () => {
    expect(easaDateToIso("28/12/2026")).toBe("2026-12-28");
    expect(easaDateToIso("4/01/2027")).toBe("2027-01-04");
    expect(easaDateToIso("2026-12-28")).toBeNull();
    expect(easaDateToIso("")).toBeNull();
    expect(easaDateToIso("31/13/2026")).toBeNull();
  });
  it("공지 번호를 페이지 주소 꼬리로 바꾼다", () => {
    expect(czibSlug("CZIB-2026-05-R2")).toBe("czib-2026-05-r2");
    expect(czibSlug("2025-01 R3")).toBe("2025-01-r3");
    expect(czibSlug("CZIB-2026-07R4")).toBe("czib-2026-07r4");
  });
});

describe("parseEasaCzibCsv", () => {
  const items = parseEasaCzibCsv(CSV, "2027-01-02");

  it("유효한 공지만 남기고 종료·만료·나라 불명 줄을 뺀다", () => {
    expect(items.map((i) => i.number)).toEqual(["CZIB-2026-10", "CZIB-2026-07R4", "2025-01 R3"]);
  });
  it("줄바꿈이 든 칸이 있어도 다음 줄이 밀리지 않는다", () => {
    const cuba = items.find((i) => i.number === "CZIB-2026-10")!;
    expect(cuba.subject).toBe("Airspace of Cuba");
    expect(cuba.countries).toEqual(["CU"]);
    expect(cuba.issuedOn).toBe("2026-12-28");
    expect(cuba.validUntil).toBe("2027-01-04");
    expect(cuba.airspace).toBe("All altitudes/flight levels in the airspace of FIR Habana (MUFH).");
    expect(cuba.url).toBe("https://www.easa.europa.eu/en/domains/air-operations/czibs/czib-2026-10");
  });
  it("여러 나라를 모두 ISO2로 옮기고 수정 번호를 읽는다", () => {
    const gulf = items.find((i) => i.number === "CZIB-2026-07R4")!;
    expect(gulf.countries).toEqual(["BH", "KW", "QA", "OM", "AE"]);
    expect(gulf.revision).toBe("R4");
    const russia = items.find((i) => i.number === "2025-01 R3")!;
    expect(russia.countries).toEqual(["RU"]);
    expect(russia.url).toMatch(/czibs\/2025-01-r3$/);
  });
  it("새 발행순으로 정렬한다", () => {
    expect(items[0]!.issuedOn >= items[1]!.issuedOn).toBe(true);
  });
  it("머리글이 달라지면 빈 목록(지어내지 않는다)", () => {
    expect(parseEasaCzibCsv("a,b\n1,2\n", "2027-01-02")).toEqual([]);
    expect(parseEasaCzibCsv("", "2027-01-02")).toEqual([]);
  });
});

describe("fetchEasaCzib", () => {
  const now = new Date("2027-01-02T00:00:00Z");
  it("CSV를 읽어 ok 응답을 만들고 이름 밝힌 User-Agent를 보낸다", async () => {
    let ua = "";
    const fakeFetch = (async (_url: string, init?: RequestInit) => {
      ua = String((init?.headers as Record<string, string>)["user-agent"]);
      return new Response(CSV, { status: 200 });
    }) as unknown as typeof fetch;
    const out = await fetchEasaCzib(now, fakeFetch);
    expect(out.ok).toBe(true);
    expect(out.items.length).toBe(3);
    expect(ua).toContain("CrossCheckGlobe");
  });
  it("HTTP 오류와 예외는 ok:false에 빈 목록", async () => {
    const e403 = (async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
    const a = await fetchEasaCzib(now, e403);
    expect(a.ok).toBe(false);
    expect(a.items).toEqual([]);
    expect(a.error).toContain("403");
    const boom = (async () => {
      throw new Error("timeout");
    }) as unknown as typeof fetch;
    const b = await fetchEasaCzib(now, boom);
    expect(b.ok).toBe(false);
    expect(b.error).toBe("timeout");
  });
  it("읽었는데 유효한 공지가 하나도 없으면 ok:false", async () => {
    const empty = (async () => new Response(HEADER + "\n", { status: 200 })) as unknown as typeof fetch;
    expect((await fetchEasaCzib(now, empty)).ok).toBe(false);
  });
});
