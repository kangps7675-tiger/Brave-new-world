import { describe, expect, it } from "vitest";
import { fixKoreanTranslation, prepareEnglishForKoreanMt } from "./translationKoPostEdit";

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

  it("군사 맥락의 그냥 strike(s)도 파업이 아니라 공습이다", () => {
    expect(fixKoreanTranslation("Russian strikes hit Odesa, killing 3", "러시아 파업이 오데사를 강타, 3명 사망")).toBe(
      "러시아 공습이 오데사를 강타, 3명 사망",
    );
    expect(fixKoreanTranslation("Israeli strike kills 12 in Gaza", "이스라엘 파업으로 가자지구에서 12명 사망")).toBe(
      "이스라엘 공습으로 가자지구에서 12명 사망",
    );
  });

  it("노동 쟁의 낱말이 있으면 군사 낱말이 있어도 파업을 그대로 둔다", () => {
    expect(
      fixKoreanTranslation("Dockworkers strike over wages as army deploys at port", "항만 노동자 임금 파업, 군 투입"),
    ).toBe("항만 노동자 임금 파업, 군 투입");
    expect(fixKoreanTranslation("Teachers strike enters second week", "교사 파업 2주째")).toBe("교사 파업 2주째");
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

  it("러-우 전쟁 기사의 DPR(도네츠크인민공화국)을 북한 이름으로 옮긴 것을 바로잡는다", () => {
    // 2026-12-17 심층 보고서에 실제로 나간 TASS 기사 제목
    expect(
      fixKoreanTranslation(
        "DPR reports 16 shelling attacks by Ukrainian troops, six injured in past day",
        "조선민주주의인민공화국(DPR)은 지난 하루 동안 우크라이나군의 16차례 포격 공격을 가해 6명이 사망했다고 보도했다.",
      ),
    ).toBe("도네츠크인민공화국(DPR)은 지난 하루 동안 우크라이나군의 16차례 포격 공격을 가해 6명이 사망했다고 보도했다.");
    expect(fixKoreanTranslation("Shelling in the DPR", "북한에서 포격")).toBe("도네츠크인민공화국에서 포격");
  });

  it("번역문에 DPR·LPR 약어만 남았으면 처음 한 번 풀어 쓴다", () => {
    expect(fixKoreanTranslation("DPR says DPR forces held", "DPR, DPR 부대가 지켰다고 밝혀")).toBe(
      "도네츠크인민공화국(DPR), DPR 부대가 지켰다고 밝혀",
    );
    expect(fixKoreanTranslation("LPR reports shelling", "LPR, 포격 보고")).toBe("루한스크인민공화국(LPR), 포격 보고");
  });

  it("LPR을 라오스로 옮긴 것과 루간스크 표기를 바로잡는다", () => {
    expect(fixKoreanTranslation("LPR head visits Moscow", "라오스 인민민주공화국 수장, 모스크바 방문")).toBe(
      "루한스크인민공화국 수장, 모스크바 방문",
    );
    expect(fixKoreanTranslation("Drone attack on Lugansk", "루간스크에 드론 공격")).toBe("루한스크에 드론 공격");
  });

  it("북한·라오스 기사는 건드리지 않는다", () => {
    const nk = "조선민주주의인민공화국(DPRK), 미사일 발사";
    expect(fixKoreanTranslation("DPRK launches missile", nk)).toBe(nk);
    const nk2 = "북한, DPR 기술 이전 의혹";
    expect(fixKoreanTranslation("North Korea denies DPR tech transfer", nk2)).toBe(nk2);
    const lao = "라오스 인민민주공화국, 댐 준공";
    expect(fixKoreanTranslation("Lao PDR opens dam", lao)).toBe(lao);
  });

  it("공식 문서 번역문의 직역투·과도한 피동을 고친다", () => {
    expect(
      fixKoreanTranslation(
        "The Security Council urges all parties to implement the resolution.",
        "안보리는 모든 당사자들이 결의를 이행할 것을 촉구한다.",
      ),
    ).toBe("안보리는 모든 당사자들이 결의를 이행하도록 촉구한다.");
    expect(
      fixKoreanTranslation(
        "Statement on the situation in Ukraine",
        "우크라이나 상황에 관한 성명",
      ),
    ).toBe("우크라이나 상황에 대한 성명");
    expect(
      fixKoreanTranslation(
        "The facility was damaged by strikes.",
        "그 시설은 공습에 의해 파괴되어졌다.",
      ),
    ).toBe("그 시설은 공습으로 파괴되었다.");
    expect(
      fixKoreanTranslation(
        "The mandate is extended.",
        "임무 기간은 연장되어집니다.",
      ),
    ).toBe("임무 기간은 연장됩니다.");
    expect(fixKoreanTranslation("Matters discussed at the meeting", "회의에 있어서 논의된 사안")).toBe(
      "회의에서 논의된 사안",
    );
    expect(fixKoreanTranslation("Matters discussed at the meeting", "회의에 있어서는 논의된 사안")).toBe(
      "회의에서는 논의된 사안",
    );
  });

  it("영어 어순·번역투를 한국어 어문에 맞게 다듬는다", () => {
    // "need to …" → "…할 필요가 있습니다"를 "…해야 합니다"로
    expect(fixKoreanTranslation("U.S. officials need to verify the report", "미국 관리들은 보고서를 확인할 필요가 있습니다")).toBe(
      "미국 관리들은 보고서를 확인해야 합니다",
    );
    // "is located in" → "위치해 있습니다"를 "있습니다"로
    expect(fixKoreanTranslation("The base is located in Djibouti", "기지는 지부티에 위치해 있습니다")).toBe(
      "기지는 지부티에 있습니다",
    );
    expect(fixKoreanTranslation("Troops located near the border", "국경 근처에 위치한 병력")).toBe(
      "국경 근처에 있는 병력",
    );
    // "due to" → "로 인해"를 "때문에"로
    expect(fixKoreanTranslation("Flights halted due to strikes", "공습으로 인해 항공편이 중단됐다")).toBe(
      "공습 때문에 항공편이 중단됐다",
    );
    // 문장 첫머리의 군더더기 주어 "그것은" 생략
    expect(fixKoreanTranslation("It is a warning sign", "그것은 경고 신호입니다")).toBe("경고 신호입니다");
    // "through" → "을 통해/를 통해"를 받침에 맞는 "으로/로"로
    expect(fixKoreanTranslation("Resolved through talks", "대화를 통해 해결됐다")).toBe("대화로 해결됐다");
    expect(fixKoreanTranslation("Seized through force", "무력을 통해 빼앗았다")).toBe("무력으로 빼앗았다");
    // 군더더기 피동 "되어 있는" → "된" (의문형은 그대로)
    expect(fixKoreanTranslation("Forces deployed on the border", "국경에 배치되어 있는 병력")).toBe(
      "국경에 배치된 병력",
    );
    expect(fixKoreanTranslation("Check whether it was forged", "위조되어 있는지 확인하라")).toBe(
      "위조되어 있는지 확인하라",
    );
    // "~에 의해" 피동은 행위·사건 명사일 때 "~로"로 바꾸고, 기관·사람이 주체면 그대로 둔다
    expect(fixKoreanTranslation("Drone shot down by a missile", "드론이 미사일에 의해 격추되었다")).toBe(
      "드론이 미사일로 격추되었다",
    );
    expect(fixKoreanTranslation("The bill was passed by the government", "법안은 정부에 의해 통과되었다")).toBe(
      "법안은 정부에 의해 통과되었다",
    );
  });
});

describe("연합뉴스 영문판 「Lee」 (2026-12-23 12차 점검)", () => {
  it("제목 머리 「Lee」는 이 대통령으로 옮긴다", () => {
    expect(fixKoreanTranslation("Lee visits frontline unit", "이 최전방부대 방문")).toBe("이 대통령 최전방부대 방문");
  });
  it("다른 이씨 이름과 이미 맞게 옮긴 것은 그대로 둔다", () => {
    expect(fixKoreanTranslation("Lee Jae Myung appoints aide", "이재명, 측근 임명")).toBe("이재명, 측근 임명");
    expect(fixKoreanTranslation("Lee Sang-min resigns", "이 상민 사퇴")).toBe("이 상민 사퇴");
    expect(fixKoreanTranslation("Lee visits frontline unit", "이재명 대통령, 최전방부대 방문")).toBe("이재명 대통령, 최전방부대 방문");
  });
});

describe("전쟁 일수 (2026-12-23 13차 점검)", () => {
  it("「N Days of」가 연도로 옮겨지면 일수로 고친다", () => {
    expect(
      fixKoreanTranslation("1764 Days of russia-Ukraine War – russian Casualties in Ukraine", "1764년 러시아-우크라이나 전쟁 – 우크라이나의 러시아 사상자"),
    ).toBe("1764일째 러시아-우크라이나 전쟁 – 우크라이나의 러시아 사상자");
    expect(fixKoreanTranslation("1764 Days of War", "전쟁 1764일")).toBe("전쟁 1764일");
  });
});

describe("14차 점검 오역", () => {
  it("출처 표기 「: Ministry」, 「surprise build」, 「decapitated」", () => {
    expect(
      fixKoreanTranslation(
        "Taiwan chipmakers to comply with tighter US export controls on advanced AI chips: Ministry",
        "대만 칩 제조사들은 첨단 AI 칩에 대한 미국의 더욱 엄격한 수출 통제를 준수할 것입니다: 교육부",
      ),
    ).toBe("대만 칩 제조사들은 첨단 AI 칩에 대한 미국의 더욱 엄격한 수출 통제를 준수할 것입니다: 주무 부처");
    expect(
      fixKoreanTranslation(
        "Natural Gas and Oil Forecast: Brent Turns Back at $91.61 as API Shows Surprise Build",
        "천연 가스 및 석유 전망: 브렌트유는 API가 놀라운 상승세를 보여주면서 $91.61로 반등했습니다",
      ),
    ).toBe("천연 가스 및 석유 전망: 브렌트유는 API가 예상 밖 재고 증가를 발표하면서 $91.61로 반등했습니다");
    expect(
      fixKoreanTranslation(
        "Tesla facing wrongful death lawsuit after Illinois doctor decapitated in Autopilot crash",
        "일리노이 주 의사가 오토파일럿 충돌로 목을 베자 테슬라, 부당 사망 소송에 직면",
      ),
    ).toBe("일리노이 주 의사가 오토파일럿 충돌로 숨지자 테슬라, 부당 사망 소송에 직면");
  });
  it("「: Ministry」를 번역기가 특정 부처로 지어내면 「당국」으로 둔다(15차 점검)", () => {
    expect(
      fixKoreanTranslation(
        "Taiwan chipmakers to comply with tighter US export controls on advanced AI chips: Ministry",
        "대만 칩 제조사들은 첨단 AI 칩에 대한 미국의 더욱 엄격한 수출 통제를 준수할 것이라고 국방부가 밝혔습니다.",
      ),
    ).toBe("대만 칩 제조사들은 첨단 AI 칩에 대한 미국의 더욱 엄격한 수출 통제를 준수할 것이라고 당국이 밝혔습니다.");
    expect(fixKoreanTranslation("Prices to rise: Ministry", "가격이 오를 것이라고 정부가 밝혔습니다")).toBe("가격이 오를 것이라고 정부가 밝혔습니다");
  });
  it("번역기에 넣기 전 용어집을 적용한다", () => {
    expect(prepareEnglishForKoreanMt("Brent Turns Back as API Shows Surprise Build")).toBe("Brent Turns Back as API Shows unexpected inventory increase");
    expect(prepareEnglishForKoreanMt("Taiwan chipmakers to comply: Ministry")).toBe("Taiwan chipmakers to comply: the ministry said");
  });
});
