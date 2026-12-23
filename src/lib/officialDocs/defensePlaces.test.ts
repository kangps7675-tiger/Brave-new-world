import { describe, expect, it } from "vitest";
import { defensePlaceOf } from "./defensePlaces";

describe("군 발표문의 작전·교전 지역 좌표", () => {
  it("명시된 해협·해역을 검증된 가제티어 좌표로 잇는다", () => {
    const tw = defensePlaceOf("中共解放軍臺海周邊海、空域動態");
    expect(tw).toMatchObject({ id: "taiwan strait", lat: 24.5, lng: 119.5 });

    const median = defensePlaceOf("PLA aircraft crosses Taiwan Strait median line");
    expect(median).toMatchObject({ id: "taiwan strait", lat: 24.5, lng: 119.5 });

    const hormuz = defensePlaceOf("호르무즈 해협 봉쇄 작전");
    expect(hormuz).toMatchObject({ id: "hormuz", lat: 26.5667, lng: 56.25 });

    const baltic = defensePlaceOf("Bundeswehr übt Manöver in der Ostsee");
    expect(baltic).toMatchObject({ id: "baltic", lat: 56, lng: 19 });
  });

  it("해협·해역을 나라 이름보다 먼저 고른다", () => {
    const p = defensePlaceOf("Taiwan Strait patrol near Taipei");
    expect(p?.id).toBe("taiwan strait");
    const senkaku = defensePlaceOf("中国海警船が尖閣諸島周辺に侵入");
    expect(senkaku?.id).toBe("senkaku");
  });

  it("한국·일본 지명도 아는 것만 쓴다", () => {
    expect(defensePlaceOf("국방부, 독도 영유권 기술 관련 항의")).toMatchObject({ id: "dokdo", lat: 37.24, lng: 131.87 });
    expect(defensePlaceOf("北朝鮮のミサイル等関連情報")).toBeNull();
    expect(defensePlaceOf("순안 일대 미사일 발사 징후")).toMatchObject({ id: "sunan" });
  });

  it("명시된 지명이 없거나 나라 이름만 나오면 좌표를 만들지 않는다", () => {
    expect(defensePlaceOf("Joint statement on defence cooperation")).toBeNull();
    expect(defensePlaceOf("Japan and Taiwan hold talks")).toBeNull();
    expect(defensePlaceOf("국방부, 전자책(e-book) 발간")).toBeNull();
    expect(defensePlaceOf("")).toBeNull();
  });

  it("요약에만 지명이 있어도 찾는다", () => {
    expect(defensePlaceOf("PLA activity update", "aircraft entered Taiwan ADIZ and flew near the Taiwan Strait")).toMatchObject({
      id: "taiwan strait",
    });
  });
});
