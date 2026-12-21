import { describe, expect, it } from "vitest";
import { isGlobalDefenseDocSource, isMilitaryDocSource, militaryDocLocation, militaryOpMarkersOf } from "@/lib/officialDocs/commandOps";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

function doc(over: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id: "d1",
    issuerId: "jp",
    kind: "statement",
    weight: "unilateral",
    title: "t",
    url: "https://www.mod.go.jp/j/press/news/1.html",
    publishedAt: "2026-12-20T00:00:00.000Z",
    summary: "",
    tags: "",
    feed: "일본 방위성",
    agency: "",
    ...over,
  };
}

describe("주요국 국방부·대변인 문서의 지구본 작전지역 마커", () => {
  it("미군 외 주요국 국방부·정부 대변인·국영통신 주소도 마커 대상이다", () => {
    expect(isMilitaryDocSource(doc({ url: "https://www.mod.go.jp/j/press/news/1.html" }))).toBe(true);
    expect(isMilitaryDocSource(doc({ url: "https://www.mnd.gov.tw/publication/1" }))).toBe(true);
    expect(isMilitaryDocSource(doc({ url: "https://www.bmvg.de/de/presse/1" }))).toBe(true);
    expect(isMilitaryDocSource(doc({ url: "http://www.kcna.kp/en/article/detail/1" }))).toBe(true);
    expect(isMilitaryDocSource(doc({ url: "http://www.mod.gov.cn/gfbw/x/1.html" }))).toBe(true);
    expect(isMilitaryDocSource(doc({ url: "https://www.nato.int/en/news-and-events/articles/news/1" }))).toBe(true);
    expect(isMilitaryDocSource(doc({ url: "https://www.state.gov/briefings/1", feed: "미 국무부" }))).toBe(false);
    expect(isGlobalDefenseDocSource(doc({ url: "https://www.pacom.mil/News/1" }))).toBe(false);
    expect(isGlobalDefenseDocSource(doc({ url: "https://www.mnd.go.kr/bbs/mnd/1" }))).toBe(true);
  });

  it("현지 표기 지명(臺海·尖閣·독도·Ostsee)을 검증된 좌표로 잇는다", () => {
    expect(militaryDocLocation(doc({ title: "中共解放軍臺海周邊海、空域動態", url: "https://www.mnd.gov.tw/RSS" }))).toMatchObject({
      placeId: "taiwan strait",
      lat: 24.5,
      lng: 119.5,
    });
    expect(militaryDocLocation(doc({ title: "中国海警船が尖閣諸島周辺に侵入" }))).toMatchObject({ placeId: "senkaku" });
    expect(militaryDocLocation(doc({ title: "국방부, 독도 영유권 기술 관련 항의", url: "https://www.mnd.go.kr/bbs/mnd/1" }))).toMatchObject({
      placeId: "dokdo",
    });
    expect(militaryDocLocation(doc({ title: "Bundeswehr übt Manöver in der Ostsee", url: "https://www.bundeswehr.de/de/meldungen/1" }))).toMatchObject({
      placeId: "baltic",
    });
  });

  it("작전 필터를 통과한 주요국 발표문만 마커로 만들고 잡음·좌표 없는 글은 뺀다", () => {
    const now = Date.parse("2026-12-21T00:00:00.000Z");
    const docs: PolledDoc[] = [
      doc({ id: "tw", title: "中共解放軍臺海周邊海、空域動態", url: "https://www.mnd.gov.tw/publication/1", publishedAt: "2026-12-20T00:00:00.000Z" }),
      doc({ id: "de", title: "Bundeswehr verlegt Truppen und übt Manöver in der Ostsee", url: "https://www.bundeswehr.de/de/meldungen/1", publishedAt: "2026-12-19T00:00:00.000Z" }),
      // 잡음 — 작전과 무관한 행사
      doc({ id: "noise", title: "Rede von Boris Pistorius beim Zentralrat der Juden in Deutschland", url: "https://www.bundeswehr.de/de/meldungen/2", publishedAt: "2026-12-20T00:00:00.000Z" }),
      // 지명 없음
      doc({ id: "noplace", title: "Ballistic missile test launch successful", url: "https://www.mnd.go.kr/bbs/mnd/2", publishedAt: "2026-12-20T00:00:00.000Z" }),
      // 오래된 글
      doc({ id: "old", title: "中共解放軍臺海周邊海、空域動態", url: "https://www.mnd.gov.tw/publication/2", publishedAt: "2026-11-01T00:00:00.000Z" }),
    ];
    const markers = militaryOpMarkersOf(docs, { now });
    expect(markers.map((m) => m.docId)).toEqual(["tw", "de"]);
    expect(markers[0]).toMatchObject({ placeId: "taiwan strait", lat: 24.5, lng: 119.5 });
    expect(markers[1]).toMatchObject({ placeId: "baltic", lat: 56, lng: 19 });
  });
});
