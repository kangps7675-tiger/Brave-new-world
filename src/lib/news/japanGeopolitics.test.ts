import { describe, expect, it } from "vitest";
import { isJapanGeopoliticsNews } from "@/lib/news/japanGeopolitics";

describe("일본 지정학 필터 — 소문자 plan(계획) 오탐 차단", () => {
  it("경기부양·관광 «plan» 기사는 지정학이 아니다", () => {
    expect(isJapanGeopoliticsNews("Japan unveils $200 billion stimulus plan to boost growth")).toBe(
      false,
    );
    expect(isJapanGeopoliticsNews("Japan's tourism plan aims to double visitors")).toBe(false);
    expect(isJapanGeopoliticsNews("Japan BOJ keeps rates steady")).toBe(false);
  });

  it("중국 해군 PLAN(대문자 약어)은 군사 문맥과 함께면 지정학으로 남는다", () => {
    expect(isJapanGeopoliticsNews("China's PLAN Navy holds drills near Taiwan")).toBe(true);
    expect(isJapanGeopoliticsNews("PLAN ships spotted near Senkaku")).toBe(true);
    expect(isJapanGeopoliticsNews("Japan defense paper warns of PLAN expansion")).toBe(true);
  });

  it("일본 + 안보 토픽 회귀는 그대로 통과한다", () => {
    expect(isJapanGeopoliticsNews("Japan, US hold joint missile defense exercise")).toBe(true);
    expect(isJapanGeopoliticsNews("일본 자위대, 오키나와 미사일 배치 강화")).toBe(true);
    expect(isJapanGeopoliticsNews("Japan Self-Defense Forces deploy PAC-3 near Okinawa")).toBe(true);
  });
});
