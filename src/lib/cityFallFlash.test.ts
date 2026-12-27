import { describe, expect, it } from "vitest";
import { isCityFallText } from "./cityFallFlash";

describe("isCityFallText — 전선 도시 함락·장악", () => {
  it.each([
    ["Pokrovsk falls to Russian forces", "Pokrovsk falls to Russian forces"],
    ["Fall of Pokrovsk: Ukraine confirms withdrawal", "Ukraine army confirms withdrawal"],
    ["Russia claims full control of Huliaipole", "Russia claims full control of Huliaipole"],
    ["Rebels take control of the city of Aleppo", "Rebels take control of the city of Aleppo"],
    ["M23 fighters overrun Uvira", "M23 fighters overrun Uvira"],
    ["러시아군 포크로우스크 함락", "러시아군 포크로우스크 함락"],
    ["반군, 도시 완전 장악", "반군이 도시를 완전 장악했다"],
  ])("함락으로 읽는다: %s", (title, blob) => {
    expect(isCityFallText(title, blob)).toBe(true);
  });

  it.each([
    ["Tesla stock falls to record low", "Tesla stock falls to record low as forces of the market"],
    ["Oil falls to $60 as war fears ease", "Oil falls to $60 as war fears ease"],
    ["Pokrovsk could fall to Russia, analysts warn", "Russian forces advance on Pokrovsk"],
    ["Authorities retake control of prison after riot", "Troops deployed to prison"],
    ["Investor takes control of company board", "army of lawyers"],
    ["Shares fall to 3% below target", "military spending"],
  ])("함락으로 읽지 않는다: %s", (title, blob) => {
    expect(isCityFallText(title, blob)).toBe(false);
  });

  it("무장 세력·전선 맥락이 제목에도 본문에도 없으면 함락이 아니다", () => {
    expect(isCityFallText("Village falls to winter storm", "Village falls to winter storm")).toBe(false);
  });

  it("미확인·가정·경고 제목은 뺀다", () => {
    expect(isCityFallText("Unconfirmed: city falls to rebels", "rebels")).toBe(false);
    expect(isCityFallText("도시 함락 우려, 러시아군 접근", "러시아군")).toBe(false);
  });
});
