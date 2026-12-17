import { describe, expect, it } from "vitest";
import { strikeBlast } from "@/lib/strikeBlast";

function ev(title: string, extra?: { body?: string; titleKo?: string; tags?: string[]; lat?: number; lng?: number }) {
  return {
    title,
    body: extra?.body ?? "",
    titleKo: extra?.titleKo,
    bodyKo: "",
    tags: extra?.tags ?? ([] as string[]),
    lat: extra?.lat ?? 31.5,
    lng: extra?.lng ?? 34.45,
  };
}

describe("strikeBlast — 받는 것", () => {
  it("공습이 실제로 맞은 속보", () => {
    expect(strikeBlast(ev("Israeli airstrike kills five in Gaza City"))).toEqual({ kind: "airstrike" });
    expect(strikeBlast(ev("Airstrikes on Rafah hit a residential block"))).toEqual({ kind: "airstrike" });
    expect(strikeBlast(ev("Update", { titleKo: "가자 북부 공습으로 주민 7명 사망" }))).toEqual({ kind: "airstrike" });
    expect(strikeBlast(ev("Update", { titleKo: "이스라엘군이 베이루트 남부를 폭격해 건물이 파괴됐다" }))).toEqual({
      kind: "airstrike",
    });
  });

  it("포격이 실제로 벌어진 속보", () => {
    expect(strikeBlast(ev("Artillery shelling of Pokrovsk kills two civilians"))).toEqual({ kind: "shell" });
    expect(strikeBlast(ev("Update", { titleKo: "하르키우 외곽 포격으로 2명 부상" }))).toEqual({ kind: "shell" });
    expect(strikeBlast(ev("Mortar shells hit a school in Donetsk"))).toEqual({ kind: "shell" });
  });

  it("로켓은 맞았다는 낱말이 있고 전투 낱말이 같이 있을 때만", () => {
    expect(strikeBlast(ev("Hezbollah rockets hit Kiryat Shmona, two wounded"))).toEqual({ kind: "rocket" });
    expect(strikeBlast(ev("Rocket attack on Sderot kills one"))).toEqual({ kind: "rocket" });
  });

  it("폭발은 전투 낱말이 같이 있을 때만", () => {
    expect(strikeBlast(ev("Explosions in Beirut suburbs after Israeli attack"))).toEqual({ kind: "blast" });
    expect(strikeBlast(ev("Update", { titleKo: "러시아 공격 직후 키이우에서 폭발음" }))).toEqual({ kind: "blast" });
    expect(strikeBlast(ev("Blast rocks Mogadishu as militants attack a hotel"))).toEqual({ kind: "blast" });
  });

  it("요격 문장과 겹쳐도 맞은 곳이 적혔으면 받는다", () => {
    expect(strikeBlast(ev("Iron Dome intercepted most rockets but one struck a house in Sderot, killed one"))).toEqual({
      kind: "rocket",
    });
  });
});

describe("strikeBlast — 걸러내는 것", () => {
  it("전투 낱말 없는 폭발은 사고일 수 있어 뺀다", () => {
    expect(strikeBlast(ev("Powerful explosion in Beirut port area"))).toBeNull();
    expect(strikeBlast(ev("Explosions heard in Kyiv"))).toBeNull();
  });

  it("가스·공장·폭죽·불발탄 같은 사고와 처리는 뺀다", () => {
    expect(strikeBlast(ev("Gas explosion at a restaurant kills three, army helps rescue"))).toBeNull();
    expect(strikeBlast(ev("Boiler blast injures workers; military hospital treats them"))).toBeNull();
    expect(strikeBlast(ev("Controlled explosion of unexploded shell near war memorial"))).toBeNull();
    expect(strikeBlast(ev("Update", { titleKo: "가스 폭발 사고, 군 병력 투입" }))).toBeNull();
  });

  it("우주 로켓·스포츠·사이버는 뺀다", () => {
    expect(strikeBlast(ev("SpaceX rocket exploded during test, military satellite lost"))).toBeNull();
    expect(strikeBlast(ev("Rockets hit 20 points in playoff game, army of fans"))).toBeNull();
    expect(strikeBlast(ev("Cyber attack caused explosion of traffic on hospital network"))).toBeNull();
  });

  it("요격·경보·훈련·미확인은 뺀다", () => {
    expect(strikeBlast(ev("Rockets from Gaza intercepted over Ashkelon"))).toBeNull();
    expect(strikeBlast(ev("Rocket sirens sound in Sderot"))).toBeNull();
    expect(strikeBlast(ev("Artillery drill near the border"))).toBeNull();
    expect(strikeBlast(ev("Unconfirmed airstrike on a convoy"))).toBeNull();
  });

  it("예고·위협·주장·기념일은 뺀다", () => {
    expect(strikeBlast(ev("Israel warns of airstrikes on Lebanon"))).toBeNull();
    expect(strikeBlast(ev("Israel will carry out airstrikes on Gaza, killed fighters"))).toBeNull();
    expect(strikeBlast(ev("Moscow claims airstrike destroyed a depot"))).toBeNull();
    expect(strikeBlast(ev("Anniversary of the shelling that killed 40"))).toBeNull();
  });

  it("발사만 하고 맞았다는 말이 없는 로켓은 뺀다", () => {
    expect(strikeBlast(ev("Hamas fires rockets toward Israel"))).toBeNull();
  });

  it("공습이라는 낱말만 있고 일어난 일이 없으면 뺀다", () => {
    expect(strikeBlast(ev("Debate on airstrike policy continues"))).toBeNull();
  });

  it("드론·미사일·유도폭탄이 나오면 기존 판별이 맡으므로 뺀다", () => {
    expect(strikeBlast(ev("Airstrike with guided bombs killed four in Kharkiv"))).toBeNull();
    expect(strikeBlast(ev("Drone attack and shelling hit Kherson, two killed"))).toBeNull();
  });

  it("좌표가 없거나 태그에만 있는 낱말은 뺀다", () => {
    expect(strikeBlast(ev("Airstrike kills five", { lat: Number.NaN }))).toBeNull();
    expect(strikeBlast(ev("Update", { tags: ["airstrike"] }))).toBeNull();
  });
});
