import { describe, expect, it } from "vitest";
import {
  LAND_CONTINENT_LABEL,
  activityTitle,
  LAND_CONTINENT_ORDER,
  LAND_GROUP_LABEL,
  LAND_GROUP_ORDER,
  classifyLandText,
  continentForCountry,
  continentFromLatLng,
  countryNameFor,
  dedupeActivities,
  detectCountry,
  groupForCountry,
  landNewsText,
  matchedWords,
  pointInPolygons,
  polygonBBox,
  sortActivities,
  totalizeActivities,
  type LandActivityItem,
} from "@/lib/land/landMilitaryActivity";

describe("classifyLandText — 육상인지 해상인지", () => {
  it("지상 교전·포격 기사를 육상 활동으로 본다", () => {
    const r = classifyLandText("Ukrainian artillery shelled Russian positions near Donetsk, officials say");
    expect(r.land).toBe(true);
    expect(r.kind).toBe("strike");
  });

  it("한국어 기사도 같은 기준으로 본다", () => {
    const r = classifyLandText("북한이 서부전선에서 포격 훈련을 실시했다");
    expect(r.land).toBe(true);
    expect(r.kind).toBe("exercise");
  });

  it("해군·함정 기사만 있으면 버린다", () => {
    const r = classifyLandText("US Navy destroyer conducts freedom of navigation transit in the strait");
    expect(r.land).toBe(false);
    expect(r.navalOnly).toBe(true);
  });

  it("해상 낱말과 육상 낱말이 함께 있으면 육상으로 남긴다", () => {
    const r = classifyLandText("Drone strike hit the naval port, damaging warehouses and troops");
    expect(r.land).toBe(true);
    expect(r.kind).toBe("strike");
  });

  it("야생·스포츠처럼 군사 낱말이 섞인 기사는 버린다", () => {
    const r = classifyLandText("호랑이를 쫓으려 드론과 특수 부대를 배치했습니다");
    expect(r.land).toBe(false);
  });

  it("유조선·해협 기사는 육상이 아니다", () => {
    const r = classifyLandText("유조선이 호르무즈 해협에서 기뢰에 충돌해 화재가 발생했다");
    expect(r.land).toBe(false);
  });

  it("바다 낱말이 있어도 포격·진격이 있으면 육상으로 남긴다", () => {
    const r = classifyLandText("흑해함대 기지에 포격, 병력 이동 이어져");
    expect(r.land).toBe(true);
  });

  it("사이버 훈련은 육상 군사활동이 아니다", () => {
    const r = classifyLandText("정부 사이버 보안 훈련에 1000개 기관 참여");
    expect(r.land).toBe(false);
  });

  it("군사와 무관한 기사는 육상도 해상도 아니다", () => {
    const r = classifyLandText("Quarterly earnings beat expectations at the retail chain");
    expect(r.land).toBe(false);
    expect(r.navalOnly).toBe(false);
  });

  it("종류를 하나로 고른다 — 훈련이 여러 번 나오면 훈련", () => {
    const r = classifyLandText("Joint drill and live-fire exercise with troops and tanks begins");
    expect(r.kind).toBe("exercise");
  });

  it("국경 충돌을 공습과 구분한다", () => {
    const r = classifyLandText("Border clash erupts between the two armies along the frontier");
    expect(r.kind).toBe("border-clash");
  });

  it("방공·요격 기사를 공습과 구분한다", () => {
    const r = classifyLandText("Air defense intercepts drones over the capital, army says");
    expect(r.kind).toBe("air-defense");
  });
});

describe("matchedWords", () => {
  it("영문은 낱말 경계로 찾는다 — pla가 plans에 걸리지 않는다", () => {
    expect(matchedWords("military plans unveiled", ["pla"])).toEqual([]);
    expect(matchedWords("PLA troops moved", ["pla"])).toEqual(["pla"]);
  });

  it("한글은 그대로 찾는다", () => {
    expect(matchedWords("국경 부근에서 교전", ["교전"])).toEqual(["교전"]);
  });
});

describe("detectCountry — 글에서 나라 찾기", () => {
  it("영문 기사에서 나라를 찾는다", () => {
    const hit = detectCountry("Russian troops advanced near Kharkiv, Ukraine says");
    expect(hit?.iso3).toBe("UKR");
  });

  it("한글 기사에서 나라를 찾는다", () => {
    const hit = detectCountry("이스라엘군이 가자지구 북부에서 지상 작전을 확대했다");
    expect(hit?.iso3).toBe("ISR");
  });

  it("수도 이름만 있어도 나라를 찾는다", () => {
    const hit = detectCountry("Explosions reported in Kyiv overnight");
    expect(hit?.iso3).toBe("UKR");
  });

  it("나라가 없으면 null — 추측하지 않는다", () => {
    expect(detectCountry("Ceasefire talks resume in Geneva")).toBeNull();
  });

  it("여러 나라가 나오면 더 많이 언급된 쪽을 고른다", () => {
    const hit = detectCountry("North Korea sent troops; Ukraine says North Korea and Russia coordinate");
    expect(hit?.iso3).toBe("PRK");
  });
});

describe("groupForCountry — 국가 묶음", () => {
  it("요청한 주요국은 각자 칸으로 간다", () => {
    expect(groupForCountry("USA")).toBe("us");
    expect(groupForCountry("RUS")).toBe("russia");
    expect(groupForCountry("UKR")).toBe("ukraine");
    expect(groupForCountry("CHN")).toBe("china");
    expect(groupForCountry("KOR")).toBe("south-korea");
    expect(groupForCountry("PRK")).toBe("north-korea");
    expect(groupForCountry("JPN")).toBe("japan");
    expect(groupForCountry("ISR")).toBe("israel");
    expect(groupForCountry("IRN")).toBe("iran");
    expect(groupForCountry("IND")).toBe("india");
  });

  it("유럽·나토 회원국은 한 칸에 모은다", () => {
    expect(groupForCountry("POL")).toBe("europe-nato");
    expect(groupForCountry("FRA")).toBe("europe-nato");
    expect(groupForCountry("FIN")).toBe("europe-nato");
  });

  it("그 밖의 나라는 기타, 코드가 없으면 국가 미상", () => {
    expect(groupForCountry("BRA")).toBe("other");
    expect(groupForCountry(null)).toBe("unknown");
    expect(groupForCountry("ZZZ")).toBe("unknown");
  });
});

describe("대륙 판정", () => {
  it("좌표로 6대주를 가른다", () => {
    expect(continentFromLatLng(37.56, 126.97)).toBe("asia");
    expect(continentFromLatLng(50.45, 30.52)).toBe("europe");
    expect(continentFromLatLng(-1.29, 36.82)).toBe("africa");
    expect(continentFromLatLng(38.9, -77.03)).toBe("north-america");
    expect(continentFromLatLng(-34.6, -58.38)).toBe("south-america");
    expect(continentFromLatLng(-33.86, 151.2)).toBe("oceania");
  });

  it("바다 한가운데면 null — 대륙을 지어내지 않는다", () => {
    expect(continentFromLatLng(0, -140)).toBeNull();
    expect(continentFromLatLng(-70, 20)).toBeNull();
  });

  it("나라 코드로도 대륙을 안다", () => {
    expect(continentForCountry("KOR")).toBe("asia");
    expect(continentForCountry("AUS")).toBe("oceania");
    expect(continentForCountry("BRA")).toBe("south-america");
    expect(continentForCountry(null)).toBeNull();
  });

  it("6대주 이름은 한국어·영어를 다 갖는다", () => {
    expect(LAND_CONTINENT_ORDER).toHaveLength(6);
    for (const id of LAND_CONTINENT_ORDER) {
      expect(LAND_CONTINENT_LABEL[id].ko.length).toBeGreaterThan(0);
      expect(LAND_CONTINENT_LABEL[id].en.length).toBeGreaterThan(0);
    }
  });
});

describe("나라 이름", () => {
  it("사전에 있으면 관용 표기", () => {
    expect(countryNameFor("PRK")?.ko).toBe("북한");
  });

  it("사전에 없으면 Intl 표기 — 코드를 그대로 두지 않는다", () => {
    const name = countryNameFor("SWE");
    expect(name?.ko).toBeTruthy();
    expect(name?.en).toBeTruthy();
  });
});

describe("폴리곤 판정 — 좌표가 어느 나라 땅인가", () => {
  const square: number[][][] = [
    [
      [126, 37],
      [128, 37],
      [128, 39],
      [126, 39],
      [126, 37],
    ],
  ];

  it("상자를 계산한다", () => {
    expect(polygonBBox([square])).toEqual({ minLat: 37, maxLat: 39, minLng: 126, maxLng: 128 });
  });

  it("안쪽 점을 잡고 바깥 점은 놓친다", () => {
    expect(pointInPolygons(127, 38, [square])).toBe(true);
    expect(pointInPolygons(130, 38, [square])).toBe(false);
  });

  it("구멍 안의 점은 그 나라 땅이 아니다", () => {
    const withHole: number[][][] = [
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 0],
      ],
      [
        [4, 4],
        [6, 4],
        [6, 6],
        [4, 6],
        [4, 4],
      ],
    ];
    expect(pointInPolygons(1, 1, [withHole])).toBe(true);
    expect(pointInPolygons(5, 5, [withHole])).toBe(false);
  });
});

function item(over: Partial<LandActivityItem>): LandActivityItem {
  return {
    id: "x",
    title: "t",
    summary: null,
    url: null,
    publisher: null,
    publishedAt: "2026-12-10T00:00:00Z",
    lat: null,
    lng: null,
    placeLabel: null,
    precision: "country",
    continent: "asia",
    countryIso3: "KOR",
    countryName: { ko: "한국", en: "South Korea" },
    group: "south-korea",
    kind: "other",
    source: "news",
    evidence: null,
    ...over,
  };
}

describe("activityTitle — 화면 언어에 맞는 제목", () => {
  it("한국어면 번역 제목을 먼저 쓴다", () => {
    expect(activityTitle({ title: "Russia strikes Kyiv", titleKo: "러시아, 키이우 공습" }, "ko")).toBe(
      "러시아, 키이우 공습",
    );
  });

  it("번역이 없으면 원문, 영어면 원문", () => {
    expect(activityTitle({ title: "Russia strikes Kyiv", titleKo: null }, "ko")).toBe("Russia strikes Kyiv");
    expect(activityTitle({ title: "Russia strikes Kyiv", titleKo: "러시아, 키이우 공습" }, "en")).toBe(
      "Russia strikes Kyiv",
    );
  });

  it("영어면 titleEn을 먼저 쓴다 — 외국어 원문 대신 번역 제목", () => {
    expect(
      activityTitle(
        { title: "러시아, 키이우 공습", titleKo: "러시아, 키이우 공습", titleEn: "Russia strikes Kyiv" },
        "en",
      ),
    ).toBe("Russia strikes Kyiv");
    // titleEn이 없으면 원문 그대로(지어내지 않는다)
    expect(activityTitle({ title: "러시아, 키이우 공습", titleKo: "러시아, 키이우 공습" }, "en")).toBe(
      "러시아, 키이우 공습",
    );
  });
});

describe("집계·정리", () => {
  it("같은 출처의 같은 제목은 한 건으로 접는다", () => {
    const items = [
      item({ id: "a", title: "Shelling near the border", source: "news" }),
      item({ id: "b", title: "shelling near the border!", source: "news" }),
      item({ id: "c", title: "Shelling near the border", source: "telegram" }),
    ];
    expect(dedupeActivities(items)).toHaveLength(2);
  });

  it("새 소식이 위로 온다", () => {
    const items = [
      item({ id: "old", publishedAt: "2026-12-01T00:00:00Z" }),
      item({ id: "new", publishedAt: "2026-12-10T00:00:00Z" }),
    ];
    expect(sortActivities(items).map((x) => x.id)).toEqual(["new", "old"]);
  });

  it("대륙·국가별 숫자와 좌표 있는 건수를 센다", () => {
    const totals = totalizeActivities([
      item({ id: "a", continent: "asia", group: "china", lat: 30, lng: 120 }),
      item({ id: "b", continent: "europe", group: "ukraine", lat: 50, lng: 30 }),
      item({ id: "c", continent: null, group: "unknown" }),
    ]);
    expect(totals.items).toBe(3);
    expect(totals.located).toBe(2);
    expect(totals.continents.asia).toBe(1);
    expect(totals.continents.oceania).toBe(0);
    expect(totals.groups.unknown).toBe(1);
  });

  it("13개 국가 묶음 모두 이름이 있다", () => {
    for (const id of LAND_GROUP_ORDER) {
      expect(LAND_GROUP_LABEL[id].ko.length).toBeGreaterThan(0);
    }
  });
});

describe("landNewsText — 분류 입력 범위", () => {
  it("제목·한국어 제목·요약까지만 넣고 본문(bodyKo)은 보지 않는다", () => {
    const entry = {
      title: "Ceasefire holds in border town",
      titleKo: "국경 마을 휴전 유지",
      summary: "양측 대표가 회담에 나섰다",
      bodyKo: "드론 공습과 포격이 이어졌다고 현지 매체가 전했다",
    };
    const text = landNewsText(entry);
    expect(text).toContain("Ceasefire holds in border town");
    expect(text).toContain("국경 마을 휴전 유지");
    expect(text).toContain("양측 대표가 회담에 나섰다");
    expect(text).not.toContain("포격");
    expect(text).not.toContain("드론");
    // 본문에 강한 낱말이 있어도 분류는 거짓이 된다
    expect(classifyLandText(text, { title: entry.title, titleKo: entry.titleKo }).land).toBe(false);
  });
});

describe("classifyLandText — 상-5 오탐 차단", () => {
  it("다의어 거짓친구를 육상 활동으로 읽지 않는다", () => {
    expect(classifyLandText("기습 폭우로 서울 침수 피해 속출").land).toBe(false);
    expect(classifyLandText("전선 화재로 아파트 정전").land).toBe(false);
    expect(classifyLandText("NFL interception leads to a touchdown").land).toBe(false);
    expect(classifyLandText("인력 동원해 대규모 행사 지원").land).toBe(false);
    expect(classifyLandText("전투 게임 신작 출시").land).toBe(false);
    expect(classifyLandText("NFL offensive line dominates the game").land).toBe(false);
  });

  it("해설·칼럼·분석·정책·장비 소개 기사는 뺀다", () => {
    const scmp = "How China is boosting combat edge with new PLA joint drill data-sharing system";
    expect(classifyLandText(scmp, { title: scmp }).land).toBe(false);
    const reveal = "What China's new PLA drill reveals about its data-sharing";
    expect(classifyLandText(reveal, { title: reveal }).land).toBe(false);
    const korean = "중국군 훈련의 의미 분석";
    expect(classifyLandText(korean, { title: korean }).land).toBe(false);
    const opinion = "Opinion | Why the war in Ukraine matters";
    expect(classifyLandText(opinion, { title: opinion }).land).toBe(false);
    expect(
      classifyLandText("Ukraine troops shelled Russian positions", {
        title: "Ukraine troops shelled Russian positions",
        link: "https://www.example.com/opinion/why-ukraine-matters",
      }).land,
    ).toBe(false);
    const policy = "Pentagon budget plan boosts troops data-sharing system";
    expect(classifyLandText(policy, { title: policy }).land).toBe(false);
  });

  it("약한 낱말만으로는 land·kind를 승격하지 않는다", () => {
    const r = classifyLandText("Ukraine drone military exercise drills continue");
    expect(r.land).toBe(false);
    expect(r.kind).toBe("other");
  });

  it("정상 육상 활동 기사는 계속 통과한다 — 오차단 0", () => {
    expect(classifyLandText("러시아군이 동부 전선에서 기습 공격을 가했다").land).toBe(true);
    expect(classifyLandText("우크라이나군, 포격으로 러시아 진지 타격").land).toBe(true);
    expect(classifyLandText("우크라이나 포병이 러시아 진지를 포격했다").kind).toBe("strike");
    const northKorea = classifyLandText("북한이 서부전선에서 포격 훈련을 실시했다");
    expect(northKorea.land).toBe(true);
    expect(northKorea.kind).toBe("exercise");
  });
});
