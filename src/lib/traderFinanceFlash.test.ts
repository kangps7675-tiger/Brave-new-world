import { describe, expect, it } from "vitest";
import { isTraderFinanceFlash, type TraderFinanceFlashInput } from "@/lib/traderFinanceFlash";

function item(partial: Partial<TraderFinanceFlashInput> & Pick<TraderFinanceFlashInput, "id" | "title">): TraderFinanceFlashInput {
  return {
    source: "Reuters",
    pubDate: "2026-12-28T03:00:00.000Z",
    ...partial,
  };
}

describe("3 시장 FLASH — 금융·거시·시장 속보만 통과", () => {
  it.each([
    ["Fed cuts interest rates by 50 basis points", "중앙은행·금리 인하"],
    ["ECB holds rates steady as inflation cools", "중앙은행·금리 동결·물가"],
    ["BOJ raises interest rates to 1%", "중앙은행·금리 인상"],
    ["US CPI rises 0.4% in November", "미국 소비자물가"],
    ["US nonfarm payrolls beat forecasts", "고용 지표(NFP)"],
    ["US GDP growth slows to 1.2%", "성장률(GDP)"],
    ["S&P 500 plunges 7% triggering circuit breaker", "증시 급락·서킷브레이커"],
    ["Treasury yields surge after Fed decision", "국채 수익률"],
    ["US dollar index hits a record high", "달러 지수"],
    ["Bank of Japan intervenes in the yen market", "환율 개입"],
    ["Oil surges 8% after tanker attack in Strait of Hormuz", "유가 급등·호르무즈"],
    ["Hormuz tanker disruption sends freight rates soaring", "해협 공급 차질·운임"],
    ["Suez Canal traffic plunges after ship attacks", "수에즈 통항 차질"],
    ["OPEC+ agrees to cut crude output by 2 million barrels a day", "OPEC 감산"],
    ["Natural gas prices jump as LNG supply tightens", "가스·LNG 공급"],
    ["Gold hits a record high as investors seek safety", "금값 사상 최고"],
    ["US imposes 25% tariffs on Chinese goods", "관세"],
    ["EU agrees new sanctions on Russian oil exports", "제재"],
    ["US expands export controls on AI chips", "수출통제"],
    ["Moody's downgrades US credit rating", "신용등급 강등"],
    ["Argentina sovereign default fears grow", "국가 디폴트"],
    ["Regional bank run fears deepen after collapse", "뱅크런"],
    ["Nvidia earnings beat estimates as shares surge", "실적·주가 급등"],
    ["Microsoft announces $69 billion acquisition of Activision", "M&A"],
    ["Bitcoin tops $100,000 as crypto rally accelerates", "암호화폐"],
    ["Ukrainian hryvnia falls to record low", "환율 급락(도시 함락 낱말과 겹쳐도 금융)"],
    ["Polymarket odds surge on Fed rate cut market", "예측시장"],
    // 한국어
    ["연준, 기준금리 0.5%p 인하", "연준·기준금리 인하"],
    ["미국 소비자물가 3.4% 상승…인플레이션 재점화", "소비자물가"],
    ["코스피 급락…서킷브레이커 발동", "코스피·서킷브레이커"],
    ["유가 급등, 호르무즈 유조선 피격", "유가 급등·호르무즈 유조선"],
    ["미국, 중국산 전기차에 관세 100% 부과", "관세"],
    ["러시아산 원유 제재 강화", "원유 제재"],
    ["엔비디아 분기 실적 발표…영업이익 급증", "분기 실적"],
    ["원·달러 환율 1,400원 돌파", "원달러 환율"],
    ["금값 사상 최고…구리·은값도 강세", "금값"],
  ])("통과 — %s (%s)", (title) => {
    expect(isTraderFinanceFlash(item({ id: "p", title }))).toBe(true);
  });

  it("거시·시장·에너지 맥락이 없는 전선 교전·도시 함락·드론·사상자·군사 이동·체포·외교는 제외한다", () => {
    const excluded = [
      "Russian missile strike on Kyiv kills 5",
      "Pokrovsk falls to Russian forces",
      "North Korea conducts nuclear test",
      "Houthi drone hits ship in Red Sea",
      "Houthi missile hits US warship in Red Sea",
      "Two killed in Russian shelling of Kherson",
      "Ukraine claims capture of village in Donetsk",
      "Taiwan detects 40 Chinese aircraft near median line",
      "Israel and Hamas agree to ceasefire talks",
      "Foreign ministers meet in Geneva for ceasefire talks",
      "Russian drone strikes Ukrainian energy infrastructure",
      "Police arrest suspect in Berlin Christmas market attack",
      "US will send $500 million in military aid to Ukraine",
      // 한국어
      "러시아군, 포크로우스크 함락",
      "러시아, 키이우 미사일 공습으로 5명 사망",
      "북한, 동해상으로 탄도미사일 발사",
      "이스라엘-하마스 휴전 협상 재개",
      "미국, 우크라이나에 3억 달러 군사 지원",
      "우크라이나군, 동부 전선에서 후퇴",
      "홍해 화물선에 미사일 공격…선원 2명 부상",
      "서울 시장, 물류 창고 화재 현장 점검",
    ];
    for (const title of excluded) {
      expect(isTraderFinanceFlash(item({ id: `x-${title}`, title })), title).toBe(false);
    }
  });

  it("복합 케이스 — 호르무즈 유조선 피격 + 유가 급등은 통과, 유조선 피격은 유조선 disruption으로 통과, 일반 화물선·전쟁함 피격은 제외", () => {
    expect(isTraderFinanceFlash(item({ id: "c1", title: "Iranian tanker hit in Strait of Hormuz; oil surges 8%" }))).toBe(true);
    expect(isTraderFinanceFlash(item({ id: "c2", title: "호르무즈 유조선 피격 여파로 유가 8% 급등" }))).toBe(true);
    expect(isTraderFinanceFlash(item({ id: "c3", title: "Tanker hit in Strait of Hormuz" }))).toBe(true);
    expect(isTraderFinanceFlash(item({ id: "c4", title: "호르무즈 해협서 유조선 피격" }))).toBe(true);
    expect(isTraderFinanceFlash(item({ id: "c5", title: "Houthi drone hits cargo ship in Red Sea" }))).toBe(false);
    expect(isTraderFinanceFlash(item({ id: "c6", title: "Houthi missile hits US warship in Red Sea" }))).toBe(false);
  });

  it("기존 분류 필드(경제 피드·경제 장르 enum·경제 카테고리)만 있어도 통과한다", () => {
    expect(isTraderFinanceFlash(item({ id: "g1", title: "White House issues a statement", feedTopic: "economy", econGenre: "macro" }))).toBe(true);
    expect(isTraderFinanceFlash(item({ id: "g2", title: "White House issues a statement", econGenre: "markets" }))).toBe(true);
    expect(isTraderFinanceFlash(item({ id: "g3", title: "White House issues a statement", econGenre: "energy" }))).toBe(true);
    expect(isTraderFinanceFlash(item({ id: "g4", title: "White House issues a statement", category: "Economy" }))).toBe(true);
    expect(isTraderFinanceFlash(item({ id: "g5", title: "White House issues a statement", category: "Markets" }))).toBe(true);
    // 국방·정치 카테고리는 통과 근거가 아니다
    expect(isTraderFinanceFlash(item({ id: "g6", title: "Military exercise announced", category: "Defense" }))).toBe(false);
  });

  it("예측시장 직접 연결(polymarketLinked)은 금융 낱말이 없어도 통과한다", () => {
    const linked = item({ id: "linked-1", title: "Iran closes its airspace to all flights" });
    expect(isTraderFinanceFlash(linked)).toBe(false);
    expect(isTraderFinanceFlash(linked, { linkedIds: new Set(["linked-1"]) })).toBe(true);
    // 다른 id가 연결돼 있어도 이 기사를 통과시키지 않는다
    expect(isTraderFinanceFlash(linked, { linkedIds: new Set(["other"]) })).toBe(false);
  });

  it("자료가 비었으면 통과하지 않는다", () => {
    expect(isTraderFinanceFlash(null)).toBe(false);
    expect(isTraderFinanceFlash(item({ id: "empty", title: "   " }))).toBe(false);
  });

  it("«fed up»·«급등» 단독·번역 본문(bodyKo)은 금융 Flash 근거가 아니다 (2026-12-29)", () => {
    // «fed» 맨낱말은 «fed up»에 걸렸다 — the Fed·Federal Reserve·FOMC만 인정한다
    expect(isTraderFinanceFlash(item({ id: "f1", title: "Shoppers are fed up with shrinkflation" }))).toBe(false);
    expect(isTraderFinanceFlash(item({ id: "f2", title: "Voters fed up with slow recovery" }))).toBe(false);
    // «급등·급락»은 시장 주어가 함께 있어야 한다
    expect(isTraderFinanceFlash(item({ id: "f3", title: "서울 아파트 분양가 급등" }))).toBe(false);
    expect(isTraderFinanceFlash(item({ id: "f4", title: "지역 축제 방문객 급등" }))).toBe(false);
    // 번역 본문(bodyKo)만의 유가·금리 문구는 보지 않는다
    expect(
      isTraderFinanceFlash(
        item({
          id: "f5",
          title: "White House issues a statement",
          bodyKo: "연준이 기준금리를 인하하고 유가가 급등했다",
        }),
      ),
    ).toBe(false);
    // 정상 회귀 — 시장 주어가 있는 급등/급락, the Fed·FOMC 문구는 그대로 통과
    expect(isTraderFinanceFlash(item({ id: "ok1", title: "The Fed signals slower cuts" }))).toBe(true);
    expect(isTraderFinanceFlash(item({ id: "ok2", title: "FOMC minutes show split on rates" }))).toBe(true);
    expect(isTraderFinanceFlash(item({ id: "ok3", title: "비트코인 급등…사상 최고" }))).toBe(true);
  });
});
