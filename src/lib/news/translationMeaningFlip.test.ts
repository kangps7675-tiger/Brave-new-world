import { describe, expect, it } from "vitest";
import { fixKoreanTranslation, isMeaningFlip, prepareEnglishForKoreanMt } from "@/lib/news/translationKoPostEdit";

/** 뜻이 뒤집히는 오역 정답지 — 2026-12-23 15차 점검 실서버 제목 */
const FLIPPED: Array<[string, string]> = [
  ["Oil retreats from high as Trump rules out Iran strike", "트럼프가 이란 공격을 명령하면서 유가가 최고치 경신"],
  ["Watch Trump Says No Immediate Iran Strike Plan as Tanker Attacks Push Oil Higher", "트럼프, 즉각적인 이란 공격 계획 발표"],
  ["Gold Futures Fall To Rs 1.23 Lakh/10 Grams", "금 선물 1.23라크로 상승"],
  ["Italy Rejects Reports of Eurofighter Transfers to Ukraine", "이탈리아, 유로파이터의 우크라이나 이전 보도"],
];

const CORRECT: Array<[string, string]> = [
  ["European Gas Fluctuates as US Rules Out Immediate Strike on Iran", "미국이 이란에 대한 즉각적인 공격을 배제함에 따라 유럽 가스가 변동합니다"],
  ["Oil Prices Fall as Trump Plays Down Prospect of Imminent Military Action Against Iran", "트럼프가 이란에 대한 임박한 군사 행동 가능성을 무시하면서 유가 하락"],
  ["Watch Trump Says No Immediate Iran Strike Plan as Tanker Attacks Push Oil Higher", "트럼프가 유조선 공격으로 유가가 상승함에 따라 즉각적인이란 공격 계획은 없다고 말한 것을 지켜보십시오."],
  ["Simkus does not think this is the end of ECB rate hikes", "Simkus는 이것이 ECB 금리 인상의 끝이라고 생각하지 않습니다"],
  ["European Stocks Rise for a Fifth Day With Boost From Lower Oil", "유럽 증시는 유가 하락으로 5일 연속 상승"],
  ["Italy Rejects Reports of Eurofighter Transfers to Ukraine", "이탈리아, 유로파이터의 우크라이나 이전 보도 거부"],
  ["Tokyo stocks sag on concerns over US-China chip dispute, oil price rise", "도쿄 증시는 미중 칩 분쟁, 유가 상승 우려로 하락"],
  ["Gold Futures Fall To Rs 1.23 Lakh/10 Grams; Silver Prices Decline", "금 선물은 Rs 1.23 Lakh/10그램으로 하락했습니다. 은 가격 하락"],
  ["Asian Shares Are Mixed After Chip Stocks Sank on Wall Street", "월스트리트에서 칩 주식이 침몰한 후 아시아 주식이 엇갈리고 있습니다"],
  ["Russia Reports 852 Drones Intercepted Overnight", "러시아, 밤새 852대의 드론이 적발됐다고 보고"],
  ["IMF Clears $1.6 Billion for Ukraine, Greenlighting Second, Third Reviews", "IMF, 우크라이나에 16억 달러 승인"],
];

describe("뜻이 뒤집힌 번역 정답지 (15차 점검)", () => {
  it("부정·배제가 빠지거나 오르내림이 거꾸로면 잡는다", () => {
    expect(FLIPPED.filter(([en, ko]) => !isMeaningFlip(en, ko)).map(([en]) => en)).toEqual([]);
  });
  it("제대로 옮긴 번역은 건드리지 않는다", () => {
    expect(CORRECT.filter(([en, ko]) => isMeaningFlip(en, ko)).map(([en]) => en)).toEqual([]);
  });
  it("「Risks Return」은 번역기 전에 「resurface」로 풀고, 캐시된 「회복」은 고친다", () => {
    expect(prepareEnglishForKoreanMt("Rare Earth Shares In Focus As China Supply Risks Return")).toBe(
      "Rare Earth Shares In Focus As China Supply Risks resurface",
    );
    expect(
      fixKoreanTranslation(
        "MP Materials Stock And Other Rare Earth Shares In Focus As China Supply Risks Return",
        "중국 공급 위험이 회복됨에 따라 MP 재료 주식 및 기타 희토류 주식에 집중",
      ),
    ).toBe("중국 공급 위험이 다시 커지면서 MP 재료 주식 및 기타 희토류 주식에 집중");
    expect(prepareEnglishForKoreanMt("US rules out strike; oil retreats from high")).toBe("US excludes strike; oil falls back from high");
  });
});
