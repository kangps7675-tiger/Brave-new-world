import { describe, expect, it } from "vitest";
import { fixKoreanTranslation } from "./translationKoPostEdit";

describe("번역 후처리 — 흔한 오역", () => {
  it("outlets(보도 매체)를 매장으로 옮긴 것을 매체로 되돌린다", () => {
    expect(
      fixKoreanTranslation(
        "Mohammed Bin Salman Cancels G20 Summit Trip: 8 outlets compared",
        "모하메드 빈 살만, G20 정상회담 취소: 8개 매장 비교",
      ),
    ).toBe("모하메드 빈 살만, G20 정상회담 취소: 8개 매체 비교");
    expect(
      fixKoreanTranslation(
        "IRGC Says It Seized Third US Underwater Drone: how 13 outlets framed it",
        "IRGC, 미국의 세 번째 수중 드론 압수: 13개 매장에서 이를 프레임에 넣은 방법",
      ),
    ).toBe("IRGC, 미국의 세 번째 수중 드론 압수: 13개 매체에서 이를 프레임에 넣은 방법");
  });

  it("소매·매장 기사라면 매장을 그대로 둔다", () => {
    const ko = "스타벅스, 전국 8개 매장 비교 이벤트";
    expect(fixKoreanTranslation("Starbucks compares 8 retail outlets", ko)).toBe(ko);
  });

  it("Kingdom of the Netherlands를 네트워크 왕국으로 옮긴 것을 바로잡는다", () => {
    expect(
      fixKoreanTranslation(
        "Joint Statement by the State of Qatar and the Kingdom of the Netherlands",
        "카타르 국가와 네트워크 왕국의 공동 성명",
      ),
    ).toBe("카타르 국가와 네덜란드 왕국의 공동 성명");
  });

  it("네트워크 기사에서 네트워크는 건드리지 않는다", () => {
    const ko = "네덜란드, 네트워크 침해 사고 조사";
    expect(fixKoreanTranslation("Netherlands probes network breach", ko)).toBe(ko);
  });

  it("국가 이름 Turkey·Jordan과 공습(strike)을 구분한다", () => {
    expect(fixKoreanTranslation("Turkey backs Ukraine drone deal", "칠면조, 우크라이나 드론 거래 지지")).toBe(
      "튀르키예, 우크라이나 드론 거래 지지",
    );
    expect(fixKoreanTranslation("Jordan hosts Syria talks", "조던, 시리아 회담 개최")).toBe("요르단, 시리아 회담 개최");
    expect(fixKoreanTranslation("Israel carries out airstrike in Beirut", "이스라엘, 베이루트에서 파업 실시")).toBe(
      "이스라엘, 베이루트에서 공습 실시",
    );
    expect(fixKoreanTranslation("Union workers strike at port", "항만에서 노동자 파업")).toBe("항만에서 노동자 파업");
  });

  it("우크라이나 지명은 러시아식 표기를 우크라이나어 발음으로 되돌린다", () => {
    expect(fixKoreanTranslation("🏍 Київщина: реактивний…", "🏍 키예프 지역: 반응성...")).toBe("🏍 키이우 지역: 제트...");
    expect(fixKoreanTranslation("🏍 Чернігівщина:…", "🏍 체르니히프 지역:...")).toBe("🏍 체르니히우 지역:...");
    expect(fixKoreanTranslation("Kharkiv shelled overnight", "하리코프 야간 포격")).toBe("하르키우 야간 포격");
  });

  it("영문 Kiev 표기도 고치고, 원문에 단서가 없는 낱말은 손대지 않는다", () => {
    expect(fixKoreanTranslation("Kiev Pechersk Lavra tour", "키예프 동굴 수도원")).toBe("키이우 동굴 수도원");
    expect(fixKoreanTranslation("Chemical reaction rate", "반응성 높은 물질")).toBe("반응성 높은 물질");
  });

  it("원문에 단서가 없으면 번역문을 손대지 않는다", () => {
    expect(fixKoreanTranslation("Iranian female weightlifter sets three records", "이란 여자 역도 선수 3개 기록")).toBe(
      "이란 여자 역도 선수 3개 기록",
    );
  });
});
