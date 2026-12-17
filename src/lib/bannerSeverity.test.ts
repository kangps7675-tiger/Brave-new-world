import { describe, expect, it } from "vitest";
import { BANNER_ALERT_MIN_SEVERITY, bannerSeverity } from "@/lib/bannerSeverity";

const sev = (title: string, text?: string, category?: string) => bannerSeverity({ title, text, category });
const loud = (title: string, text?: string, category?: string) => sev(title, text, category) >= BANNER_ALERT_MIN_SEVERITY;

describe("bannerSeverity — 요란하게 띄울 것", () => {
  it("실제로 벌어진 타격·침공·학살", () => {
    expect(loud("Russian missile strike kills 12 in Kharkiv")).toBe(true);
    expect(loud("Russian missiles hit Kharkiv power plant")).toBe(true);
    expect(loud("Israeli airstrikes hit Beirut suburb, dozens dead")).toBe(true);
    expect(loud("키이우 미사일 공습으로 5명 사망")).toBe(true);
    expect(loud("러시아, 우크라이나 북부 침공")).toBe(true);
  });

  it("봉쇄·통항 중단", () => {
    expect(loud("이란, 호르무즈 해협 봉쇄 선언")).toBe(true);
    expect(loud("호르무즈 통항 중단")).toBe(true);
    expect(loud("Houthis announce blockade of Red Sea shipping")).toBe(true);
  });

  it("핵 실험·경보, 쿠데타·계엄·테러, 북한 탄도미사일", () => {
    expect(loud("North Korea conducts nuclear test")).toBe(true);
    expect(loud("Military coup underway in capital, president detained")).toBe(true);
    expect(loud("대통령, 비상계엄 선포")).toBe(true);
    expect(loud("북한, 동해로 탄도미사일 발사")).toBe(true);
  });

  it("확인된 큰 타격 분류는 그대로 요란하다", () => {
    expect(loud("Update from the front", undefined, "strike")).toBe(true);
  });
});

describe("bannerSeverity — 띄우지 않을 것", () => {
  it("외교·훈련·선거·무역은 경보가 아니다", () => {
    expect(loud("미국과 중국, 무역 협상 재개에 합의")).toBe(false);
    expect(loud("한미 연합 훈련 시작")).toBe(false);
    expect(loud("Opposition candidate announces presidential bid")).toBe(false);
    expect(loud("Iran nuclear talks resume in Vienna")).toBe(false);
  });

  it("경고·위협·가능성처럼 아직 안 벌어진 이야기는 경보가 아니다", () => {
    expect(loud("Israel warns of airstrikes on Lebanon")).toBe(false);
    expect(loud("Russia threatens missile strike on Kyiv")).toBe(false);
    expect(loud("이란, 호르무즈 봉쇄 가능성 경고")).toBe(false);
  });

  it("스포츠·연예·사설·일상 포격은 0이다", () => {
    expect(sev("Football star scores in missile-like free kick")).toBe(0);
    expect(sev("Opinion: why airstrikes will not end the war")).toBe(0);
    expect(sev("Routine shelling reported along the line")).toBe(0);
  });

  it("본문에만 타격 낱말이 있고 제목은 평범하면 경보가 아니다", () => {
    expect(loud("Offensive remarks hit stocks", "The offensive tweet was hit by backlash")).toBe(false);
    expect(loud("Trade talks continue", "Last year an airstrike killed ten, officials recalled")).toBe(false);
  });

  it("사이버·소요·신무기는 눈에 띄지만 경보까지는 아니다", () => {
    expect(sev("Cyber attack hits ministry networks")).toBe(2);
    expect(sev("Mass protests spread across the capital")).toBe(2);
  });
});
