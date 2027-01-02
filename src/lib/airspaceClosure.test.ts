import { describe, expect, it } from "vitest";
import { airspaceClosureHits, detectAirspaceClosureReport as detect } from "@/lib/airspaceClosure";

describe("detectAirspaceClosureReport", () => {
  it("나라가 주어인 폐쇄 표현을 잡는다", () => {
    expect(detect("Qatar closes airspace after missile attack")).toMatchObject({ kind: "closed", countries: ["QA"] });
    expect(detect("Iran closes its airspace to all flights")).toMatchObject({ kind: "closed", countries: ["IR"] });
    expect(detect("Jordan airspace remains closed")).toMatchObject({ kind: "closed", countries: ["JO"] });
    expect(detect("Airspace of Israel closed amid strikes")).toMatchObject({ kind: "closed", countries: ["IL"] });
    expect(detect("카타르, 영공 폐쇄…항공편 대거 결항")).toMatchObject({ kind: "closed", countries: ["QA"] });
  });

  it("한 제목에 나라가 여럿이면 폐쇄 표현 바로 앞 나라만 주체로 본다", () => {
    expect(detect("Israel strikes Iran; Iraq closes airspace")).toMatchObject({ countries: ["IQ"] });
    expect(detect("Pakistan closes airspace to Indian airlines")).toMatchObject({ kind: "restricted", countries: ["PK"] });
  });

  it("특정 상대만 막으면 일부 제한이고 러시아는 RU로 읽는다", () => {
    expect(detect("Russia bans EU airlines from its airspace")).toMatchObject({ kind: "restricted", countries: ["RU"] });
  });

  it("다시 열었거나 해제한 보도는 재개방이다", () => {
    expect(detect("Kuwait reopens airspace after ceasefire")).toMatchObject({ kind: "reopened", countries: ["KW"] });
    expect(detect("이란 영공 폐쇄 해제")).toMatchObject({ kind: "reopened", countries: ["IR"] });
  });

  it("가정·위협·관계없는 «closes»는 잡지 않는다", () => {
    expect(detect("Iran could close its airspace, officials warn")).toBeNull();
    expect(detect("Iran threatens to close its airspace")).toBeNull();
    expect(detect("Stock market closes higher as Japan airspace row fades")).toBeNull();
    expect(detect("Airport closes runway for repairs")).toBeNull();
    expect(detect("")).toBeNull();
  });

  it("나라가 표현 가까이에 없으면 null", () => {
    expect(detect("Officials say airspace closed for the day")).toBeNull();
  });

  it("제목에 없으면 요약 첫 문장을 본다", () => {
    expect(detect("Gulf flights disrupted", "Qatar closes airspace. More to follow.")).toMatchObject({ countries: ["QA"] });
    expect(detect("Gulf flights disrupted", "Flights were diverted. Qatar closes airspace.")).toBeNull();
  });
});

describe("airspaceClosureHits", () => {
  const now = Date.parse("2027-01-02T12:00:00Z");
  const row = (id: string, title: string, hoursAgo: number) => ({
    id,
    title,
    source: "Reuters",
    link: `https://example.com/${id}`,
    pubDate: new Date(now - hoursAgo * 3_600_000).toISOString(),
  });

  it("24시간 안 보도에서 나라·종류마다 최신 한 건만 남긴다", () => {
    const hits = airspaceClosureHits(
      [
        row("a", "Qatar closes airspace", 5),
        row("b", "Qatar closes airspace again", 2),
        row("c", "Qatar closes airspace", 30),
        row("d", "Kuwait reopens airspace", 1),
        row("e", "Weather report", 1),
      ],
      now,
    );
    expect(hits.map((h) => `${h.countries[0]}:${h.kind}:${h.id}`)).toEqual(["KW:reopened:d", "QA:closed:b"]);
  });

  it("미래 시각·링크 없는 줄은 뺀다", () => {
    expect(airspaceClosureHits([row("f", "Qatar closes airspace", -5), { ...row("g", "Qatar closes airspace", 1), link: "" }], now)).toEqual([]);
  });
});
