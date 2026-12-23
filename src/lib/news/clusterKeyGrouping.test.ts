import { describe, expect, it } from "vitest";
import { groupSameEventKeys, newsClusterKey } from "@/lib/news/clusterKey";

const T0 = "2026-12-23T01:00:00Z";
const T1 = "2026-12-23T02:30:00Z";

describe("groupSameEventKeys", () => {
  it("같은 키이우 아파트 공격을 다르게 쓴 두 매체를 한 사건으로 묶는다", () => {
    const a = { title: "Russian attack on Kyiv hits apartment building, five killed", pubDate: T0 };
    const b = { title: "Kyiv apartment building hit in overnight Russian strike, five dead", pubDate: T1 };
    expect(newsClusterKey(a.title)).not.toBe(newsClusterKey(b.title));
    const keys = groupSameEventKeys([a, b]);
    expect(keys[1]).toBe(keys[0]);
  });

  it("나라 이름·보도 동사만 겹치면 묶지 않는다", () => {
    const keys = groupSameEventKeys([
      { title: "Russian strike kills five in Kharkiv", pubDate: T0 },
      { title: "Russian strike kills three in Odesa port", pubDate: T0 },
    ]);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("6시간이 넘게 떨어진 기사는 낱말이 같아도 묶지 않는다", () => {
    const keys = groupSameEventKeys([
      { title: "Kyiv apartment building hit in Russian strike", pubDate: "2026-12-22T01:00:00Z" },
      { title: "Russian attack on Kyiv apartment building overnight", pubDate: "2026-12-23T01:00:00Z" },
    ]);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("낱말 하나만 겹치면 묶지 않는다", () => {
    const keys = groupSameEventKeys([
      { title: "Kyiv hosts energy summit with European ministers", pubDate: T0 },
      { title: "Kyiv apartment building hit by drone", pubDate: T0 },
    ]);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("묶음 열쇠는 처음 만난 기사의 예전 열쇠이고, 혼자인 기사는 예전 열쇠 그대로다", () => {
    const a = { title: "Kyiv apartment building hit in Russian strike", pubDate: T0 };
    const c = { title: "Taiwan reports Chinese warships near median line", pubDate: T0 };
    const keys = groupSameEventKeys([a, c]);
    expect(keys[0]).toBe(newsClusterKey(a.title));
    expect(keys[1]).toBe(newsClusterKey(c.title));
  });
});

describe("한글·히브리어 제목은 서로 다른 사건을 한 묶음으로 만들지 않는다", () => {
  it("연합뉴스 북한-일본 기사와 Walla 시위 기사가 갈라진다", () => {
    const keys = groupSameEventKeys([
      { title: "북한, 일본 상공 통과 미사일 발사 규탄", pubDate: T0 },
      { title: "אלפים מפגינים בתל אביב נגד הממשלה", pubDate: T0 },
    ]);
    expect(keys[0]).not.toBe("");
    expect(keys[1]).not.toBe("");
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("같은 사건을 다르게 쓴 한글 제목 둘은 낱말이 겹치면 묶는다", () => {
    const keys = groupSameEventKeys([
      { title: "북한 탄도미사일 동해상 발사 합참 밝혀", pubDate: T0 },
      { title: "합참 북한 탄도미사일 동해상 발사 포착", pubDate: T1 },
    ]);
    expect(keys[1]).toBe(keys[0]);
  });

  it("영문 낱말이 하나뿐인 서로 다른 제목도 열쇠가 같아지지 않는다", () => {
    const keys = groupSameEventKeys([
      { title: "NATO 정상회의 개막", pubDate: T0 },
      { title: "NATO 국방장관 회동 예정", pubDate: T0 },
    ]);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("날짜만 겹치는 연구소 일일 보고서 둘은 묶지 않는다", () => {
    const keys = groupSameEventKeys([
      { title: "Iran Update, December 22, 2026", pubDate: T0 },
      { title: "Ethiopia War Security Review, December 22, 2026", pubDate: T1 },
    ]);
    expect(keys[1]).not.toBe(keys[0]);
  });
});
