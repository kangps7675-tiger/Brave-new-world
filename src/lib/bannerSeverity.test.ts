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

  it("신무기 시험·실전배치·전장 첫 사용·개발 발표", () => {
    expect(loud("Russia test-fires new hypersonic missile from Kapustin Yar")).toBe(true);
    expect(loud("Navy commissions first Block V destroyer, enters service")).toBe(true);
    expect(loud("Ukraine's new long-range drone used in combat for the first time")).toBe(true);
    expect(loud("한국, 신형 전투기 실전 배치")).toBe(true);
    expect(loud("Army unveils new loitering munition prototype")).toBe(true);
  });

  it("군사교리·핵 사용 원칙 변경", () => {
    expect(loud("Russia revises nuclear doctrine, lowers threshold for use")).toBe(true);
    expect(loud("Japan unveils new national security strategy")).toBe(true);
    expect(loud("북한, 핵 사용 원칙 법령 개정")).toBe(true);
    expect(loud("중국, 국방 전략 백서 새로 공개")).toBe(true);
  });

  it("거시경제 큰 속보: 금리 결정·긴급 조치·디폴트·뱅크런·거래 정지", () => {
    expect(loud("Fed cuts interest rates by 25 basis points")).toBe(true);
    expect(loud("ECB holds rates steady, warns on inflation")).toBe(true);
    expect(loud("연준, 기준금리 0.25%p 인하")).toBe(true);
    expect(loud("한국은행 기준금리 동결")).toBe(true);
    expect(loud("Fed announces emergency rate cut")).toBe(true);
    expect(loud("Sovereign default declared as bond payment missed")).toBe(true);
    expect(loud("Regional bank run spreads, trading halted in shares")).toBe(true);
    expect(loud("코스피 서킷브레이커 발동")).toBe(true);
    expect(loud("Oil surges 9% to record as supply cut announced")).toBe(true);
    expect(loud("BOJ leaves rates unchanged as expected")).toBe(true);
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

  it("거시경제라도 시황·전망·예고 기사는 경보가 아니다", () => {
    expect(loud("Dow Jones falls 320 points as Treasury yields climb")).toBe(false);
    expect(loud("Nvidia earnings beat estimates as data center revenue jumps")).toBe(false);
    expect(loud("Fed expected to cut rates next week, markets bet")).toBe(false);
    expect(loud("연준 금리 결정 앞두고 증시 관망")).toBe(false);
    expect(loud("Fed to cut rates in March, economists say")).toBe(false);
    expect(loud("Oil rises 1.2% on supply worries")).toBe(false);
  });

  it("교리 낱말만 있고 바뀐 일이 없으면 경보가 아니다", () => {
    expect(loud("Think tank debates military doctrine at conference")).toBe(false);
  });

  it("신무기라도 계획·전망 제목이면 경보가 아니다", () => {
    expect(loud("Navy plans to commission new destroyer next year")).toBe(false);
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

  it("사이버·소요는 눈에 띄지만 경보까지는 아니다", () => {
    expect(sev("Cyber attack hits ministry networks")).toBe(2);
    expect(sev("Mass protests spread across the capital")).toBe(2);
  });
});

describe("bannerSeverity — 국책·전략 인프라 대형 투자(금색 경보)", () => {
  it("데이터센터 착공·소버린 AI 클라우드는 심각도 3이다", () => {
    expect(sev("Meta breaks ground on $2 billion AI data center in Louisiana")).toBe(3);
    expect(sev("Oracle begins construction of 1GW AI data center campus in Texas")).toBe(3);
    expect(sev("Stargate breaks ground on $500 billion AI gigafactory in Texas")).toBe(3);
    expect(sev("정부, AI 데이터센터 10조원 투자 확정")).toBe(3);
    expect(sev("Saudi Arabia launches sovereign AI cloud with $10 billion PIF backing")).toBe(3);
  });

  it("CHIPS Act·반도체 보조금 지급은 심각도 3이다", () => {
    expect(sev("Commerce awards Micron $6.1 billion under CHIPS Act")).toBe(3);
    expect(sev("EU approves €10 billion subsidy for semiconductor fab in Dresden")).toBe(3);
    expect(sev("미국, 삼성전자 반도체 보조금 6조원 승인")).toBe(3);
  });

  it("국부펀드 인프라 계약·원전/전력망 수주는 심각도 3이다", () => {
    expect(sev("Saudi PIF signs $50 billion agreement to build AI data centers")).toBe(3);
    expect(sev("Mubadala commits $10 billion to subsea cable network")).toBe(3);
    expect(sev("Korea signs contract to build two SMR reactors in Czech Republic worth 24 trillion won")).toBe(3);
    expect(sev("두산에너빌리티, 체코 원전 24조원 수주")).toBe(3);
  });

  it("루머·검토·전망과 주가 반응 기사는 경보가 아니다", () => {
    expect(loud("Samsung may build $10 billion chip plant in Texas")).toBe(false);
    expect(loud("EU considering $5 billion CHIPS Act subsidy")).toBe(false);
    expect(loud("PIF in talks to invest $50 billion in AI data centers")).toBe(false);
    expect(loud("정부, AI 데이터센터 10조원 투자 검토 중")).toBe(false);
    expect(loud("국내 반도체 보조금 5조원 전망")).toBe(false);
    expect(loud("Chip stocks surge on CHIPS Act optimism")).toBe(false);
    expect(loud("TSMC shares rise as AI data center demand grows")).toBe(false);
    expect(loud("반도체주 급등… CHIPS Act 수혜 기대감")).toBe(false);
  });
});
