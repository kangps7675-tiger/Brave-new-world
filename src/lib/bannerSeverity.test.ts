import { describe, expect, it } from "vitest";
import { BANNER_ALERT_MIN_SEVERITY, bannerSeverity } from "@/lib/bannerSeverity";

const sev = (title: string, text?: string, category?: string) => bannerSeverity({ title, text, category });
const loud = (title: string, text?: string, category?: string) => sev(title, text, category) >= BANNER_ALERT_MIN_SEVERITY;

describe("bannerSeverity — 요란하게 띄울 것", () => {
  it("실제로 벌어진 타격·침공·학살은 최우선(4)이다", () => {
    expect(sev("Russian missile strike kills 12 in Kharkiv")).toBe(4);
    expect(sev("Russian missiles hit Kharkiv power plant")).toBe(4);
    expect(sev("Israeli airstrikes hit Beirut suburb, dozens dead")).toBe(4);
    expect(sev("키이우 미사일 공습으로 5명 사망")).toBe(4);
    expect(sev("러시아, 우크라이나 북부 침공")).toBe(4);
  });

  it("전선의 총격·교전·폭격·피해를 잡는다", () => {
    expect(sev("Heavy gunfire erupts near Avdiivka")).toBe(4);
    expect(sev("Firefight reported on the front line in Zaporizhzhia")).toBe(4);
    expect(sev("Shootout kills three soldiers near border")).toBe(4);
    expect(sev("Troops ambushed on the road to Kherson")).toBe(4);
    expect(sev("Armed clashes reported near the front line")).toBe(4);
    expect(sev("Russian bombing destroys hospital in Sumy")).toBe(4);
    expect(sev("Village shelled near Kharkiv, two wounded")).toBe(4);
    expect(sev("Drone struck oil depot in Bryansk")).toBe(4);
    expect(sev("Missile hit residential building in Kyiv")).toBe(4);
    expect(sev("Russian forces shell Kherson, one dead")).toBe(4);
    expect(sev("Russia hits Kharkiv with glide bombs")).toBe(4);
    expect(sev("Ukraine downs 20 drones over Kyiv")).toBe(4);
    expect(sev("Russia launches barrage of missiles at Kyiv")).toBe(4);
    expect(sev("아브디이우카 인근에서 총격과 교전 발생")).toBe(4);
    expect(sev("러시아군, 하르키우 대규모 포격으로 민간인 피해")).toBe(4);
    expect(sev("전선 마을에 폭탄 떨어져 피해, 드론 격추")).toBe(4);
    expect(sev("키이우에 미사일 공격, 사상자 다수")).toBe(4);
  });

  it("전선 속보(front)는 제목이 평범해도 본문에 실제 타격이 있으면 올린다", () => {
    expect(sev("전선 상황 업데이트", "아브디이우카 인근에서 포격으로 2명 사망", "front")).toBe(4);
    expect(sev("Front line update", "Artillery shelling wounded two civilians near Kupiansk", "front")).toBe(4);
    expect(loud("Front line update", "Military drills continue in the area", "front")).toBe(false);
  });

  it("폭력 테러·핵 실험·북한 탄도미사일은 3이다", () => {
    expect(sev("North Korea conducts nuclear test")).toBe(3);
    expect(sev("Terror attack reported at Kabul market")).toBe(3);
    expect(sev("Suicide bomber targets Kabul cafe")).toBe(3);
    expect(sev("북한, 동해로 탄도미사일 발사")).toBe(3);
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
    expect(sev("Update from the front", undefined, "strike")).toBe(4);
    expect(loud("Update from the front", undefined, "strike")).toBe(true);
  });
});

describe("bannerSeverity — 실제 타격이 없는 지정학 발표는 경보에서 내린다(2)", () => {
  it("무력 없는 봉쇄·통항 중단", () => {
    expect(sev("이란, 호르무즈 해협 봉쇄 선언")).toBe(2);
    expect(sev("호르무즈 통항 중단")).toBe(2);
    expect(sev("Houthis announce blockade of Red Sea shipping")).toBe(2);
    // 실제 공격이 함께 오면 다시 경보 대상이다
    expect(sev("Houthis attack tanker in Red Sea and announce blockade")).toBe(4);
  });

  it("군사교리·핵 사용 원칙 변경", () => {
    expect(sev("Russia revises nuclear doctrine, lowers threshold for use")).toBe(2);
    expect(sev("Japan unveils new national security strategy")).toBe(2);
    expect(sev("북한, 핵 사용 원칙 법령 개정")).toBe(2);
    expect(sev("중국, 국방 전략 백서 새로 공개")).toBe(2);
  });

  it("실제 타격이 없는 신무기 시험·실전배치·전장 첫 사용·개발 발표", () => {
    expect(sev("Russia test-fires new hypersonic missile from Kapustin Yar")).toBe(2);
    expect(sev("Navy commissions first Block V destroyer, enters service")).toBe(2);
    expect(sev("Ukraine's new long-range drone used in combat for the first time")).toBe(2);
    expect(sev("한국, 신형 전투기 실전 배치")).toBe(2);
    expect(sev("Army unveils new loitering munition prototype")).toBe(2);
    // 실제 타격이 함께면 최우선
    expect(sev("Ukrainian drone used in combat for the first time destroys Russian tank")).toBe(4);
  });

  it("폭력 없는 쿠데타·계엄은 내린다 — 폭탄·테러·총격이 함께면 올린다", () => {
    expect(sev("Military coup underway in capital, president detained")).toBe(2);
    expect(sev("대통령, 비상계엄 선포")).toBe(2);
    expect(loud("Coup underway as gunfire erupts in capital")).toBe(true);
    expect(loud("Martial law declared after bombing in capital")).toBe(true);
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

  it("파업·거래 타결·사이버 공격·훈련은 타격으로 읽지 않는다", () => {
    expect(loud("Nurses strike enters second week")).toBe(false);
    expect(loud("US and China strike trade deal")).toBe(false);
    expect(loud("한미, 폭격 훈련 실시")).toBe(false);
    expect(loud("사이버 공격으로 피해 발생")).toBe(false);
    expect(loud("북한 해킹 조직, 금융망 공격")).toBe(false);
    expect(loud("Airstrike alert issued across Ukraine")).toBe(false);
    expect(loud("Shell company tied to sanctions network")).toBe(false);
  });

  it("사이버·소요는 눈에 띄지만 경보까지는 아니다", () => {
    expect(sev("Cyber attack hits ministry networks")).toBe(2);
    expect(sev("Mass protests spread across the capital")).toBe(2);
  });
});
