import { describe, expect, it } from "vitest";
import { classifyDomesticNonSecurityNoise, isOffTopicNewsItem } from "@/lib/news/domesticNonSecurityNoise";

/** 2026-12-20 2차 점검에서 「검증됨」 목록에 앉아 있던 주제 밖 기사 꼴 */
describe("주제 밖 기사", () => {
  it("발행처 칸이 review인 맛집 기사를 뺀다", () => {
    expect(
      isOffTopicNewsItem({ title: "This Tel Aviv spot serves the city's juiciest burger", publisher: "review" }),
    ).toBe(true);
  });

  it("카테고리가 없어도 버거집 리뷰 꼴이면 뺀다", () => {
    expect(classifyDomesticNonSecurityNoise("Restaurant review: we tried the new kosher burger joint in Jerusalem")).toBe(
      "review",
    );
  });

  it("인도 크리켓 기사는 속보 후보뿐 아니라 목록에서도 빠진다", () => {
    expect(isOffTopicNewsItem({ title: "India beat South Africa by 7 wickets in second T20I" })).toBe(true);
  });

  it("유타 데이터센터 세금 감면 기사를 뺀다", () => {
    expect(
      classifyDomesticNonSecurityNoise("Utah lawmakers weigh new tax breaks for data centers as power demand grows"),
    ).toBe("local-tax");
  });

  it("라마트간 전기자전거 부상 기사를 뺀다", () => {
    expect(classifyDomesticNonSecurityNoise("E-bike rider seriously injured in Ramat Gan")).toBe("accident");
  });

  it("전쟁 낱말이 있으면 남긴다", () => {
    expect(isOffTopicNewsItem({ title: "Drone strike hits restaurant in Kharkiv, 4 killed" })).toBe(false);
    expect(isOffTopicNewsItem({ title: "Russia raises taxes to fund war effort" })).toBe(false);
    expect(isOffTopicNewsItem({ title: "Iran sanctions bill passes as lawmakers weigh tax credits" })).toBe(false);
  });
});
