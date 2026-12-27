import { describe, expect, it } from "vitest";
import { isOffTopicNewsItem } from "@/lib/news/domesticNonSecurityNoise";
import { isEconomySoftNoise } from "@/lib/news/economyGenres";
import { fixKoreanTranslation, isKnownMistranslation } from "@/lib/news/translationKoPostEdit";

describe("32차: 저장된 번역에도 고침이 먹는다", () => {
  it("트레이더 관용구", () => {
    expect(fixKoreanTranslation("If Anthropic and Broadcom Are Both Worth $2 Trillion, Alphabet Stock Is a Screaming Buy", "Alphabet 주식은 비명을 지르는 매수입니다")).toBe("Alphabet 주식은 강력 매수입니다");
    expect(fixKoreanTranslation("Michael Burry Sold His Nvidia Stake, and He's Building a New Position in This AI Chip Stock Instead", "대신 이 AI 칩 주식에서 새로운 위치를 구축하고 있습니다")).toBe("대신 이 AI 칩 주식에서 새 지분을 사들이고 있습니다");
    expect(fixKoreanTranslation("Silver Price Today $42.45: Fed Minutes After Holiday Bounce", "오늘 은 가격 $42.45: 휴일 반등 후 Fed 분")).toBe("오늘 은 가격 $42.45: 휴일 반등 후 연준 의사록");
    expect(fixKoreanTranslation("Economist projects continued FDI growth for Indonesia in 2027", "이코노미스트 프로젝트는 2027년에도 인도네시아의 FDI 성장을 이어갈 것입니다.")).toBe("이코노미스트 전망: 2027년에도 인도네시아의 FDI 성장을 이어갈 것입니다.");
    expect(fixKoreanTranslation("Iran can cover state payroll without oil", "이란은 석유 없이도 주정부 급여를 충당할 수 있다")).toBe("이란은 석유 없이도 공무원 급여를 충당할 수 있다");
    expect(fixKoreanTranslation("TSMC Still Owns the Bottleneck", "TSMC는 여전히 병목 현상을 겪고 있습니다")).toBe("TSMC는 여전히 병목을 쥐고 있습니다");
    expect(fixKoreanTranslation("Nvidia Takes On Its Own Customers as Stock Plunges 41% From Peak", "Nvidia는 주가가 정점에서 41% 급락하면서 자체 고객을 확보했습니다.")).toBe("Nvidia는 주가가 정점에서 41% 급락하면서 자사 고객과 경쟁에 나섰습니다.");
  });
  it("앞선 규칙이 깨 놓은 캐시 되돌리기", () => {
    expect(fixKoreanTranslation("The crash was attributed to an engine shortage", "엔진 부족 때문이원인으로 봤습니다")).toBe("엔진 부족 때문이라고 봤습니다");
    expect(fixKoreanTranslation("Ziv Burns, spokesman for Otzma Yehudit chairman Itamar Ben Gvir, was arrested", "오츠마 예후디트 벤그비르(Otzma Yehudit 벤그비르) 회장")).toBe("오츠마 예후디트 벤그비르(Otzma Yehudit Ben Gvir) 회장");
    expect(fixKoreanTranslation("Itamar Ben Gvir called", "벤그비르(벤그비르) 회장")).toBe("벤그비르 회장");
    expect(fixKoreanTranslation("Otzma Yehudit chairman Itamar Ben Gvir", "오츠마 예후디트 이타마르 벤 그비르(Otzma Yehudit Itamar Ben Gvir) 회장")).toBe("오츠마 예후디트 벤그비르(Otzma Yehudit Itamar Ben Gvir) 회장");
  });
  it("다시 번역할 캐시", () => {
    expect(isKnownMistranslation("Israel denies abandoning Syrian Druze", "이스라엘, 시리아 드루즈파를 버리고")).toBe(true);
    expect(isKnownMistranslation("Israel denies abandoning Syrian Druze", "이스라엘, 시리아 드루즈파를 버렸다는 주장 부인")).toBe(false);
    expect(isKnownMistranslation("Gold hits IDR 2.479 million per gram", "금, 그램당 IDR 2479백만 기록")).toBe(true);
  });
});

describe("32차: 무관 기사", () => {
  it("JPost 생활·역사 섹션", () => {
    expect(isOffTopicNewsItem({ title: "From fleeing the Nazis to center stage", link: "https://www.jpost.com/diaspora/article-919500", feedTopic: "defense" })).toBe(true);
    expect(isOffTopicNewsItem({ title: "Rediscovering Amy Levy", link: "https://www.jpost.com/history/article-919501", feedTopic: "defense" })).toBe(true);
    expect(isOffTopicNewsItem({ title: "Hezbollah fires rockets at northern Israel", link: "https://www.jpost.com/israel-news/article-919502", feedTopic: "defense" })).toBe(false);
  });
  it("방송 홍보 영상", () => {
    expect(isEconomySoftNoise("Watch Nathan Sales reacts to Iran's threats against the US - The Big Weekend Show")).toBe(true);
  });
});
