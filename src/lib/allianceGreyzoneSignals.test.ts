import { describe, expect, it } from "vitest";
import {
  ALLIANCE_GREYZONE_BADGE,
  ALLIANCE_GREYZONE_CHIP,
  ALLIANCE_GREYZONE_EMPTY,
  ALLIANCE_GREYZONE_PHASE_LABEL,
  ALLIANCE_GREYZONE_THEATER_SYMBOLS,
  detectAllianceGreyzoneSignal,
  matchGreyzoneMarketLinks,
  pickAllianceGreyzoneSignals,
  type AllianceGreyzoneInput,
} from "@/lib/allianceGreyzoneSignals";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiMarket } from "@/lib/kalshi/types";

const reuters = (title: string, extra: Partial<AllianceGreyzoneInput> = {}): AllianceGreyzoneInput => ({
  title,
  link: "https://www.reuters.com/world/europe/report-2026-12-20/",
  source: "Reuters",
  publisher: "Reuters",
  trustTier: 1,
  outletVetted: true,
  ...extra,
});

const SPECULATION_OR_ADVICE_RE =
  /\b(?:analysts?|experts?|could|might|fears?|concerns?|opinion|forecast|outlook|invest|buy|sell|recommend)\b|가능성|우려|전망|추측|투자\s*권유|매수|매도|추천/i;

describe("회색지대 드론·영공/ADIZ 침범 신호 (갈래 A)", () => {
  it("공항 상공 미확인 드론 출현·운항 중단을 잡는다", () => {
    const sig = detectAllianceGreyzoneSignal(
      reuters("Unidentified drones spotted over Oslo airport, flights suspended"),
    );
    expect(sig).not.toBeNull();
    expect(sig!.kind).toBe("greyzone_drone_incursion");
    expect(sig!.matchedRule).toBe("greyzone:drone_infrastructure");
    expect(sig!.severity).toBe("high");
    expect(sig!.badgeKo).toBe("회색지대 영공·드론");
    expect(sig!.badgeEn).toBe(ALLIANCE_GREYZONE_BADGE.greyzone_drone_incursion.en);
    expect(sig!.sourceUrl).toContain("reuters.com");
  });

  it("원전·군기지 상공 드론 출현을 잡는다", () => {
    const nuke = detectAllianceGreyzoneSignal(
      reuters("Unidentified drones sighted over nuclear plant in Finland, operator says"),
    );
    expect(nuke?.kind).toBe("greyzone_drone_incursion");
    expect(nuke?.matchedRule).toBe("greyzone:drone_infrastructure");

    const base = detectAllianceGreyzoneSignal(
      reuters("Drones detected over US military base in Germany, flights halted"),
    );
    expect(base?.kind).toBe("greyzone_drone_incursion");
  });

  it("비교전국 영공 침범을 잡는다 (airspace violation)", () => {
    const sig = detectAllianceGreyzoneSignal(
      reuters("Russian drone violated Romanian airspace, NATO jets scrambled"),
    );
    expect(sig?.kind).toBe("greyzone_drone_incursion");
    expect(sig?.matchedRule).toBe("greyzone:airspace_violation");
    expect(sig?.severity).toBe("high");
  });

  it("ADIZ 월선·진입을 잡는다 (영공 침범과 구분)", () => {
    const sig = detectAllianceGreyzoneSignal(
      reuters("Chinese drones entered Japan's ADIZ, fighter jets scrambled"),
    );
    expect(sig?.kind).toBe("greyzone_drone_incursion");
    expect(sig?.matchedRule).toBe("greyzone:adiz_incursion");
    expect(sig?.severity).toBe("elevated");
  });

  it("한국어 영공 침범·ADIZ·미확인 드론 제목도 잡는다", () => {
    const airspace = detectAllianceGreyzoneSignal({
      title: "북한 무인기, 서해 NLL 인근 영공 침범",
      link: "https://www.yna.co.kr/view/AKR202612200001",
      source: "연합뉴스",
      publisher: "연합뉴스",
      trustTier: 1,
    });
    expect(airspace?.kind).toBe("greyzone_drone_incursion");
    expect(airspace?.matchedRule).toBe("greyzone:airspace_violation");

    const adiz = detectAllianceGreyzoneSignal({
      title: "중국 군용기, 한국 방공식별구역 진입",
      link: "https://www.yna.co.kr/view/AKR202612200002",
      source: "연합뉴스",
      trustTier: 1,
    });
    expect(adiz?.matchedRule).toBe("greyzone:adiz_incursion");

    const drone = detectAllianceGreyzoneSignal({
      title: "미확인 드론, 인천공항 상공 출현…운항 중단",
      link: "https://www.yna.co.kr/view/AKR202612200003",
      source: "연합뉴스",
      trustTier: 1,
    });
    expect(drone?.matchedRule).toBe("greyzone:drone_infrastructure");
  });

  it("일반 전장 드론 공습(Belgorod·frontline FPV)은 제외한다", () => {
    expect(
      detectAllianceGreyzoneSignal(
        reuters("Russian air defenses down drones over Belgorod region, officials say"),
      ),
    ).toBeNull();
    expect(
      detectAllianceGreyzoneSignal(
        reuters("Frontline FPV drones destroy Ukrainian tank near Pokrovsk"),
      ),
    ).toBeNull();
  });

  it("전장 지역 인프라 타격(Shahed·공항 폐쇄)은 회색지대로 세지 않는다", () => {
    expect(
      detectAllianceGreyzoneSignal(
        reuters("Shahed drones strike Odesa port, airport closed, Ukraine says"),
      ),
    ).toBeNull();
    expect(
      detectAllianceGreyzoneSignal(
        reuters("Russian drone attack hits Kyiv power plant, officials say"),
      ),
    ).toBeNull();
  });

  it("일반 민항기 지연·날씨 기사는 제외한다", () => {
    expect(
      detectAllianceGreyzoneSignal(reuters("Flights delayed at Incheon airport due to heavy snow")),
    ).toBeNull();
    expect(
      detectAllianceGreyzoneSignal(reuters("Civil aircraft diverted after engine failure")),
    ).toBeNull();
  });
});

describe("동맹 조약·NATO 4·5조 공식 발동 신호 (갈래 B)", () => {
  it("NATO 4조 협의 공식 요청을 잡는다", () => {
    const sig = detectAllianceGreyzoneSignal(
      reuters("Poland formally requests NATO Article 4 consultations after drone incursion"),
    );
    expect(sig?.kind).toBe("alliance_treaty_trigger");
    expect(sig?.matchedRule).toBe("alliance:nato_article_4");
    expect(sig?.severity).toBe("high");
    expect(sig?.badgeKo).toBe("동맹 조약·NATO 4·5조");
  });

  it("NATO 5조 발동을 최고 등급으로 잡는다", () => {
    const sig = detectAllianceGreyzoneSignal(
      reuters("NATO invokes Article 5 after deadly attack on alliance territory"),
    );
    expect(sig?.kind).toBe("alliance_treaty_trigger");
    expect(sig?.matchedRule).toBe("alliance:nato_article_5");
    expect(sig?.severity).toBe("critical");
  });

  it("북대서양이사회(NAC) 긴급 회의 소집을 잡는다", () => {
    const sig = detectAllianceGreyzoneSignal(
      reuters("NATO convenes emergency North Atlantic Council meeting after drone incursion"),
    );
    expect(sig?.kind).toBe("alliance_treaty_trigger");
    expect(sig?.matchedRule).toBe("alliance:nac_emergency");
    expect(sig?.severity).toBe("high");
  });

  it("한미·미일 상호방위조약 발동·공식 요청을 잡는다", () => {
    const rok = detectAllianceGreyzoneSignal(
      reuters("US-ROK Mutual Defense Treaty invoked after attack, Seoul says"),
    );
    expect(rok?.matchedRule).toBe("alliance:mutual_defense_treaty");

    const jp = detectAllianceGreyzoneSignal(
      reuters("Japan formally requests consultations under the US-Japan Mutual Defense Treaty"),
    );
    expect(jp?.matchedRule).toBe("alliance:mutual_defense_treaty");
  });

  it("CSTO 4조 발동을 잡는다", () => {
    const sig = detectAllianceGreyzoneSignal(
      reuters("CSTO Article 4 activated at Armenia's request"),
    );
    expect(sig?.matchedRule).toBe("alliance:csto_article_4");
  });

  it("한국어 NATO 4조·5조·한미 상호방위조약 발동 제목을 잡는다", () => {
    const n4 = detectAllianceGreyzoneSignal({
      title: "정부, 나토 4조 협의 공식 요청…긴급 소집",
      link: "https://www.yna.co.kr/view/AKR202612200010",
      source: "연합뉴스",
      trustTier: 1,
    });
    expect(n4?.matchedRule).toBe("alliance:nato_article_4");

    const n5 = detectAllianceGreyzoneSignal({
      title: "나토, 5조 발동 공식 선언",
      link: "https://www.yna.co.kr/view/AKR202612200011",
      source: "연합뉴스",
      trustTier: 1,
    });
    expect(n5?.matchedRule).toBe("alliance:nato_article_5");

    const mdt = detectAllianceGreyzoneSignal({
      title: "한미 상호방위조약 발동 공식 요청",
      link: "https://www.yna.co.kr/view/AKR202612200012",
      source: "연합뉴스",
      trustTier: 1,
    });
    expect(mdt?.matchedRule).toBe("alliance:mutual_defense_treaty");
  });

  it("정부·동맹 공식 도메인 1차 발표는 Tier 3여도 통과시킨다", () => {
    const sig = detectAllianceGreyzoneSignal({
      title: "North Atlantic Council convenes emergency meeting",
      link: "https://www.nato.int/cps/en/natohq/news_123456.htm",
      source: "NATO",
      publisher: "NATO",
      trustTier: 3,
      outletVetted: true,
    });
    expect(sig?.matchedRule).toBe("alliance:nac_emergency");
  });

  it("추측·논평 기사는 무조건 버린다 — analysts warn / could be triggered", () => {
    expect(
      detectAllianceGreyzoneSignal(
        reuters("Analysts warn NATO Article 5 could be triggered by the drone incursion"),
      ),
    ).toBeNull();
  });

  it("추측·논평 기사는 무조건 버린다 — experts say / might invoke", () => {
    expect(
      detectAllianceGreyzoneSignal(
        reuters("Experts say Russia might invoke NATO Article 5, fears of escalation grow"),
      ),
    ).toBeNull();
    expect(
      detectAllianceGreyzoneSignal(
        reuters("Opinion: NATO Article 5 and the future of collective defense"),
      ),
    ).toBeNull();
  });

  it("한국어 가능성·우려·전망·전문가 제목과 부정문을 버린다", () => {
    expect(
      detectAllianceGreyzoneSignal({
        title: "나토 5조 발동 가능성 제기…우려 확산",
        link: "https://www.yna.co.kr/view/AKR202612200020",
        source: "연합뉴스",
        trustTier: 1,
      }),
    ).toBeNull();
    expect(
      detectAllianceGreyzoneSignal({
        title: "전문가들, NATO 4조 소집 전망",
        link: "https://www.yna.co.kr/view/AKR202612200021",
        source: "연합뉴스",
        trustTier: 1,
      }),
    ).toBeNull();
  });

  it("행위 문맥이 없는 단순 설명·과거 언급은 제외한다", () => {
    expect(
      detectAllianceGreyzoneSignal(reuters("What is NATO Article 5? A look at the treaty")),
    ).toBeNull();
    expect(
      detectAllianceGreyzoneSignal({
        title: "한미상호방위조약은 1953년 체결됐다",
        link: "https://www.yna.co.kr/view/AKR202612200022",
        source: "연합뉴스",
        trustTier: 1,
      }),
    ).toBeNull();
  });
});

describe("매체·루머 가드와 라벨", () => {
  it("Tier 3 국영 매체·타블로이드·소셜 주소는 차단한다", () => {
    expect(
      detectAllianceGreyzoneSignal({
        title: "Unidentified drones spotted over Oslo airport, flights suspended",
        link: "https://tass.com/world/1234567",
        source: "TASS",
        publisher: "TASS",
        trustTier: 3,
        outletVetted: true,
      }),
    ).toBeNull();
    expect(
      detectAllianceGreyzoneSignal({
        title: "Unidentified drones spotted over Oslo airport, flights suspended",
        link: "https://www.dailymail.co.uk/news/article-1.html",
        source: "Daily Mail",
        publisher: "Daily Mail",
      }),
    ).toBeNull();
    expect(
      detectAllianceGreyzoneSignal({
        title: "Unidentified drones spotted over Oslo airport, flights suspended",
        link: "https://www.facebook.com/page/posts/1",
        source: "Reuters",
      }),
    ).toBeNull();
    expect(
      detectAllianceGreyzoneSignal({
        title: "Poland formally requests NATO Article 4 consultations",
        link: "https://random-blog.example/post",
        source: "Random Blog",
        publisher: "Random Blog",
      }),
    ).toBeNull();
  });

  it("배지·강조 칩·빈 상태 문구는 한/영 모두 있다", () => {
    expect(ALLIANCE_GREYZONE_BADGE.greyzone_drone_incursion.ko).toBe("회색지대 영공·드론");
    expect(ALLIANCE_GREYZONE_BADGE.alliance_treaty_trigger.ko).toBe("동맹 조약·NATO 4·5조");
    expect(ALLIANCE_GREYZONE_CHIP.greyzone_drone_incursion.en.length).toBeGreaterThan(0);
    expect(ALLIANCE_GREYZONE_CHIP.alliance_treaty_trigger.ko.length).toBeGreaterThan(0);
    expect(ALLIANCE_GREYZONE_EMPTY.ko).toBe("현재 관측된 회색지대 침범·동맹 조약 발동 공식 신호 없음");
    expect(ALLIANCE_GREYZONE_EMPTY.en).not.toMatch(/[가-힣]/);
  });

  it("반환 요약에는 추측·투자 권유 표현이 0건이다", () => {
    const cases = [
      reuters("Russian drone violated Romanian airspace, NATO jets scrambled"),
      reuters("Chinese drones entered Japan's ADIZ, fighter jets scrambled"),
      reuters("Unidentified drones spotted over Oslo airport, flights suspended"),
      reuters("Poland formally requests NATO Article 4 consultations after drone incursion"),
      reuters("NATO invokes Article 5 after deadly attack on alliance territory"),
      reuters("NATO convenes emergency North Atlantic Council meeting after drone incursion"),
      reuters("US-ROK Mutual Defense Treaty invoked after attack, Seoul says"),
      reuters("CSTO Article 4 activated at Armenia's request"),
    ];
    for (const input of cases) {
      const sig = detectAllianceGreyzoneSignal(input);
      expect(sig, input.title ?? "").not.toBeNull();
      expect(sig!.summaryKo, input.title ?? "").not.toMatch(SPECULATION_OR_ADVICE_RE);
      expect(sig!.summaryEn, input.title ?? "").not.toMatch(SPECULATION_OR_ADVICE_RE);
    }
  });
});

describe("pickAllianceGreyzoneSignals — 상황실 목록", () => {
  const base = {
    titleKo: undefined,
    summary: undefined,
    bodyKo: undefined,
    publisher: "Reuters",
    theater: "global" as const,
    trustTier: 1 as const,
    outletVetted: true,
  };
  const items: NewsStreamItem[] = [
    {
      ...base,
      id: "a",
      title: "Poland formally requests NATO Article 4 consultations after drone incursion",
      link: "https://www.reuters.com/world/europe/poland-article4",
      source: "Reuters",
      pubDate: "2026-12-20T09:00:00Z",
    },
    {
      ...base,
      id: "b",
      title: "Iranian missile hits tanker near Strait of Hormuz",
      link: "https://www.reuters.com/world/middle-east/tanker",
      source: "Reuters",
      pubDate: "2026-12-20T08:30:00Z",
    },
    {
      ...base,
      id: "c",
      title: "Unidentified drones spotted over Oslo airport, flights suspended",
      link: "https://www.reuters.com/world/europe/oslo-drones",
      source: "Reuters",
      pubDate: "2026-12-20T10:00:00Z",
    },
    {
      ...base,
      id: "d",
      title: "Poland formally requests NATO Article 4 consultations after drone incursion",
      link: "https://www.reuters.com/world/europe/poland-article4-dup",
      source: "Reuters",
      pubDate: "2026-12-20T09:05:00Z",
    },
  ];

  it("신호가 걸린 항목만 최신순으로 고르고 중복 제목은 한 번만 싣는다", () => {
    const picked = pickAllianceGreyzoneSignals(items);
    expect(picked.map((p) => p.id)).toEqual(["c", "a"]);
    expect(picked[0]!.signal.kind).toBe("greyzone_drone_incursion");
    expect(picked[1]!.signal.kind).toBe("alliance_treaty_trigger");
    expect(picked[0]!.sourceLabel).toBe("Reuters");
  });

  it("0건이면 빈 배열을 돌려준다", () => {
    expect(pickAllianceGreyzoneSignals([items[1]!])).toEqual([]);
    expect(pickAllianceGreyzoneSignals(null)).toEqual([]);
  });
});

describe("트레이더 관점 3단 상태 — 선행 협의·폐쇄 / 공식 발동 / 공식 완화", () => {
  it("NATO 4조·NAC 긴급 소집·드론 폐쇄는 선행 단계(leading)다", () => {
    const n4 = detectAllianceGreyzoneSignal(
      reuters("Poland formally requests NATO Article 4 consultations after drone incursion"),
    );
    expect(n4?.phase).toBe("leading");
    expect(ALLIANCE_GREYZONE_PHASE_LABEL[n4!.phase].ko).toBe("선행 협의·폐쇄");

    const nac = detectAllianceGreyzoneSignal(
      reuters("NATO convenes emergency North Atlantic Council meeting after drone incursion"),
    );
    expect(nac?.phase).toBe("leading");

    const closure = detectAllianceGreyzoneSignal(
      reuters("Drones spotted over Rotterdam port, NOTAM issued and flights suspended"),
    );
    expect(closure?.phase).toBe("leading");
    expect(closure?.matchedRule).toBe("greyzone:drone_infrastructure");
  });

  it("NATO 5조·상호방위조약·CSTO 4조 발동은 공식 발동 단계(triggered)다", () => {
    const n5 = detectAllianceGreyzoneSignal(
      reuters("NATO invokes Article 5 after deadly attack on alliance territory"),
    );
    expect(n5?.phase).toBe("triggered");
    expect(ALLIANCE_GREYZONE_PHASE_LABEL[n5!.phase].ko).toBe("공식 발동");

    const mdt = detectAllianceGreyzoneSignal(
      reuters("US-ROK Mutual Defense Treaty invoked after attack, Seoul says"),
    );
    expect(mdt?.phase).toBe("triggered");

    const csto = detectAllianceGreyzoneSignal(reuters("CSTO Article 4 activated at Armenia's request"));
    expect(csto?.phase).toBe("triggered");
  });

  it("영공 침범·ADIZ 월선은 선행 단계(leading)다", () => {
    const air = detectAllianceGreyzoneSignal(
      reuters("Russian drone violated Romanian airspace, NATO jets scrambled"),
    );
    expect(air?.phase).toBe("leading");
    const adiz = detectAllianceGreyzoneSignal(
      reuters("Chinese drones entered Japan's ADIZ, fighter jets scrambled"),
    );
    expect(adiz?.phase).toBe("leading");
  });

  it("당국이 「5조 적용 대상 아님 / 우발적·공격 아님」으로 선을 그으면 공식 완화(deescalation)다", () => {
    const en = detectAllianceGreyzoneSignal(
      reuters("NATO says drone incursion into Poland does not trigger Article 5, calls it accidental"),
    );
    expect(en?.phase).toBe("deescalation");
    expect(en?.kind).toBe("alliance_treaty_trigger");
    expect(en?.matchedRule).toBe("alliance:official_deescalation");
    expect(ALLIANCE_GREYZONE_PHASE_LABEL[en!.phase].ko).toBe("공식 완화");

    const stray = detectAllianceGreyzoneSignal(
      reuters("Polish government says stray drone was not an attack on NATO territory"),
    );
    expect(stray?.phase).toBe("deescalation");

    const noPlan = detectAllianceGreyzoneSignal(
      reuters("NATO has no plans to invoke Article 5, officials say"),
    );
    expect(noPlan?.phase).toBe("deescalation");

    const ko = detectAllianceGreyzoneSignal({
      title: "국방부 '영공 침범 드론, 의도적 공격 아님'…5조 발동 해당 없음",
      link: "https://www.yna.co.kr/view/AKR202612200030",
      source: "연합뉴스",
      trustTier: 1,
    });
    expect(ko?.phase).toBe("deescalation");

    const ko2 = detectAllianceGreyzoneSignal({
      title: "나토, 드론 침범은 5조 적용 대상 아님…우발적 사고",
      link: "https://www.yna.co.kr/view/AKR202612200031",
      source: "연합뉴스",
      trustTier: 1,
    });
    expect(ko2?.phase).toBe("deescalation");
  });

  it("완화처럼 보여도 추측·칼럼·전문가 해설은 여전히 차단한다", () => {
    expect(
      detectAllianceGreyzoneSignal(
        reuters("Analysts say NATO Article 5 may not be triggered by the stray drone"),
      ),
    ).toBeNull();
    expect(
      detectAllianceGreyzoneSignal({
        title: "전문가들, 나토 5조 적용 대상 아님 주장",
        link: "https://www.yna.co.kr/view/AKR202612200032",
        source: "연합뉴스",
        trustTier: 1,
      }),
    ).toBeNull();
  });

  it("완화 발표 요약에도 추측·투자 권유 표현이 0건이다", () => {
    const sig = detectAllianceGreyzoneSignal(
      reuters("NATO says drone incursion does not trigger Article 5, calls it accidental"),
    );
    expect(sig).not.toBeNull();
    expect(sig!.summaryKo).not.toMatch(SPECULATION_OR_ADVICE_RE);
    expect(sig!.summaryEn).not.toMatch(SPECULATION_OR_ADVICE_RE);
  });
});

describe("연관 참고 심볼 매핑 · 관련 시장 링크", () => {
  it("NATO/유럽 영공·인프라 → ^VIX, TTF, BZ=F, RHM.DE, LMT", () => {
    expect(ALLIANCE_GREYZONE_THEATER_SYMBOLS["europe-nato"]).toEqual([
      "^VIX",
      "TTF",
      "BZ=F",
      "RHM.DE",
      "LMT",
    ]);
    const sig = detectAllianceGreyzoneSignal(
      reuters("Russian drone violated Romanian airspace, NATO jets scrambled"),
    );
    expect(sig?.theater).toBe("europe-nato");
    expect(sig?.relatedSymbols).toEqual(["^VIX", "TTF", "BZ=F", "RHM.DE", "LMT"]);
  });

  it("동아시아 ADIZ → TSM, 005930.KS, 012450.KS", () => {
    expect(ALLIANCE_GREYZONE_THEATER_SYMBOLS["east-asia"]).toEqual([
      "TSM",
      "005930.KS",
      "012450.KS",
    ]);
    const sig = detectAllianceGreyzoneSignal(
      reuters("Chinese drones entered Japan's ADIZ, fighter jets scrambled"),
    );
    expect(sig?.theater).toBe("east-asia");
    expect(sig?.relatedSymbols).toEqual(["TSM", "005930.KS", "012450.KS"]);

    const treaty = detectAllianceGreyzoneSignal({
      title: "한미 상호방위조약 발동 공식 요청",
      link: "https://www.yna.co.kr/view/AKR202612200040",
      source: "연합뉴스",
      trustTier: 1,
    });
    expect(treaty?.theater).toBe("east-asia");
  });

  it("걸프·홍해 드론 → CL=F, BZ=F, ^OVX", () => {
    expect(ALLIANCE_GREYZONE_THEATER_SYMBOLS["gulf-red-sea"]).toEqual(["CL=F", "BZ=F", "^OVX"]);
    const sig = detectAllianceGreyzoneSignal(
      reuters("Unidentified drones spotted over a Gulf oil terminal, port closed, NOTAM issued"),
    );
    expect(sig?.theater).toBe("gulf-red-sea");
    expect(sig?.relatedSymbols).toEqual(["CL=F", "BZ=F", "^OVX"]);
  });

  it("보유한 Polymarket·Kalshi 마켓 중 사안이 맞는 것만 링크로 고른다", () => {
    const poly = {
      id: "pm-nato-attack",
      eventId: "e-nato",
      eventSlug: "nato-attack",
      eventTitle: "NATO Article 5 after attack",
      question: "Will NATO invoke Article 5 after an attack before 2027?",
      tags: "nato",
      topic: "other",
      probability: 0.12,
      change24h: null,
      volume24h: null,
      liquidity: null,
      endDate: null,
      daysToClose: null,
      tokenId: "t1",
      noTokenId: null,
      conditionId: null,
      url: "https://polymarket.com/event/nato-attack",
      focus: null,
      theater: null,
      keywordIds: ["nato", "attack"],
      subjects: { ko: ["나토"], en: ["NATO"] },
      evidence: null,
      resolution: null,
    } as unknown as PolymarketMarket;
    const kalshi = {
      ticker: "K-NATO-1",
      eventTicker: "K-NATO",
      seriesTicker: null,
      eventTitle: "NATO Article 5 after attack",
      question: "Will NATO invoke Article 5 after an attack in 2026?",
      subtitle: null,
      topic: "geopolitics",
      category: "geopolitics",
      probability: 0.08,
      priceBasis: "mid",
      yesBid: null,
      yesAsk: null,
      lastPrice: null,
      volume24h: null,
      openInterest: null,
      closeTime: null,
      daysToClose: 30,
      url: "https://kalshi.com/markets/K-NATO-1",
    } as unknown as KalshiMarket;

    const refs = matchGreyzoneMarketLinks(
      "NATO invokes Article 5 after deadly attack on alliance territory",
      { polymarket: [poly], kalshi: [kalshi] },
    );
    expect(refs.map((r) => r.venue)).toEqual(["polymarket", "kalshi"]);
    expect(refs[0]!.url).toBe("https://polymarket.com/event/nato-attack");
    expect(refs[1]!.url).toBe("https://kalshi.com/markets/K-NATO-1");

    const none = matchGreyzoneMarketLinks("Unidentified drones spotted over Oslo airport", {
      polymarket: [poly],
      kalshi: [kalshi],
    });
    expect(none).toEqual([]);
  });
});
