import { describe, expect, it } from "vitest";
import {
  TRADER_TRIGGER_EMPTY,
  TRADER_TRIGGER_KIND_LABEL,
  TRADER_TRIGGER_ORDER,
  TRADER_TRIGGER_STATE_LABEL,
  TRADER_TRIGGER_STRIP_LABEL,
  TRADER_TRIGGER_SYMBOL_CAVEAT,
  classifyTraderTrigger,
  classifyTraderTriggerForAlert,
  isTrustedTraderTriggerItem,
  selectTraderTriggers,
  traderTriggerCaveat,
  traderTriggerKindLabel,
  traderTriggerStateLabel,
  traderTriggerSymbols,
  type TraderTriggerKind,
  type TraderTriggerNewsLike,
} from "@/lib/traderGeopoliticalTriggers";
import type { NewsStreamItem } from "@/lib/news/types";

const NOW = Date.parse("2026-12-20T12:00:00Z");

function news(over: Partial<TraderTriggerNewsLike> = {}): TraderTriggerNewsLike {
  return {
    title: "",
    titleKo: "",
    summary: "",
    bodyKo: "",
    link: "https://www.reuters.com/world/middle-east/story",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-20T10:00:00Z",
    trustTier: 1,
    ...over,
  };
}

function streamItem(id: string, over: Partial<TraderTriggerNewsLike> = {}): NewsStreamItem {
  const base = news(over);
  return {
    id,
    title: base.title ?? "",
    titleKo: base.titleKo ?? undefined,
    link: base.link ?? "",
    source: base.source ?? "Reuters",
    publisher: base.publisher ?? undefined,
    pubDate: base.pubDate ?? "2026-12-20T10:00:00Z",
    theater: "global",
    trustTier: (base.trustTier ?? 1) as NewsStreamItem["trustTier"],
    summary: base.summary ?? undefined,
    bodyKo: base.bodyKo ?? undefined,
  };
}

describe("traderGeopoliticalTriggers — 4대 트리거 활성 판정", () => {
  it("선사 운항 중단(Maersk, 홍해) → shipping_reroute_halt active + 기대 심볼", () => {
    const hit = classifyTraderTrigger(news({ title: "Maersk suspends all Red Sea transits after attacks on vessels" }));
    expect(hit?.kind).toBe("shipping_reroute_halt");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("shipping:suspension-reroute");
    expect(hit?.symbols).toEqual(["BDRY", "ZIM", "CL=F", "BZ=F"]);
  });

  it("희망봉 우회(Hapag-Lloyd) → shipping_reroute_halt active", () => {
    const hit = classifyTraderTrigger(
      news({ title: "Hapag-Lloyd reroutes vessels around Cape of Good Hope, suspending Red Sea sailings" }),
    );
    expect(hit?.kind).toBe("shipping_reroute_halt");
    expect(hit?.state).toBe("active_trigger");
  });

  it("호르무즈 선박 나포 → shipping_reroute_halt active · vessel-seizure 룰", () => {
    const hit = classifyTraderTrigger(news({ title: "Tanker seized by Iran in Strait of Hormuz, says MSC operator" }));
    expect(hit?.kind).toBe("shipping_reroute_halt");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("shipping:vessel-seizure");
  });

  it("전쟁위험 할증료 공식 발표 → shipping_reroute_halt active · war-risk 룰", () => {
    const hit = classifyTraderTrigger(
      news({ title: "Maersk announces war risk surcharge on Red Sea cargo after missile attacks" }),
    );
    expect(hit?.kind).toBe("shipping_reroute_halt");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("shipping:war-risk-surcharge");
  });

  it("한국어 선사 운항 중단 → shipping_reroute_halt active", () => {
    const hit = classifyTraderTrigger(news({ title: "머스크, 홍해 운항 전면 중단… 선사들 우회 확대", source: "연합뉴스", publisher: "연합뉴스", link: "https://www.yna.co.kr/view/AKR20261220", trustTier: 1 }));
    expect(hit?.kind).toBe("shipping_reroute_halt");
    expect(hit?.state).toBe("active_trigger");
  });

  it("유전 불가항력 선언 → supply_force_majeure active + 기대 심볼 7개", () => {
    const hit = classifyTraderTrigger(
      news({ title: "Libya's NOC declares force majeure at Sharara oil field after pipeline shutdown" }),
    );
    expect(hit?.kind).toBe("supply_force_majeure");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("supply:force-majeure");
    expect(hit?.symbols).toEqual(["CL=F", "NG=F", "TTF", "FCX", "ALB", "TSM", "LRCX"]);
  });

  it("정유소 화재로 가동 중단 → supply_force_majeure active · production-halt 룰", () => {
    const hit = classifyTraderTrigger(news({ title: "Fire halts production at Kuwait refinery, exports suspended" }));
    expect(hit?.kind).toBe("supply_force_majeure");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("supply:production-halt");
  });

  it("중국 희토류 수출통제 부과 → supply_force_majeure active · export-control 룰", () => {
    const hit = classifyTraderTrigger(
      news({ title: "China imposes export controls on rare earths and magnets, effective January 1" }),
    );
    expect(hit?.kind).toBe("supply_force_majeure");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("supply:export-control");
  });

  it("미국 전략비축유 방출 → supply_force_majeure active · spr-release 룰", () => {
    const hit = classifyTraderTrigger(
      news({ title: "US to release 10 million barrels from Strategic Petroleum Reserve" }),
    );
    expect(hit?.kind).toBe("supply_force_majeure");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("supply:spr-release");
  });

  it("한국어 불가항력 선언 → supply_force_majeure active", () => {
    const hit = classifyTraderTrigger(
      news({ title: "리비아 국영석유, 유전 불가항력 선언… 생산 중단", source: "연합뉴스", publisher: "연합뉴스", link: "https://www.yna.co.kr/view/AKR20261221", trustTier: 1 }),
    );
    expect(hit?.kind).toBe("supply_force_majeure");
    expect(hit?.state).toBe("active_trigger");
  });

  it("미 대사관 비필수 인력 철수 명령 → evacuation_no_fly active + 기대 심볼", () => {
    const hit = classifyTraderTrigger(
      news({ title: "US orders non-essential embassy staff to leave Beirut as security deteriorates" }),
    );
    expect(hit?.kind).toBe("evacuation_no_fly");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("evacuation:embassy-withdrawal");
    expect(hit?.symbols).toEqual(["^VIX", "GC=F", "JETS", "LMT"]);
  });

  it("여행경보 Level 4 Do Not Travel 격상 → evacuation_no_fly active", () => {
    const hit = classifyTraderTrigger(
      news({ title: "State Department raises travel advisory to Level 4, Do Not Travel for Lebanon" }),
    );
    expect(hit?.kind).toBe("evacuation_no_fly");
    expect(hit?.state).toBe("active_trigger");
  });

  it("EASA 항공편 운항 금지 → evacuation_no_fly active · airspace-no-fly 룰", () => {
    const hit = classifyTraderTrigger(
      news({ title: "EASA prohibits flights over Iranian airspace after missile launches" }),
    );
    expect(hit?.kind).toBe("evacuation_no_fly");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("evacuation:airspace-no-fly");
  });

  it("한국어 대사관 비필수 인력 철수 → evacuation_no_fly active", () => {
    const hit = classifyTraderTrigger(
      news({ title: "미국, 대사관 비필수 인력 철수 지시", source: "연합뉴스", publisher: "연합뉴스", link: "https://www.yna.co.kr/view/AKR20261222", trustTier: 1 }),
    );
    expect(hit?.kind).toBe("evacuation_no_fly");
    expect(hit?.state).toBe("active_trigger");
  });

  it("EU 대규모 제재 패키지 채택 → financial_sanction_shock active + 기대 심볼", () => {
    const hit = classifyTraderTrigger(news({ title: "EU adopts sweeping sanctions package on Russia, targeting banks and oil" }));
    expect(hit?.kind).toBe("financial_sanction_shock");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("financial:sanctions-package");
    expect(hit?.symbols).toEqual(["DX-Y.NYB", "TLT", "^VIX", "BTC-USD", "GS"]);
  });

  it("OFAC 제재 발효 → financial_sanction_shock active · sanctions-effective 룰", () => {
    const hit = classifyTraderTrigger(news({ title: "OFAC sanctions take effect on Iran's central bank" }));
    expect(hit?.kind).toBe("financial_sanction_shock");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("financial:sanctions-effective");
  });

  it("이란 은행 SWIFT 차단 → financial_sanction_shock active · swift-cutoff 룰", () => {
    const hit = classifyTraderTrigger(news({ title: "Iranian banks cut off from SWIFT as payment network disconnects lenders" }));
    expect(hit?.kind).toBe("financial_sanction_shock");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("financial:swift-cutoff");
  });

  it("러시아 긴급 자본통제 → financial_sanction_shock active", () => {
    const hit = classifyTraderTrigger(news({ title: "Russia imposes emergency capital controls and halts currency trading" }));
    expect(hit?.kind).toBe("financial_sanction_shock");
    expect(hit?.state).toBe("active_trigger");
    expect(hit?.matchedRule).toBe("financial:capital-controls");
  });

  it("한국어 중앙은행 자산 동결 → financial_sanction_shock active", () => {
    const hit = classifyTraderTrigger(
      news({ title: "미국, 러시아 중앙은행 자산 동결… 제재 발효", source: "연합뉴스", publisher: "연합뉴스", link: "https://www.yna.co.kr/view/AKR20261223", trustTier: 1 }),
    );
    expect(hit?.kind).toBe("financial_sanction_shock");
    expect(hit?.state).toBe("active_trigger");
  });
});

describe("traderGeopoliticalTriggers — 3단 상태(완화·사전경보)", () => {
  it("Maersk 홍해 운항 재개 → shipping deescalation", () => {
    const hit = classifyTraderTrigger(news({ title: "Maersk to resume Red Sea transits after ceasefire" }));
    expect(hit?.kind).toBe("shipping_reroute_halt");
    expect(hit?.state).toBe("deescalation");
    expect(hit?.matchedRule).toBe("shipping:resume");
  });

  it("강제 해제·수출 재개 → supply deescalation", () => {
    const hit = classifyTraderTrigger(
      news({ title: "Libya's NOC lifts force majeure at Sharara oil field as production resumes" }),
    );
    expect(hit?.kind).toBe("supply_force_majeure");
    expect(hit?.state).toBe("deescalation");
  });

  it("수출통제 해제(한국어) → supply deescalation", () => {
    const hit = classifyTraderTrigger(
      news({ title: "중국, 희토류 수출통제 해제… 가동 재개", source: "연합뉴스", publisher: "연합뉴스", link: "https://www.yna.co.kr/view/AKR20261224", trustTier: 1 }),
    );
    expect(hit?.kind).toBe("supply_force_majeure");
    expect(hit?.state).toBe("deescalation");
  });

  it("대사관 재개·영공 재개 → evacuation deescalation", () => {
    const hit = classifyTraderTrigger(news({ title: "US embassy in Kyiv reopens as airspace reopens" }));
    expect(hit?.kind).toBe("evacuation_no_fly");
    expect(hit?.state).toBe("deescalation");
  });

  it("제재 해제·유예 연장 → financial deescalation", () => {
    const hit = classifyTraderTrigger(news({ title: "US lifts sanctions on Venezuelan oil sector" }));
    expect(hit?.kind).toBe("financial_sanction_shock");
    expect(hit?.state).toBe("deescalation");
  });

  it("제재 유예 연장 → financial deescalation", () => {
    const hit = classifyTraderTrigger(news({ title: "EU extends sanctions waiver for Syria payment channels" }));
    expect(hit?.kind).toBe("financial_sanction_shock");
    expect(hit?.state).toBe("deescalation");
  });

  it("선사 '회피 권고'는 active가 아니라 pre_escalation", () => {
    const hit = classifyTraderTrigger(news({ title: "Maersk warns ships to avoid Red Sea after drone strikes" }));
    expect(hit?.kind).toBe("shipping_reroute_halt");
    expect(hit?.state).toBe("pre_escalation");
    expect(hit?.matchedRule).toBe("shipping:advisory");
  });

  it("일시·부분 운항 중단은 pre_escalation", () => {
    const hit = classifyTraderTrigger(news({ title: "Maersk temporarily suspends some Red Sea transits" }));
    expect(hit?.kind).toBe("shipping_reroute_halt");
    expect(hit?.state).toBe("pre_escalation");
    expect(hit?.matchedRule).toBe("shipping:partial");
  });

  it("정유소 부분 가동 중단 → supply pre_escalation", () => {
    const hit = classifyTraderTrigger(news({ title: "Kuwait refinery partially suspends operations for maintenance" }));
    expect(hit?.kind).toBe("supply_force_majeure");
    expect(hit?.state).toBe("pre_escalation");
  });

  it("대사관 직원 자발적 출국 허용 → evacuation pre_escalation", () => {
    const hit = classifyTraderTrigger(
      news({ title: "US authorizes voluntary departure of embassy families from Lebanon" }),
    );
    expect(hit?.kind).toBe("evacuation_no_fly");
    expect(hit?.state).toBe("pre_escalation");
    expect(hit?.matchedRule).toBe("evacuation:advisory");
  });
});

describe("traderGeopoliticalTriggers — 추측·논평·부인·조언 차단", () => {
  it("'Analysts warn ... could halt' → null", () => {
    expect(
      classifyTraderTrigger(news({ title: "Analysts warn Maersk could halt Red Sea shipping as attacks escalate" })),
    ).toBeNull();
  });

  it("'could impose' 제재 → null", () => {
    expect(
      classifyTraderTrigger(news({ title: "EU could impose new sanctions on Russia over election meddling" })),
    ).toBeNull();
  });

  it("'weighs export curbs' → null", () => {
    expect(
      classifyTraderTrigger(news({ title: "China weighs export curbs on rare earths, sources say" })),
    ).toBeNull();
  });

  it("'weighs evacuating embassy' → null", () => {
    expect(
      classifyTraderTrigger(news({ title: "US weighs evacuating embassy staff from Lebanon, officials say" })),
    ).toBeNull();
  });

  it("한국어 '우려' 논평 → null", () => {
    expect(
      classifyTraderTrigger(
        news({ title: "홍해 운항 중단 우려 커져… 해운 물류 전망 악화", source: "연합뉴스", publisher: "연합뉴스", link: "https://www.yna.co.kr/view/AKR20261225", trustTier: 1 }),
      ),
    ).toBeNull();
  });

  it("한국어 '전망'·'가능성' → null", () => {
    expect(
      classifyTraderTrigger(
        news({ title: "EU 대규모 제재 가능성 전망… 발효 시나리오", source: "연합뉴스", publisher: "연합뉴스", link: "https://www.yna.co.kr/view/AKR20261226", trustTier: 1 }),
      ),
    ).toBeNull();
  });

  it("부인·반박 기사 → null", () => {
    expect(
      classifyTraderTrigger(news({ title: "Maersk denies report it suspended Red Sea transits" })),
    ).toBeNull();
  });

  it("매수·수혜주 조언 표현이 제목에 있으면 → null", () => {
    expect(
      classifyTraderTrigger(news({ title: "Maersk suspends Red Sea transits: buy these stocks now" })),
    ).toBeNull();
    expect(
      classifyTraderTrigger(
        news({ title: "Maersk, 홍해 운항 중단… 해운주 수혜주 급등", source: "연합뉴스", publisher: "연합뉴스", link: "https://www.yna.co.kr/view/AKR20261227", trustTier: 1 }),
      ),
    ).toBeNull();
  });
});

describe("traderGeopoliticalTriggers — 매체 신뢰 필터", () => {
  it("Tier 3 국영 매체(TASS) → 차단", () => {
    const item = news({
      title: "Maersk suspends Red Sea transits",
      source: "TASS",
      publisher: "TASS",
      link: "https://tass.com/world/12345",
      trustTier: 3,
    });
    expect(isTrustedTraderTriggerItem(item)).toBe(false);
    expect(classifyTraderTrigger(item)).toBeNull();
  });

  it("Tier 3로 잘못 표기돼도 매체 이름이 국영이면 차단", () => {
    const item = news({
      title: "Maersk suspends Red Sea transits",
      source: "Xinhua",
      publisher: "Xinhua",
      link: "https://english.news.cn/20261220/abc",
      trustTier: 1,
    });
    expect(isTrustedTraderTriggerItem(item)).toBe(false);
  });

  it("타블로이드(Daily Mail) → 차단", () => {
    const item = news({
      title: "Maersk suspends Red Sea transits",
      source: "Daily Mail",
      publisher: "Daily Mail",
      link: "https://www.dailymail.co.uk/news/article-12345",
      trustTier: 1,
    });
    expect(isTrustedTraderTriggerItem(item)).toBe(false);
  });

  it("등록 안 된 블로그 → 차단", () => {
    const item = news({
      title: "Maersk suspends Red Sea transits",
      source: "Random Blog",
      publisher: "Random Blog",
      link: "https://randomblog.blogspot.com/2026/12/maersk.html",
      trustTier: 2,
    });
    expect(isTrustedTraderTriggerItem(item)).toBe(false);
  });

  it("공식 정부·기구 도메인(EASA)은 Tier 3 취급이지만 공식 발표로 통과", () => {
    const item = news({
      title: "EASA prohibits flights over Iranian airspace",
      source: "EASA",
      publisher: "EASA",
      link: "https://www.easa.europa.eu/en/newsroom-and-events/press-releases",
      trustTier: 3,
    });
    expect(isTrustedTraderTriggerItem(item)).toBe(true);
    expect(classifyTraderTrigger(item)?.kind).toBe("evacuation_no_fly");
  });

  it("주요 선사 공식 도메인(maersk.com)은 공식 발표로 통과", () => {
    const item = news({
      title: "Maersk suspends all Red Sea transits",
      source: "Maersk",
      publisher: "Maersk",
      link: "https://www.maersk.com/news/articles/2026/12/20/red-sea-update",
      trustTier: 3,
    });
    expect(isTrustedTraderTriggerItem(item)).toBe(true);
    expect(classifyTraderTrigger(item)?.state).toBe("active_trigger");
  });

  it("Tier 2 매체(Al Jazeera) → 통과", () => {
    const item = news({
      title: "Maersk suspends Red Sea transits",
      source: "Al Jazeera",
      publisher: "Al Jazeera",
      link: "https://www.aljazeera.com/news/2026/12/20/maersk-red-sea",
      trustTier: 2,
    });
    expect(isTrustedTraderTriggerItem(item)).toBe(true);
  });
});

describe("traderGeopoliticalTriggers — 라벨·금지 표현·심볼·목록", () => {
  it("빈 상태 문구가 정확하다", () => {
    expect(TRADER_TRIGGER_EMPTY.ko).toBe("현재 관측된 추가 트레이더 선행 트리거 없음");
    expect(TRADER_TRIGGER_EMPTY.en.length).toBeGreaterThan(0);
    expect(TRADER_TRIGGER_STRIP_LABEL.ko).toBe("트레이더 선행 트리거");
  });

  it("참고 심볼 안내가 '연관 참고 지표 · 투자 권유 아님'", () => {
    expect(TRADER_TRIGGER_SYMBOL_CAVEAT.ko).toBe("연관 참고 지표 · 투자 권유 아님");
    expect(traderTriggerCaveat("ko")).toBe("연관 참고 지표 · 투자 권유 아님");
    expect(traderTriggerCaveat("en")).toMatch(/not investment advice/i);
  });

  it("공개 라벨·문구에 금지 표현(매수·매도·추천·수혜주·buy·sell·recommend) 0건", () => {
    const banned =
      /(매수|매도|추천|수혜주|유망주|목표주가|투자의견|\bbuy\b|\bsell\b|recommend|beneficiar|price target|outperform|overweight)/i;
    const strings: string[] = [
      TRADER_TRIGGER_EMPTY.ko,
      TRADER_TRIGGER_EMPTY.en,
      TRADER_TRIGGER_STRIP_LABEL.ko,
      TRADER_TRIGGER_STRIP_LABEL.en,
      TRADER_TRIGGER_SYMBOL_CAVEAT.ko,
      TRADER_TRIGGER_SYMBOL_CAVEAT.en,
      ...TRADER_TRIGGER_ORDER.flatMap((k) => [
        TRADER_TRIGGER_KIND_LABEL[k].ko,
        TRADER_TRIGGER_KIND_LABEL[k].en,
        traderTriggerKindLabel(k, "ko"),
        traderTriggerKindLabel(k, "en"),
      ]),
      ...Object.values(TRADER_TRIGGER_STATE_LABEL).flatMap((label) => [label.ko, label.en]),
      traderTriggerStateLabel("active_trigger", "ko"),
      traderTriggerStateLabel("deescalation", "en"),
    ];
    const hits = strings.filter((s) => banned.test(s));
    expect(hits).toEqual([]);
  });

  it("갈래별 참고 심볼 매핑이 요구와 정확히 같다", () => {
    const expected: Record<TraderTriggerKind, string[]> = {
      shipping_reroute_halt: ["BDRY", "ZIM", "CL=F", "BZ=F"],
      supply_force_majeure: ["CL=F", "NG=F", "TTF", "FCX", "ALB", "TSM", "LRCX"],
      evacuation_no_fly: ["^VIX", "GC=F", "JETS", "LMT"],
      financial_sanction_shock: ["DX-Y.NYB", "TLT", "^VIX", "BTC-USD", "GS"],
    };
    for (const kind of TRADER_TRIGGER_ORDER) {
      expect(traderTriggerSymbols(kind)).toEqual(expected[kind]);
    }
  });

  it("selectTraderTriggers — 최신순·링크 중복 제거·시간창·상한", () => {
    const items: NewsStreamItem[] = [
      streamItem("a", {
        title: "Maersk suspends all Red Sea transits",
        link: "https://www.reuters.com/a",
        pubDate: "2026-12-20T09:00:00Z",
      }),
      streamItem("b", {
        title: "EU adopts sweeping sanctions package on Russia",
        link: "https://www.reuters.com/b",
        pubDate: "2026-12-20T11:00:00Z",
      }),
      streamItem("c", {
        title: "Maersk suspends all Red Sea transits",
        link: "https://www.reuters.com/a", // 중복 링크
        pubDate: "2026-12-20T10:00:00Z",
      }),
      streamItem("d", {
        title: "Libya's NOC declares force majeure at Sharara oil field",
        link: "https://www.reuters.com/d",
        pubDate: "2026-12-10T10:00:00Z", // 시간창 밖
      }),
      streamItem("e", { title: "Analysts warn Maersk could halt Red Sea shipping", link: "https://www.reuters.com/e" }),
      streamItem("f", {
        title: "EASA prohibits flights over Iranian airspace",
        link: "https://www.reuters.com/f",
        pubDate: "2026-12-20T08:00:00Z",
      }),
    ];
    const rows = selectTraderTriggers(items, { now: NOW, limit: 2 });
    expect(rows.map((r) => r.item.id)).toEqual(["b", "a"]);
    const all = selectTraderTriggers(items, { now: NOW, limit: 10 });
    expect(all.map((r) => r.item.id)).toEqual(["b", "a", "f"]);
    expect(selectTraderTriggers([], { now: NOW })).toEqual([]);
  });

  it("selectTraderTriggers — 트리거가 없으면 빈 배열", () => {
    const items = [
      streamItem("x", { title: "Weather forecast for the weekend", link: "https://www.reuters.com/x" }),
      streamItem("y", { title: "Oil prices edge higher in quiet trade", link: "https://www.reuters.com/y" }),
    ];
    expect(selectTraderTriggers(items, { now: NOW })).toEqual([]);
  });

  it("배너 문장 판별(classifyTraderTriggerForAlert) — 제목만으로 동작하고 추측은 거른다", () => {
    const hit = classifyTraderTriggerForAlert({ title: "Maersk suspends all Red Sea transits", text: "reuters.com" });
    expect(hit?.kind).toBe("shipping_reroute_halt");
    expect(hit?.state).toBe("active_trigger");
    expect(classifyTraderTriggerForAlert({ title: "Analysts warn Maersk could halt Red Sea shipping" })).toBeNull();
    expect(classifyTraderTriggerForAlert({ title: "" })).toBeNull();
  });
});
