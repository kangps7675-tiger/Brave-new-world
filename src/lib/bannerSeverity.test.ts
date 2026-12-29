import { describe, expect, it } from "vitest";
import { BANNER_ALERT_MIN_SEVERITY, bannerSeverity } from "@/lib/bannerSeverity";

const sev = (title: string, text?: string, category?: string) => bannerSeverity({ title, text, category });
const loud = (title: string, text?: string, category?: string) => sev(title, text, category) >= BANNER_ALERT_MIN_SEVERITY;

describe("bannerSeverity — 전선 전투·피해·기동은 최우선(4)", () => {
  it("실제로 벌어진 타격·침공·학살은 최우선(4)이다", () => {
    expect(sev("Russian missile strike kills 12 in Kharkiv")).toBe(4);
    expect(sev("Russian missiles hit Kharkiv power plant")).toBe(4);
    expect(sev("Israeli airstrikes hit Beirut suburb, dozens dead")).toBe(4);
    expect(sev("키이우 미사일 공습으로 5명 사망")).toBe(4);
    expect(sev("러시아, 우크라이나 북부 침공")).toBe(4);
    // 거시경제 큰 속보(3)라도 전선 타격이 제목에 있으면 4가 먼저다
    expect(sev("Oil surges 9% after Russian missile attack on refinery")).toBe(4);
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
    expect(sev("Heavy fighting reported near Pokrovsk")).toBe(4);
    expect(sev("Fierce battles continue in Donetsk region")).toBe(4);
    expect(sev("Battle rages near Bakhmut")).toBe(4);
    expect(sev("Ukrainian troops recapture village in Kharkiv region")).toBe(4);
    expect(sev("Russian forces gain ground near Pokrovsk")).toBe(4);
    expect(sev("우크라이나군, 러시아군과 격돌")).toBe(4);
  });

  it("공세·돌격·기습·침투·격전 같은 전선 전투를 잡는다", () => {
    expect(sev("Russian forces launch offensive in Donetsk region")).toBe(4);
    expect(sev("Ukrainian troops storm Russian trench line")).toBe(4);
    expect(sev("Russian assault on Avdiivka repelled")).toBe(4);
    expect(sev("Ukraine incursion deepens in Kursk region")).toBe(4);
    expect(sev("Israeli raid on West Bank refugee camp")).toBe(4);
    expect(sev("러시아군, 동부 전선에서 대규모 공세")).toBe(4);
    expect(sev("우크라이나군, 도네츠크 방향에서 기습 돌격")).toBe(4);
    expect(sev("국경 지역 교전 격화, 기습 침투 시도")).toBe(4);
    expect(sev("아브디이우카에서 격전 벌어져")).toBe(4);
  });

  it("전선 진격·돌파·점령·탈환·후퇴·철수·반격·포위·고립·도하·상륙을 잡는다", () => {
    expect(sev("Russian troops advance in Kursk region")).toBe(4);
    expect(sev("Ukrainian forces advanced toward Tokmak")).toBe(4);
    expect(sev("Russian army pushes forward near Pokrovsk")).toBe(4);
    expect(sev("Ukraine claims breakthrough on southern front")).toBe(4);
    expect(sev("Russian forces captured the village of Klishchiivka")).toBe(4);
    expect(sev("Ukrainian troops seized the bridgehead")).toBe(4);
    expect(sev("Ukrainian forces retook two settlements")).toBe(4);
    expect(sev("Ukrainian forces liberated Kherson")).toBe(4);
    expect(sev("Russian troops retreat from Kherson")).toBe(4);
    expect(sev("Moscow orders withdrawal from the area")).toBe(4);
    expect(sev("Russian forces pulled back from the front line")).toBe(4);
    expect(sev("Ukraine launches counteroffensive in the south")).toBe(4);
    expect(sev("Ukrainian forces counter-attack near Bakhmut")).toBe(4);
    expect(sev("Russian troops encircled near Lyman")).toBe(4);
    expect(sev("Russian forces cut off Ukrainian supply lines")).toBe(4);
    expect(sev("Ukrainian troops cross Dnipro in river crossing operation")).toBe(4);
    expect(sev("Ukrainian marines land in amphibious operation")).toBe(4);
    expect(sev("러시아군, 쿠르스크로 진격")).toBe(4);
    expect(sev("우크라이나군 전선 돌파")).toBe(4);
    expect(sev("러시아군, 마을 점령")).toBe(4);
    expect(sev("우크라이나군 마을 탈환·수복")).toBe(4);
    expect(sev("러시아군 전선 후퇴")).toBe(4);
    expect(sev("병력 철수 결정")).toBe(4);
    expect(sev("우크라이나군 반격 개시")).toBe(4);
    expect(sev("러시아군 포위됐다, 고립")).toBe(4);
    expect(sev("드니프로강 도하 작전")).toBe(4);
    expect(sev("연합군 상륙 작전, 교두보 확보")).toBe(4);
    expect(sev("Russian forces surrounded in Vovchansk")).toBe(4);
    expect(sev("Russian ammunition depot blown up")).toBe(4);
    expect(sev("Russian troops push back Ukrainian forces")).toBe(4);
  });

  it("주요 군사·인프라 표적 피해와 장비 격추·격침·파괴를 잡는다", () => {
    expect(sev("Russian warship sunk in Black Sea")).toBe(4);
    expect(sev("Ukrainian drone hits Russian airbase")).toBe(4);
    expect(sev("Strike on ammunition depot in Bryansk")).toBe(4);
    expect(sev("Russian oil depot in flames after strike")).toBe(4);
    expect(sev("Russian refinery ablaze after drone strike")).toBe(4);
    expect(sev("Attack on power plant knocks out electricity")).toBe(4);
    expect(sev("Bridge hit by missile in Kursk")).toBe(4);
    expect(sev("Ukraine downs Russian jet, pilot shot down")).toBe(4);
    expect(sev("러시아군, 우크라이나 함정 격침")).toBe(4);
    expect(sev("러시아 공군기지 폭격으로 파괴")).toBe(4);
    expect(sev("정유공장 전소")).toBe(4);
  });

  it("전선 속보(front)는 제목이 평범해도 본문에 실제 전투·기동이 있으면 올린다", () => {
    expect(sev("전선 상황 업데이트", "아브디이우카 인근에서 포격으로 2명 사망", "front")).toBe(4);
    expect(sev("Front line update", "Artillery shelling wounded two civilians near Kupiansk", "front")).toBe(4);
    expect(sev("Front line update", "Ukrainian forces advanced near Kupiansk", "front")).toBe(4);
    expect(sev("Front line update", "Russian troops retreat from the village", "front")).toBe(4);
    expect(loud("Front line update", "Military drills continue in the area", "front")).toBe(false);
  });

  it("확인된 큰 타격 분류는 그대로 최우선(4)이다", () => {
    expect(sev("Update from the front", undefined, "strike")).toBe(4);
    expect(loud("Update from the front", undefined, "strike")).toBe(true);
  });
});

describe("bannerSeverity — 기존 중요 지정학 속보는 그대로 3이다", () => {
  it("핵 실험·북한 탄도미사일·테러는 3이다", () => {
    expect(sev("North Korea conducts nuclear test")).toBe(3);
    expect(sev("Terror attack reported at Kabul market")).toBe(3);
    expect(sev("Suicide bomber targets Kabul cafe")).toBe(3);
    expect(sev("북한, 동해로 탄도미사일 발사")).toBe(3);
  });

  it("무력 없는 봉쇄·통항 중단도 3이다 — 실제 공격이 함께 오면 4", () => {
    expect(sev("이란, 호르무즈 해협 봉쇄 선언")).toBe(3);
    expect(sev("호르무즈 통항 중단")).toBe(3);
    expect(sev("Houthis announce blockade of Red Sea shipping")).toBe(3);
    // 실제 공격이 함께 오면 다시 최우선이다
    expect(sev("Houthis attack tanker in Red Sea and announce blockade")).toBe(4);
  });

  it("군사교리·핵 사용 원칙 변경은 3이다", () => {
    expect(sev("Russia revises nuclear doctrine, lowers threshold for use")).toBe(3);
    expect(sev("Japan unveils new national security strategy")).toBe(3);
    expect(sev("북한, 핵 사용 원칙 법령 개정")).toBe(3);
    expect(sev("중국, 국방 전략 백서 새로 공개")).toBe(3);
  });

  it("실제 타격이 없는 신무기 시험·실전배치·전장 첫 사용·개발 발표는 3이다", () => {
    expect(sev("Russia test-fires new hypersonic missile from Kapustin Yar")).toBe(3);
    expect(sev("Navy commissions first Block V destroyer, enters service")).toBe(3);
    expect(sev("Ukraine's new long-range drone used in combat for the first time")).toBe(3);
    expect(sev("한국, 신형 전투기 실전 배치")).toBe(3);
    expect(sev("Army unveils new loitering munition prototype")).toBe(3);
    // 실제 타격이 함께면 최우선
    expect(sev("Ukrainian drone used in combat for the first time destroys Russian tank")).toBe(4);
  });

  it("쿠데타·계엄·인질 사태는 3이다 — 총격·폭격이 함께면 그래도 경보", () => {
    expect(sev("Military coup underway in capital, president detained")).toBe(3);
    expect(sev("대통령, 비상계엄 선포")).toBe(3);
    expect(sev("Hostage crisis ends after negotiations")).toBe(3);
    expect(loud("Coup underway as gunfire erupts in capital")).toBe(true);
    expect(loud("Martial law declared after bombing in capital")).toBe(true);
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

  it("전선 기동·표적 낱말의 다른 뜻은 타격으로 읽지 않는다", () => {
    expect(loud("Protesters stormed parliament over pension reform")).toBe(false);
    expect(loud("Police raid on suspected smuggling ring")).toBe(false);
    expect(loud("Emergency landing at Tokyo airport, no injuries")).toBe(false);
    expect(loud("Amphibious assault exercise begins in the Pacific")).toBe(false);
    expect(loud("Trade talks advance in Geneva")).toBe(false);
    expect(loud("Peace talks advance as both sides meet")).toBe(false);
    expect(loud("Medical breakthrough offers new cancer treatment")).toBe(false);
    expect(loud("Police seized drugs worth $2 million")).toBe(false);
    expect(loud("Suspect captured after manhunt")).toBe(false);
    expect(loud("Country announces withdrawal from peace talks")).toBe(false);
    expect(loud("Stocks pull back as bond yields rise")).toBe(false);
    expect(loud("Oil prices fell back 1% on demand worries")).toBe(false);
    expect(loud("Shares sank after earnings miss")).toBe(false);
    expect(loud("Sunk costs weigh on the project")).toBe(false);
    expect(loud("Oil strikes record high on supply fears")).toBe(false);
    expect(loud("코스피 사상 최고 돌파")).toBe(false);
    expect(loud("러시아 기업 중국 철수")).toBe(false);
    expect(loud("경기 후퇴 우려")).toBe(false);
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

describe("bannerSeverity — 글로벌 탄도미사일 · ICBM 발사는 공식·교차확인만 경보", () => {
  const verified = (title: string, over: Record<string, unknown> = {}) =>
    bannerSeverity({
      title,
      verdict: "likely",
      tier1Confirmed: true,
      independentCount: 1,
      trustTier: 1,
      outletVetted: true,
      source: "Reuters",
      ...over,
    });

  it("공식 국방부·군 발표는 3이다", () => {
    expect(
      verified("Russia test-fires Yars ICBM from Plesetsk", {
        source: "Russian Ministry of Defence",
        trustTier: 3,
        verdict: "nodata",
        tier1Confirmed: false,
        independentCount: 0,
      }),
    ).toBe(3);
    expect(
      verified("북한, 동해로 탄도미사일 발사", {
        source: "합동참모본부",
        trustTier: 3,
        verdict: "nodata",
        tier1Confirmed: false,
        independentCount: 0,
      }),
    ).toBe(3);
  });

  it("Tier 1 외신 교차확인은 3이다", () => {
    expect(
      verified("Russia test-fires Yars ICBM from Plesetsk", {
        verdict: "confirmed",
        tier1Confirmed: true,
        independentCount: 2,
      }),
    ).toBe(3);
  });

  it("단독·미검증·루머·추정은 경보를 세우지 않는다", () => {
    expect(
      verified("Russia test-fires Yars ICBM from Plesetsk", {
        verdict: "solo",
        tier1Confirmed: false,
        independentCount: 1,
      }),
    ).toBe(0);
    expect(
      verified("Houthis test-fire Palestine-2 ballistic missile", {
        source: "SABA",
        trustTier: 3,
        verdict: "solo",
        tier1Confirmed: false,
        independentCount: 1,
      }),
    ).toBe(0);
    expect(
      verified("Report says Russia may test Sarmat ICBM next week", {
        verdict: "confirmed",
        independentCount: 3,
      }),
    ).toBe(0);
  });
});

describe("bannerSeverity — 전선 도시 함락(2026-12-27)", () => {
  it.each([
    "Pokrovsk falls to Russian forces",
    "Fall of Pokrovsk: Ukraine confirms withdrawal",
    "Russia claims full control of Huliaipole",
    "러시아군 포크로우스크 함락",
  ])("경보(4)로 올린다: %s", (title) => {
    expect(bannerSeverity({ title })).toBe(4);
    expect(bannerSeverity({ title })).toBeGreaterThanOrEqual(BANNER_ALERT_MIN_SEVERITY);
  });

  it("시장 기사·가정형·체포 기사는 올리지 않는다", () => {
    expect(bannerSeverity({ title: "Tesla stock falls to record low" })).toBeLessThan(BANNER_ALERT_MIN_SEVERITY);
    expect(bannerSeverity({ title: "Pokrovsk could fall to Russia, analysts warn" })).toBeLessThan(BANNER_ALERT_MIN_SEVERITY);
    expect(bannerSeverity({ title: "Police captured suspect in Kyiv" })).toBeLessThan(BANNER_ALERT_MIN_SEVERITY);
  });
});

describe("bannerSeverity — 본문(bodyKo·요약)만으로 3등급이 열리지 않는다 (2026-12-29)", () => {
  it("평범한 제목에 본문의 핵·미사일·봉쇄 한 줄이 있어도 경보가 아니다", () => {
    expect(loud("IAEA board convenes in Vienna", "A nuclear plant was struck by a drone and shelling continues")).toBe(false);
    expect(loud("Ukraine war: update from the front", "북한이 러시아에 추가 파병…미사일 발사 준비 관측")).toBe(false);
    expect(loud("Japan PM heads to Washington for talks", "Officials discussed a blockade of the strait")).toBe(false);
    expect(loud("Chipmaker reports record quarter", "대만해협 봉쇄 가능성에 공급망 우려 확산")).toBe(false);
    expect(loud("Oil prices rise on demand optimism", "Analysts noted the risk of a nuclear test by North Korea")).toBe(false);
    expect(loud("Talks continue in Geneva", "Terror attack reported at Kabul market")).toBe(false);
  });

  it("NOT_YET_RE는 제목뿐 아니라 판정 대상 글 전체에 적용한다", () => {
    // 제목은 단정적이지만 본문에 «우려·가능성»이 있으면 실제 타격으로 올리지 않는다
    expect(loud("Russian missile strike on Kyiv kills 5", "Officials warn the death toll could rise")).toBe(false);
    expect(loud("Ukraine drone strikes refinery", "가능성 있는 추가 타격 우려")).toBe(false);
    // 본문에도 예고 낱말이 없으면 그대로 4
    expect(sev("Russian missile strike on Kyiv kills 5", "Emergency crews are searching the rubble")).toBe(4);
  });
});

describe("bannerSeverity — 일반 사고·재난의 결과어만으로 4등급(전선 타격)이 열리지 않는다 (2026-12-29)", () => {
  it("해외 사고·재난·가스 폭발은 최우선 경보가 아니다", () => {
    expect(sev("Blast at steel plant kills 3")).toBeLessThan(4);
    expect(sev("Explosion at gold mine in South Africa kills 3")).toBeLessThan(4);
    expect(sev("Gas explosion at apartment block injures 4")).toBeLessThan(4);
    expect(loud("Typhoon leaves 5 dead, thousands without power")).toBe(false);
    expect(loud("태풍 피해로 5명 사망, 주민 대피")).toBe(false);
    expect(sev("Factory fire kills 2, damage estimated at $5 million")).toBeLessThan(4);
  });

  it("군사 표적·교전 주체가 함께 있으면 결과어도 4등급이다", () => {
    expect(sev("Ukrainian drone destroys Russian tank")).toBe(4);
    expect(sev("Russian strike on military depot destroys ammunition")).toBe(4);
    expect(sev("Explosion at Russian airbase, 3 killed")).toBe(4);
    expect(sev("Russian troops killed in missile attack on depot")).toBe(4);
    expect(sev("북한군 부대 공격으로 전사자 발생")).toBe(4);
  });
});

