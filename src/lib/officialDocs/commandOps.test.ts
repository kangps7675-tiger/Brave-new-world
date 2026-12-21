import { describe, expect, it } from "vitest";
import { isMilitaryDocSource, isSameOperationPoint, militaryDocLocation, militaryOpMarkersOf } from "@/lib/officialDocs/commandOps";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

function doc(overrides: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id: "d1",
    issuerId: "us",
    kind: "statement",
    weight: "unilateral",
    title: "U.S. Forces conduct strike",
    url: "https://www.africom.mil/pressrelease/1/x",
    publishedAt: "2026-12-19T10:00:00.000Z",
    summary: "",
    tags: "",
    feed: "미 아프리카사령부(AFRICOM) 보도자료",
    agency: "",
    ...overrides,
  };
}

describe("군 발표문의 작전·교전지역 좌표", () => {
  it("제목·요약에 명시된 검증된 지명의 좌표를 쓴다(남중국해·홍해·오키나와)", () => {
    expect(militaryDocLocation(doc({ title: "Destroyer patrols South China Sea" }))).toMatchObject({
      placeId: "south china sea",
      nameKo: "남중국해",
      nameEn: "South China Sea",
      lat: 12.0,
      lng: 115.0,
      precision: "region",
    });
    expect(militaryDocLocation(doc({ title: "USS X intercepts missile in the Red Sea" }))).toMatchObject({ placeId: "red sea" });
    expect(militaryDocLocation(doc({ title: "Exercise drills on Okinawa" }))).toMatchObject({ placeId: "okinawa" });
  });

  it("명시된 지명이 없으면 좌표를 지어내지 않고 null이다", () => {
    expect(militaryDocLocation(doc({ title: "U.S. Forces Conduct Strike Targeting al-Shabaab", summary: "In coordination with the Federal Government of Somalia." }))).toBeNull();
    expect(militaryDocLocation(doc({ title: "Navy announces new maintenance strategy", summary: "" }))).toBeNull();
    expect(militaryDocLocation(doc({ title: "", summary: "" }))).toBeNull();
  });

  it("번역된 제목·요약의 지명도 본다", () => {
    expect(militaryDocLocation(doc({ title: "U.S. Forces conduct strike", titleKo: "미군, 남중국해에서 타격" }))).toMatchObject({ placeId: "south china sea" });
  });

  it("미군 사령부·군종·국방부 문서만 지구본 마커 대상으로 본다", () => {
    expect(isMilitaryDocSource(doc({ url: "https://www.pacom.mil/News/1" }))).toBe(true);
    expect(isMilitaryDocSource(doc({ url: "https://www.navy.mil/News/1" }))).toBe(true);
    expect(isMilitaryDocSource(doc({ url: "https://www.war.gov/News/1" }))).toBe(true);
    expect(isMilitaryDocSource(doc({ url: "https://public.govdelivery.com/topics/USDHSCG_164/feed.rss", feed: "미 해안경비대(USCG) 제7구역 동남부 소식" }))).toBe(true);
    expect(isMilitaryDocSource(doc({ url: "https://www.state.gov/briefings/1", feed: "미 국무부(State) 대변인 브리핑·연설" }))).toBe(false);
  });

  it("최근 작전 글만 마커로 만들고 같은 지명은 가장 최근 하나로 묶는다", () => {
    const now = Date.parse("2026-12-21T00:00:00.000Z");
    const docs: PolledDoc[] = [
      doc({ id: "a", title: "Destroyer patrols South China Sea", publishedAt: "2026-12-19T00:00:00.000Z" }),
      doc({ id: "b", title: "Carrier strike group enters South China Sea", publishedAt: "2026-12-20T00:00:00.000Z" }),
      doc({ id: "c", title: "USS X intercepts missile in the Red Sea", publishedAt: "2026-12-18T00:00:00.000Z" }),
      // 오래된 글은 뺀다
      doc({ id: "old", title: "Destroyer patrols South China Sea", publishedAt: "2026-11-01T00:00:00.000Z" }),
      // 작전과 무관한 잡음은 뺀다
      doc({ id: "noise", title: "Change of Command Ceremony in Okinawa", publishedAt: "2026-12-20T00:00:00.000Z" }),
      // 미군 문서가 아니면 뺀다
      doc({ id: "state", title: "Strike in the Red Sea talks", url: "https://www.state.gov/x", publishedAt: "2026-12-20T00:00:00.000Z" }),
      // 지명이 없으면 뺀다
      doc({ id: "noplace", title: "U.S. Forces Conduct Strike Targeting al-Shabaab", publishedAt: "2026-12-20T00:00:00.000Z" }),
    ];
    const markers = militaryOpMarkersOf(docs, { now });
    expect(markers.map((m) => m.docId)).toEqual(["b", "c"]);
    expect(markers[0]).toMatchObject({ placeId: "south china sea", lat: 12.0, lng: 115.0 });
    expect(isSameOperationPoint(markers[0]!, { lat: 12.02, lng: 115.01 })).toBe(true);
    expect(isSameOperationPoint(markers[0]!, { lat: 26.5, lng: 127.9 })).toBe(false);
  });
});
