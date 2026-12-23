import { describe, expect, it } from "vitest";
import {
  MIN_BRIEF_SOURCES,
  WEB_BRIEF_ABSTRACT_LABEL,
  WEB_BRIEF_KEY_VERSION,
  WEB_BRIEF_REFERENCES_LABEL,
  WEB_BRIEF_SECTIONS,
  assembleWebBriefText,
  buildWebBriefSystem,
  buildWebBriefUser,
  fallbackWebBrief,
  hasEnoughVerifiedSources,
  parseWebBriefResponse,
  sanitizeWebBriefInput,
  webBriefKey,
  webBriefSourcesOf,
  webBriefGroundingTextOf,
  type WebBriefInput,
} from "@/lib/deepReport/webBrief";
import { deskStyleTells } from "@/lib/llm/deskStyle";

function input(patch: Partial<WebBriefInput> = {}): WebBriefInput {
  return {
    lang: "ko",
    anchorKind: "case",
    title: "러시아군, 오리히우 점령 주장",
    place: "우크라이나 자포리자",
    dateLabel: "2026-12-09",
    verdict: { label: "유력", tone: "likely", basis: "독립 매체 두 곳이 같은 사안을 전했다" },
    counts: { checked: 5, confirmed: 1, likely: 1, noData: 3, articles: 2, official: 1, research: 2 },
    officialDocs: [
      {
        org: "우크라이나 국방부",
        title: "Statement on Orikhiv",
        date: "2026-12-09",
        url: "https://example.gov/orikhiv",
        summary: "The ministry says the town remains under Ukrainian control.",
      },
    ],
    researchItems: [
      {
        org: "Critical Threats",
        title: "Russian Offensive Campaign Assessment",
        date: "2026-12-06",
        url: "https://example.org/ct",
        quote: "Neither Russian nor Ukrainian sources reported ground activity in the Orikhiv tactical area.",
        bodySeen: false,
      },
      {
        org: "RUSI",
        title: "Ukraine straddles diverging fronts",
        date: "2026-11-18",
        url: "https://example.org/rusi",
        quote: null,
        summary: "RUSI writes that Ukraine faces diverging pressure on its northern and southern fronts.",
        bodySeen: false,
      },
    ],
    articles: [
      {
        org: "Kyiv Post",
        title: "Gerasimov claims Orikhiv captured",
        date: "2026-12-09",
        url: "https://example.org/kp",
        summary: "Russia's top general said the town had fallen, though local officials denied it.",
      },
      {
        org: "Ukrainska Pravda",
        title: "Orikhiv is not occupied",
        date: "2026-12-09",
        url: "https://example.org/up",
        summary: "Ukraine's military says Orikhiv remains under Ukrainian control.",
      },
    ],
    gaps: ["현장 영상 확인 안 됨"],
    checks: ["12월 7일 이후 ISW 평가", "러시아 측부인 발표", "자포리자 시 공격 기록"],
    ...patch,
  };
}

function liveInput(patch: Partial<WebBriefInput> = {}): WebBriefInput {
  return {
    lang: "ko",
    anchorKind: "live",
    title: "호르무즈 봉쇄가 1월 안에 발표될까?",
    place: "실시간 시장·실물·거시 스냅샷",
    dateLabel: "2026-12-19 16:20 KST",
    verdict: null,
    counts: { checked: 0, confirmed: 0, likely: 0, noData: 1, articles: 1, official: 1, research: 1, markets: 1, signals: 1 },
    marketRows: [
      {
        venue: "Polymarket",
        question: "호르무즈 봉쇄가 1월 안에 발표될까?",
        url: "https://polymarket.com/e/hormuz",
        probabilityPct: 34.0,
        changePp24h: 12.4,
        volumeUsd: 1_200_000,
        causeKind: "news",
        cause: "Reuters — Iran closes strait",
        kalshiProbabilityPct: 27.0,
        kalshiSpreadPp: 7.0,
        kalshiUrl: "https://kalshi.com/m/hormuz",
        daysToClose: 12,
      },
    ],
    signalRows: [
      {
        label: "호르무즈 통항",
        value: "+41.0%",
        detail: "최근 7일 일평균 21.0척 · 평소 기준선 15.0척 (2026-12-17 기준)",
        source: "IMF PortWatch",
        url: "https://site.test/chokepoints",
        tone: "alert",
      },
    ],
    marketState: "ok",
    signalState: "ok",
    snapshotId: "live:m1:abc123",
    officialDocs: [
      {
        org: "미국 재무부 해외자산통제국(OFAC)",
        title: "Iran Sanctions Update",
        date: "2026-12-18",
        url: "https://example.gov/ofac",
        summary: "The Treasury Department updated its Iran sanctions designations.",
      },
    ],
    researchItems: [
      {
        org: "CSIS",
        title: "Hormuz and the Gulf",
        date: "2026-12-17",
        url: "https://example.org/csis",
        quote: "Transit risk has risen since the strikes.",
        bodySeen: false,
      },
    ],
    articles: [
      {
        org: "Reuters",
        title: "Iran closes strait",
        date: "2026-12-19",
        url: "https://news.test/a",
        summary: "Reuters reports that Iran has moved to close the Strait of Hormuz.",
      },
    ],
    gaps: ["촉발 요인이 확인되지 않았습니다."],
    checks: ["확률이 변동 이전 수준으로 되돌아가는지", "해협 통과량 다음 갱신", "새 공식 문서"],
    ...patch,
  };
}

const validModel = JSON.stringify({
  thesis: "점령 주장을 뒷받침하는 독립 근거는 아직 없다.",
  summary:
    "러시아 측이 오리히우 점령을 주장했지만, 독립 기관은 그 지역 지상 활동을 보고하지 않았다. 예측시장 가격은 붙어 있지 않다. 어느 쪽도 결정적 근거를 내지 못한 상태다.",
  sections: {
    market: ["러시아 측은 오리히우를 점령했다고 주장했다[[1]][[2]]. 우크라이나 측은 계속 통제 중이라고 밝혔다."],
    empirical: ["이 사안에는 실시간으로 확인된 실물·거시 지표가 없다."],
    official: ["미국 연구기관은 {{q:4}}라고 썼다[[3]]."],
    counter: ["현장 영상이 확인되어 러시아 측 주장과 어긋나면 1차 가설은 반증된다[[1]]."],
    conclusion: ["이 부분은 위 근거에서 이끌어 낸 추론이다. 점령 주장은 아직 보고 단계에 머문다[[1]]."],
  },
  watch: ["12월 7일 이후 현장 영상이 나오는가", "러시아 측부인이 발표하는가", "자포리자시 공격 기록이 이어지는가"],
  limits: ["근거 5건으로 썼다.", "제목과 요약만 봤다.", "자료가 없는 기간은 아무 일도 없었다는 뜻이 아니다."],
});

const liveModel = JSON.stringify({
  thesis: "호르무즈 봉쇄 확률의 급등은 실물 통항 급증과 약한 공식 문서 근거가 어긋난 상태다.",
  summary:
    "Polymarket은 이 질문의 확률을 34.0%로 매기고 24시간 동안 12.4%p 움직였다. Kalshi와는 7.0%p 차이가 난다. 실물 지표와 공식 문서를 견줘 이 움직임의 근거를 검증한다.",
  sections: {
    market: ["Polymarket 확률은 24시간 12.4%p 올랐고 Kalshi와는 7.0%p 차이를 보였다[[1]]. 최근 보도가 촉발 요인으로 지목됐다[[3]]."],
    empirical: ["국제통화기금 PortWatch에 따르면 호르무즈 통항은 기준선 대비 41.0% 늘었다[[2]]. 이 수치는 공식 피드에서 온 것이다."],
    official: ["1차 공식 문서는 제재 현행 유지에 머문다[[4]]. 연구기관은 통항 위험이 커졌다고 본다{{q:5}}."],
    counter: ["확률이 21.6%로 되돌아가면 일시적 충격으로 읽는다[[1]]. 촉발 요인이 확인되지 않으면 대안 가설이 힘을 얻는다."],
    conclusion: ["확률 34.0%가 유지되는지가 다음 관측 지표다[[1]]. 참고문헌은 아래 번호순이다."],
  },
  watch: ["확률이 변동 이전 수준으로 되돌아가는지", "해협 통과량 다음 갱신", "새 공식 문서가 나오는지"],
  limits: ["근거 5건으로 썼다.", "실시간 값은 스냅샷 시각 기준이다."],
});

describe("웹 심층 보고서 근거 목록", () => {
  it("보도 → 정부 문서 → 연구기관 순서로 번호를 매기고 같은 주소는 한 번만 센다", () => {
    const base = input();
    const sources = webBriefSourcesOf({
      ...base,
      officialDocs: [...base.officialDocs, { ...base.officialDocs[0]!, title: "중복 문서" }],
    });
    expect(sources.map((s) => s.kind)).toEqual(["news", "news", "official", "research", "research"]);
    expect(sources.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    expect(sources.find((s) => s.kind === "official")!.title).toBe("Statement on Orikhiv");
  });

  it("실시간 논문은 시장 가격 → 실물·거시 지표 → 보도 → 공식 문서 → 연구기관 순서다", () => {
    const sources = webBriefSourcesOf(liveInput());
    expect(sources.map((s) => s.kind)).toEqual(["market", "signal", "news", "official", "research"]);
    expect(sources.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    const market = sources[0]!;
    expect(market.org).toBe("Polymarket");
    expect(market.url).toBe("https://polymarket.com/e/hormuz");
    expect(market.summary).toContain("34.0%");
    expect(market.summary).toContain("+12.4%p");
    expect(market.summary).toContain("Kalshi 27.0% (괴리 +7.0%p)");
    const signal = sources[1]!;
    expect(signal.kind).toBe("signal");
    expect(signal.org).toBe("IMF PortWatch");
    expect(signal.title).toBe("호르무즈 통항 +41.0%");
    expect(signal.summary).toContain("일평균 21.0척");
  });

  it("http(s)가 아닌 주소와 발췌 없는 자료는 근거 목록에서 뺀다", () => {
    const sources = webBriefSourcesOf(
      input({
        articles: [
          {
            org: "Kyiv Post",
            title: "t",
            date: "2026-12-09",
            url: "javascript:alert(1)",
            summary: "This outlet published a summary but has no usable original link.",
          },
        ],
        researchItems: [
          { org: "RUSI", title: "r", date: "2026-11-18", url: "https://example.org/r", quote: null, bodySeen: true },
        ],
      }),
    );
    expect(sources.map((s) => s.kind)).toEqual(["official"]);
    expect(sources.some((s) => s.url === null)).toBe(false);
    expect(sources.some((s) => s.org === "RUSI")).toBe(false);
  });

  it("제목만 있거나 발췌가 제목을 되풀이하는 자료는 거르고, 검증 근거가 모자라면 기준 미만으로 판별한다", () => {
    const titleOnly = input({
      anchorKind: "issue",
      verdict: null,
      articles: [
        { org: "Kyiv Post", title: "Gerasimov claims Orikhiv captured", date: "2026-12-09", url: "https://example.org/kp", summary: null },
        {
          org: "Ukrainska Pravda",
          title: "Orikhiv is not occupied",
          date: "2026-12-09",
          url: "https://example.org/up",
          summary: "Orikhiv is not occupied.",
        },
      ],
      officialDocs: [
        { org: "우크라이나 국방부", title: "Statement on Orikhiv", date: "2026-12-09", url: "https://example.gov/o", summary: "Statement on Orikhiv" },
      ],
      researchItems: [
        {
          org: "Critical Threats",
          title: "Russian Offensive Campaign Assessment",
          date: "2026-12-06",
          url: "https://example.org/ct",
          quote: "Too short.",
          bodySeen: false,
        },
        {
          org: "RUSI",
          title: "Ukraine straddles diverging fronts",
          date: "2026-11-18",
          url: "https://example.org/rusi",
          quote: null,
          bodySeen: false,
        },
      ],
    });
    const sources = webBriefSourcesOf(titleOnly);
    expect(sources).toEqual([]);
    expect(hasEnoughVerifiedSources(sources)).toBe(false);
    expect(MIN_BRIEF_SOURCES).toBe(3);

    const oneVerified = input({
      articles: [],
      officialDocs: [],
      researchItems: [
        {
          org: "Critical Threats",
          title: "Russian Offensive Campaign Assessment",
          date: "2026-12-06",
          url: "https://example.org/ct",
          quote: "Neither Russian nor Ukrainian sources reported ground activity in the Orikhiv tactical area.",
          bodySeen: false,
        },
      ],
    });
    expect(webBriefSourcesOf(oneVerified)).toHaveLength(1);
    expect(hasEnoughVerifiedSources(webBriefSourcesOf(oneVerified))).toBe(false);
    expect(hasEnoughVerifiedSources(webBriefSourcesOf(input()))).toBe(true);
  });

  it("초록·참고문헌 화면 제목이 있다", () => {
    expect(WEB_BRIEF_ABSTRACT_LABEL.ko).toBe("초록 (Abstract)");
    expect(WEB_BRIEF_REFERENCES_LABEL.ko).toBe("참고문헌");
    expect(WEB_BRIEF_ABSTRACT_LABEL.en).toBe("Abstract");
    expect(WEB_BRIEF_REFERENCES_LABEL.en).toBe("References");
  });
});

describe("웹 심층 보고서 프롬프트 — 논문형 6단", () => {
  it("초록과 1~5장 구조, JSON 열쇠, 번호표 규칙을 이른다", () => {
    const ko = buildWebBriefSystem("ko");
    expect(ko).toContain("논문형 6단 구조");
    expect(ko).toContain("초록(Abstract)");
    expect(ko).toContain("1. 문제 제기와 시장 가격 반영");
    expect(ko).toContain("2. 실물·거시 실증 근거");
    expect(ko).toContain("3. 1차 공식 문서와 연구기관 대조");
    expect(ko).toContain("4. 반론 및 대안 가설");
    expect(ko).toContain("5. 결론·검증 기준 및 참고문헌");
    expect(ko).toContain('"market"');
    expect(ko).toContain('"empirical"');
    expect(ko).toContain('"official"');
    expect(ko).toContain('"counter"');
    expect(ko).toContain('"conclusion"');
    expect(ko).toContain("[[3]]");
    expect(ko).toContain("{{q:3}}");
    expect(ko).toContain("인용문을 직접 타이핑하지 않고");
    expect(ko).toContain("제목만 있는 자료는 근거에서 뺐다");
    const en = buildWebBriefSystem("en");
    expect(en).toContain("THESIS-PAPER STRUCTURE");
    expect(en).toContain("1. Thesis and market pricing");
    expect(en).toContain("2. Empirical physical and macro evidence");
    expect(en).toContain("3. Official dispatches and think-tank synthesis");
    expect(en).toContain("4. Counter-thesis and falsification");
    expect(en).toContain("5. Conclusion, watchlist and references");
    expect(en).toContain("quote verified");
    expect(en).toContain("Title-only material is excluded");
    expect(en).toContain('"limits"');
  });

  it("시장 가격(폴리마켓·칼시 괴리·큰손·보도), 실물·거시 지표, 공식 문서·싱크탱크 대조, 반증 조건을 풀어 쓰라고 이른다", () => {
    const ko = buildWebBriefSystem("ko");
    expect(ko).toContain("Polymarket·Kalshi의 %p 변화");
    expect(ko).toContain("두 거래소의 확률 괴리");
    expect(ko).toContain("큰손 체결이나 보도라는 촉발 요인");
    expect(ko).toContain("해협 통과량");
    expect(ko).toContain("EU 가스 저장고");
    expect(ko).toContain("전력 도매가");
    expect(ko).toContain("미 연방준비제도 순유동성");
    expect(ko).toContain("MOVE 지수");
    expect(ko).toContain("미 국채 입찰");
    expect(ko).toContain("없는 지표는 만들지 않고");
    expect(ko).toContain("자료 없음");
    expect(ko).toContain("국방부·재무부(OFAC)·산업안보국(BIS)·유엔 안보리·IAEA");
    expect(ko).toContain("싱크탱크 보고서");
    expect(ko).toContain("일치하고 어디서 갈리는지");
    expect(ko).toContain("1차 가설을 뒤집을 구체적 조건과 반대 신호");
    expect(ko).toContain("반증");
    // 외부 API 약어를 기관 이름으로 쓰라고 이른다
    expect(ko).toContain("외부 API 약어를 그대로 쓰지 않고 기관 이름을 쓴다");
    expect(ko).not.toContain("FRED");
    expect(ko).not.toContain("AGSI+");

    const en = buildWebBriefSystem("en");
    expect(en).toContain("Polymarket and Kalshi percentage-point moves");
    expect(en).toContain("MOVE index");
    expect(en).toContain("U.S. Treasury auction");
    expect(en).toContain("Counter-thesis and falsification");
    expect(en).toContain("falsify");
    expect(en).not.toContain("FRED");
  });

  it("다각도 해부 지시와 출처 나열 금지를 갖는다", () => {
    const ko = buildWebBriefSystem("ko");
    expect(ko).toContain("다각도 해부");
    expect(ko).toContain("속 내용부터 짚는다");
    expect(ko).toContain("시장과 공급망 파장");
    expect(ko).toContain("비어 있다고 적고");
    expect(ko).toContain("출처를 줄 세우는 서술은 쓰지 않는다");
    const en = buildWebBriefSystem("en");
    expect(en).toContain("MULTI-ANGLE DISSECTION");
    expect(en).toContain("market and supply-chain consequences");
    expect(en).toContain("Never line sources up");
    expect(en).not.toMatch(/[\u2014\u2013]/);
    expect(ko).not.toMatch(/[\u2014\u2013]/);
  });

  it("넘긴 근거만 사용자 프롬프트에 넣고, 시장·지표 근거의 수치와 인용 확인 여부를 표시한다", () => {
    const base = input();
    const sources = webBriefSourcesOf(base);
    const user = buildWebBriefUser(base, sources);
    expect(user).toContain("[1] Kyiv Post");
    expect(user).toContain("인용 확인");
    expect(user).not.toContain("제목만 확인");
    expect(user).toContain("비어 있는 칸");

    const live = liveInput();
    const liveSources = webBriefSourcesOf(live);
    const liveUser = buildWebBriefUser(live, liveSources);
    expect(liveUser).toContain("실시간 시장 스냅샷: 2026-12-19 16:20 KST");
    expect(liveUser).toContain("중심 질문: 호르무즈 봉쇄가 1월 안에 발표될까?");
    expect(liveUser).toContain("[1] Polymarket · 시장 가격");
    expect(liveUser).toContain("측정값: 현재 확률 34.0% · 24시간 +12.4%p");
    expect(liveUser).toContain("[2] IMF PortWatch · 실물·거시 지표");
    expect(liveUser).toContain("측정값: 최근 7일 일평균 21.0척");
    expect(liveUser).toContain("수치 원문");
  });

  it("근거 목록 뒤에 쓰는 법을 한 번 더 두어 마지막 지시로 남긴다", () => {
    const base = input();
    const user = buildWebBriefUser(base, webBriefSourcesOf(base));
    expect(user).toContain("쓰는 법");
    expect(user.indexOf("쓰는 법")).toBeGreaterThan(user.indexOf("쓸 수 있는 근거"));
    expect(user.slice(user.indexOf("쓰는 법"))).toContain("주석에 맡긴다");
    const issue = input({ anchorKind: "issue", verdict: null, facts: ["센 값"] });
    const issueUser = buildWebBriefUser(issue, webBriefSourcesOf(issue));
    expect(issueUser).toContain("쓰는 법");
    expect(issueUser.indexOf("쓰는 법")).toBeGreaterThan(issueUser.indexOf("쓸 수 있는 근거"));
    expect(issueUser).toContain("센 것");
    const en = buildWebBriefUser(input({ lang: "en" }), webBriefSourcesOf(input({ lang: "en" })));
    expect(en).toContain("HOW TO WRITE");
    expect(en).toContain("the notes carry them");
    const live = liveInput();
    const liveUser = buildWebBriefUser(live, webBriefSourcesOf(live));
    expect(liveUser).toContain("쓰는 법");
    expect(liveUser.indexOf("쓰는 법")).toBeGreaterThan(liveUser.indexOf("쓸 수 있는 근거"));
  });

  it("시장·지표 자료가 없으면 받지 못함과 해당 없음을 구분해 적는다", () => {
    const live = liveInput({ marketState: "empty", signalState: "unavailable", marketRows: [], signalRows: [] });
    const user = buildWebBriefUser(live, webBriefSourcesOf(live));
    expect(user).toContain("예측시장 자료: 받았고 해당 없음 · 실물·거시 자료: 받지 못함");
  });
});

describe("웹 심층 보고서 조립", () => {
  it("번호표를 [n]으로 바꾸고 인용 표지는 본문에 원문을 넣지 않고 각주 번호로만 바꾼다", () => {
    const sources = webBriefSourcesOf(input());
    const out = assembleWebBriefText("그 기관은 {{q:4}}라고 썼다[[4]].", sources);
    expect(out.issues).toEqual([]);
    expect(out.text).not.toContain("Neither Russian nor Ukrainian sources");
    expect(out.text).toContain("[4]");
    expect(out.text).not.toContain("{{q:");
    const adjacent = assembleWebBriefText("그 기관은 이렇게 봤다 {{q:4}}[[4]].", sources);
    expect(adjacent.text.split("[4]").length - 1).toBe(1);
  });

  it("없는 번호와 인용 없는 근거의 인용 표지를 표시하고 지운다", () => {
    const sources = webBriefSourcesOf(input());
    const out = assembleWebBriefText("없는 근거[[99]]와 인용 없는 글{{q:2}}", sources);
    expect(out.issues).toContain("unknown-marker:99");
    expect(out.issues).toContain("quote-without-source:2");
    expect(out.text).not.toContain("[[");
  });
});

describe("웹 심층 보고서 응답 다듬기 — 논문형 6단", () => {
  it("초록과 다섯 장, 신호 셋, 한계가 다 서면 화면 모양으로 돌려준다", () => {
    const sources = webBriefSourcesOf(input());
    const parsed = parseWebBriefResponse(validModel, sources);
    expect(parsed).not.toBeNull();
    expect(parsed!.brief.sections.map((s) => s.id)).toEqual(WEB_BRIEF_SECTIONS.map((s) => s.id));
    expect(parsed!.brief.sections.map((s) => s.id)).toEqual(["market", "empirical", "official", "counter", "conclusion"]);
    expect(parsed!.brief.watch).toHaveLength(3);
    expect(parsed!.brief.summary).toContain("예측시장 가격은 붙어 있지 않다");
    expect(parsed!.brief.sections[2]!.paragraphs[0]).not.toContain("“Neither Russian");
    expect(parsed!.brief.sections[2]!.paragraphs[0]).toContain("[4]");
    expect(parsed!.issues).toEqual([]);
  });

  it("실시간 논문 모델 응답의 시장·지표·공식·반증 각주를 그대로 잇는다", () => {
    const sources = webBriefSourcesOf(liveInput());
    const parsed = parseWebBriefResponse(liveModel, sources);
    expect(parsed).not.toBeNull();
    expect(parsed!.issues).toEqual([]);
    const text = parsed!.brief.sections.flatMap((s) => s.paragraphs).join(" ");
    expect(text).toContain("34.0%");
    expect(text).toContain("21.6%");
    expect(text).toContain("[1]");
    expect(text).toContain("[2]");
    expect(text).toContain("[4]");
    expect(text).toContain("[5]");
    expect(parsed!.brief.summary).toContain("Kalshi와는 7.0%p");
  });

  it("장이 빠지면 null — 화면은 폴백으로 간다", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sections = { ...(raw.sections as Record<string, unknown>) };
    delete sections.counter;
    const sources = webBriefSourcesOf(input());
    expect(parseWebBriefResponse(JSON.stringify({ ...raw, sections }), sources)).toBeNull();
  });

  it("근거에 없는 직접 인용이 든 문장만 빼고, 나머지 글은 살린다", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sections = { ...(raw.sections as Record<string, unknown>) };
    sections.market = ['한 매체는 "Russian forces captured the town after two days of fighting"라고 전했다[[1]]. 우크라이나 측은 점령을 부인했다[[2]].'];
    const sources = webBriefSourcesOf(input());
    const parsed = parseWebBriefResponse(JSON.stringify({ ...raw, sections }), sources);
    expect(parsed?.issues).toContain("unverified-quote");
    const market = parsed!.brief.sections[0]!.paragraphs.join(" ");
    expect(market).not.toContain("two days of fighting");
    expect(market).toContain("점령을 부인했다[2]");
  });

  it("없는 번호를 단 문장만 빼고, 장이 통째로 비면 null", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sources = webBriefSourcesOf(input());
    const partial = { ...(raw.sections as Record<string, unknown>), empirical: ["없는 근거다[[9]]. 기관마다 강조점이 다르다[[5]]."] };
    const kept = parseWebBriefResponse(JSON.stringify({ ...raw, sections: partial }), sources);
    expect(kept?.issues).toContain("unknown-marker:9");
    expect(kept!.brief.sections[1]!.paragraphs.join(" ")).not.toContain("없는 근거");
    const empty = { ...(raw.sections as Record<string, unknown>), empirical: ["없는 근거다[[9]]."] };
    expect(parseWebBriefResponse(JSON.stringify({ ...raw, sections: empty }), sources)).toBeNull();
  });

  it("근거 글의 제목을 따옴표로 옮긴 것은 지어낸 인용으로 보지 않는다", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sections = { ...(raw.sections as Record<string, unknown>) };
    sections.market = ['키이우포스트는 "Gerasimov claims Orikhiv captured"라는 제목으로 전했다[[1]].'];
    const sources = webBriefSourcesOf(input());
    const parsed = parseWebBriefResponse(JSON.stringify({ ...raw, sections }), sources);
    expect(parsed?.issues).toEqual([]);
    expect(parsed!.brief.sections[0]!.paragraphs[0]).toContain("Gerasimov claims Orikhiv captured");
  });

  it("신호가 둘이면 셋으로 채우고, 하나뿐이면 null", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sources = webBriefSourcesOf(input());
    const two = parseWebBriefResponse(JSON.stringify({ ...raw, watch: ["가", "나"] }), sources);
    expect(two!.brief.watch).toHaveLength(3);
    expect(parseWebBriefResponse(JSON.stringify({ ...raw, watch: ["가"] }), sources)).toBeNull();
  });

  it("근거에 없는 URL·수치가 든 문장은 빼고 issues에 남긴다", () => {
    const base = input();
    const sources = webBriefSourcesOf(base);
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sections = { ...(raw.sections as Record<string, unknown>) };
    sections.market = ["러시아 측은 점령했다고 주장했다[[1]]. 자세한 내용은 https://fake.example/x 에서 확인한다."];
    sections.conclusion = ["수출은 73% 줄었다[[1]]. 점령 주장은 보고 단계에 머문다[[1]]."];
    const parsed = parseWebBriefResponse(
      JSON.stringify({ ...raw, sections }),
      sources,
      "ko",
      webBriefGroundingTextOf(base, sources),
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.issues).toContain("grounding:fabricated-url");
    expect(parsed!.issues).toContain("grounding:unsupported-number");
    const market = parsed!.brief.sections[0]!.paragraphs.join(" ");
    expect(market).not.toContain("fake.example");
    expect(market).toContain("점령했다고 주장했다[1]");
    const conclusion = parsed!.brief.sections[4]!.paragraphs.join(" ");
    expect(conclusion).not.toContain("73%");
    expect(conclusion).toContain("보고 단계에 머문다[1]");
  });
});

describe("웹 심층 보고서 폴백 — 논문형 6단", () => {
  it("근거가 없어도 다섯 장과 신호 셋을 세우고, 없는 인용을 만들지 않는다", () => {
    const base = input({ articles: [], researchItems: [], officialDocs: [] });
    const sources = webBriefSourcesOf(base);
    const fallback = fallbackWebBrief(base, sources);
    expect(fallback.sections).toHaveLength(5);
    expect(fallback.watch).toHaveLength(3);
    expect(fallback.limits.length).toBeGreaterThanOrEqual(2);
    const all = JSON.stringify(fallback);
    expect(all).not.toContain("{{q:");
    expect(fallback.sections[1]!.paragraphs[0]).toContain("실시간 실물·거시 지표가 붙어 있지 않아");
    expect(fallback.sections[0]!.paragraphs[0]).toContain("예측시장 가격이 붙어 있지 않아");
    expect(fallback.sections[2]!.paragraphs.join(" ")).toContain("1차 공식 문서는 우리 자료에 아직 없다");
    expect(fallback.sections[3]!.paragraphs.join(" ")).toContain("반증");
  });

  it("실시간 논문 폴백: 초록에 현재 확률, 1장에 %p·Kalshi 괴리, 2장에 실물 지표를 각주로 잇는다", () => {
    const base = liveInput();
    const sources = webBriefSourcesOf(base);
    const body = fallbackWebBrief(base, sources);
    expect(body.sections.map((s) => s.id)).toEqual(["market", "empirical", "official", "counter", "conclusion"]);
    expect(body.summary).toContain("34.0%");
    expect(body.summary).toContain("+12.4%p");
    expect(body.summary).toContain("7.0%p");
    expect(body.sections[0]!.paragraphs.join(" ")).toContain("Polymarket");
    expect(body.sections[0]!.paragraphs.join(" ")).toContain("+12.4%p");
    expect(body.sections[0]!.paragraphs.join(" ")).toContain("Kalshi는 27.0%");
    expect(body.sections[0]!.paragraphs.join(" ")).toContain("[1]");
    expect(body.sections[1]!.paragraphs.join(" ")).toContain("IMF PortWatch");
    expect(body.sections[1]!.paragraphs.join(" ")).toContain("+41.0%");
    expect(body.sections[1]!.paragraphs.join(" ")).toContain("[2]");
    expect(body.sections[2]!.paragraphs.join(" ")).toContain("CSIS");
    expect(body.sections[2]!.paragraphs.join(" ")).toContain("[4]");
    expect(body.sections[2]!.paragraphs.join(" ")).toContain("[5]");
    expect(body.sections[3]!.paragraphs.join(" ")).toContain("21.6%");
    expect(body.sections[3]!.paragraphs.join(" ")).toContain("반증 조건");
    expect(body.sections[4]!.paragraphs.join(" ")).toContain("참고문헌");
    expect(body.watch).toHaveLength(3);
    // 모든 번호 근거가 본문에 서고, 제목은 본문이 아닌 참고문헌에만 있다
    const all = JSON.stringify(body);
    for (const source of sources) {
      expect(all).toContain(`[${source.n}]`);
      expect(all).not.toContain(source.title);
    }
    expect(deskStyleTells(all)).toEqual([]);
  });

  it("실시간 논문 폴백: 지표를 받지 못하면 2장을 비웠다고 적고 수치를 지어내지 않는다", () => {
    const base = liveInput({ signalRows: [], signalState: "unavailable" });
    const body = fallbackWebBrief(base, webBriefSourcesOf(base));
    expect(body.sections[1]!.paragraphs.join(" ")).toContain("실물·거시 자료를 받지 못해 이 장을 비웠다");
    expect(body.sections[1]!.paragraphs.join(" ")).not.toContain("IMF PortWatch");
    expect(body.summary).toContain("실물·거시 자료는 받지 못했다");
  });

  it("실시간 논문 폴백: 급변이 없으면 기준을 넘은 질문이 없다고 적는다", () => {
    const base = liveInput({
      title: "오늘의 실물·거시·공식 원문 기록",
      marketRows: [],
      marketState: "empty",
      counts: { checked: 0, confirmed: 0, likely: 0, noData: 1, articles: 0, official: 1, research: 1, markets: 0, signals: 1 },
    });
    const body = fallbackWebBrief(base, webBriefSourcesOf(base));
    expect(body.thesis).toContain("기준을 넘어 크게 움직인 예측시장 질문이 없다");
    expect(body.sections[0]!.paragraphs.join(" ")).toContain("예측시장 가격이 붙어 있지 않아");
    expect(body.summary).toContain("실물·거시 지표 1건");
  });

  it("실시간 영어 폴백도 같은 차례와 수치를 유지한다", () => {
    const base = liveInput({ lang: "en" });
    const body = fallbackWebBrief(base, webBriefSourcesOf(base));
    expect(body.summary).toContain("34.0%");
    expect(body.sections[0]!.paragraphs.join(" ")).toContain("Polymarket");
    expect(body.sections[1]!.paragraphs.join(" ")).toContain("According to IMF PortWatch");
    expect(body.watch).toHaveLength(3);
  });

  it("원칙 문장 대신 받아 둔 자료의 제목·요약으로 장을 채운다", () => {
    const base = input({
      officialDocs: [
        { org: "우크라이나 국방부", title: "Statement on Orikhiv", date: "2026-12-09", url: "https://example.gov/o", summary: "The town remains under Ukrainian control" },
      ],
    });
    const fallback = fallbackWebBrief(base, webBriefSourcesOf(base));
    const all = JSON.stringify(fallback);
    expect(all).not.toContain("장을 채우려고 갈등을 만들지 않습니다");
    expect(all).not.toContain("이 부분은 인용된 주장이 아니라");
    expect(all).not.toContain("이 요약은 이미 받아 둔 자료만으로");
    expect(all).not.toContain("The town remains under Ukrainian control".repeat(0) + "Gerasimov claims Orikhiv captured");
    expect(fallback.summary).toContain("Kyiv Post");
    expect(all).toContain("The town remains under Ukrainian control");
    expect(fallback.sections[2]!.paragraphs.join(" ")).toContain("Critical Threats");
    expect(fallback.limits[0]).toContain("모델 글을 받지 못해");
  });

  it("장기 사안은 판정 없이 쌓인 자료로 쓰고, 조사를 받침에 맞춘다", () => {
    const base = input({
      anchorKind: "issue",
      title: "이란 핵",
      verdict: null,
      articles: [],
      gaps: [],
      checks: [],
      facts: ["최근 30일 연구기관 글은 4건으로 그 전 30일과 같고, 공식 문서는 2건(그 전 1건)입니다.", "함께 걸렸다는 것은 한 글이 두 사안을 같이 다뤘다는 뜻입니다."],
    });
    const fallback = fallbackWebBrief(base, webBriefSourcesOf(base));
    expect(fallback.sections).toHaveLength(5);
    expect(fallback.watch).toHaveLength(3);
    expect(fallback.thesis).toContain("이란 핵은 장기 사안");
    expect(JSON.stringify(fallback)).not.toContain("(는)");
    expect(JSON.stringify(fallback)).toContain("최근 30일 연구기관 글은 4건");
    expect(fallback.sections[1]!.paragraphs.join(" ")).toContain("최근 30일 연구기관 글은 4건");
  });

  it("장기 사안 요청은 받고, 사실 문장도 다듬어 넘긴다", () => {
    const parsed = sanitizeWebBriefInput({ ...input(), anchorKind: "issue", facts: ["  센 값  ", 3, "다른 값"] });
    expect(parsed?.anchorKind).toBe("issue");
    expect(parsed?.facts).toEqual(["센 값", "다른 값"]);
    const user = buildWebBriefUser(parsed!, webBriefSourcesOf(parsed!));
    expect(user).toContain("장기 사안: 러시아군, 오리히우 점령 주장");
    expect(user).toContain("- 센 값");
  });

  it("폴백 문장에 기계적 연결 문구가 남지 않는다", () => {
    const live = fallbackWebBrief(liveInput(), webBriefSourcesOf(liveInput()));
    const all = JSON.stringify(live);
    expect(all).not.toContain("이 글은");
    expect(all).not.toContain("나눠 본다");
    expect(all).not.toContain("견줬고");
    expect(all).not.toContain("첫 약점");
  });

  it("보도·문서 요약을 근거 줄에 함께 넘긴다", () => {
    const base = input({ articles: [{ org: "Kyiv Post", title: "Gerasimov claims Orikhiv captured", date: "2026-12-09", url: "https://example.org/kp", summary: "Russia's top general said the town fell" }] });
    const user = buildWebBriefUser(base, webBriefSourcesOf(base));
    expect(user).toContain("발행처·피드 요약: Russia's top general said the town fell");
  });

  it("확인된 인용은 본문이 아니라 참고문헌에 있고, 본문에는 번호만 붙는다", () => {
    const base = input();
    const sources = webBriefSourcesOf(base);
    const fallback = fallbackWebBrief(base, sources);
    const joined = fallback.sections[2]!.paragraphs.join(" ");
    expect(joined).not.toContain("Neither Russian nor Ukrainian sources");
    expect(joined).toContain("[4]");
    expect(sources.find((s) => s.n === 4)?.quote).toContain("Neither Russian nor Ukrainian sources");
  });

  it("인용 뒤에 그 문장의 쓸모와 원문에서 확인할 지점을 붙인다", () => {
    const base = input();
    const fallback = fallbackWebBrief(base, webBriefSourcesOf(base));
    const official = fallback.sections[2]!.paragraphs.join(" ");
    expect(official).toContain("주석에 실은 문장은 Critical Threats가 이 사안을 어느 지점에서 판단하는지 보여 줍니다");
    expect(official).toContain("원문의 앞뒤 문맥과 글 끝에 붙은 자료");
  });

  it("보도·문서·연구기관 근거를 하나도 빼지 않고 폴백 본문에 풀어 쓴다", () => {
    const base = input({
      articles: [
        { org: "Kyiv Post", title: "Gerasimov claims Orikhiv captured", date: "2026-12-09", url: "https://example.org/kp", summary: "Russia's top general said the town fell" },
        { org: "Ukrainska Pravda", title: "Orikhiv is not occupied", date: "2026-12-09", url: "https://example.org/up", summary: null },
        { org: "Reuters", title: "Ukraine says fighting continues near Orikhiv", date: "2026-12-08", url: "https://example.org/re", summary: "Fighting continued on the southern front" },
      ],
      officialDocs: [
        { org: "우크라이나 국방부", title: "Statement on Orikhiv", date: "2026-12-09", url: "https://example.gov/o", summary: "The town remains under Ukrainian control" },
        { org: "NATO", title: "Secretary General remarks", date: "2026-12-07", url: "https://example.gov/nato", summary: null },
      ],
      researchItems: [
        { org: "Critical Threats", title: "Russian Offensive Campaign Assessment", date: "2026-12-06", url: "https://example.org/ct", quote: "Neither Russian nor Ukrainian sources reported ground activity in the Orikhiv tactical area.", bodySeen: false },
        { org: "RUSI", title: "Ukraine straddles diverging fronts", date: "2026-11-18", url: "https://example.org/rusi", quote: null, bodySeen: false },
        { org: "ISW", title: "Assessed control of terrain", date: "2026-12-05", url: "https://example.org/isw", quote: "Russian advances remain marginal.", bodySeen: true },
      ],
    });
    const sources = webBriefSourcesOf(base);
    const fallback = fallbackWebBrief(base, sources);
    const all = JSON.stringify(fallback);
    for (const source of sources) {
      expect(all).toContain(`[${source.n}]`);
      expect(all).not.toContain(source.title);
    }
    expect(all).toContain("Russia's top general said the town fell");
    expect(all).toContain("The town remains under Ukrainian control");
    expect(all).not.toContain("Neither Russian nor Ukrainian sources");
    // 발췌가 없는 자료는 제목만으로도 본문에 풀어 쓰지 않고 근거 목록에서 뺀다
    expect(all).not.toContain("Russian advances remain marginal.");
    expect(all).not.toContain("Secretary General remarks");
    expect(all).not.toContain("Ukraine straddles diverging fronts");
    expect(sources.map((s) => s.org)).not.toContain("NATO");
    expect(sources.map((s) => s.org)).not.toContain("RUSI");
  });

  it("고정 껍데기 문장을 본문에서 걷어 낸다", () => {
    const fallback = fallbackWebBrief(input(), webBriefSourcesOf(input()));
    const all = JSON.stringify(fallback);
    expect(all).not.toContain("확인된 것과 아직 주장에 머문 것을 나눠 두면");
    expect(all).not.toContain("이 판단이 바뀌는 경우는 둘입니다");
    expect(all).not.toContain("어느 쪽 결론이 맞는지는 이 글에서 가르지 않았습니다");
  });

  it("제목만 옮기지 않고 요약의 성격과 날짜 순서를 풀어 쓴다", () => {
    const withSummary = input({
      articles: [{ org: "Kyiv Post", title: "Gerasimov claims Orikhiv captured", date: "2026-12-09", url: "https://example.org/kp", summary: "Russia's top general said the town fell" }],
    });
    const market = fallbackWebBrief(withSummary, webBriefSourcesOf(withSummary)).sections[0]!.paragraphs.join(" ");
    expect(market).toContain("Russia's top general said the town fell");
    expect(market).toContain("매체가 직접 단 짧은 설명");
    expect(market).toContain("자료를 날짜 순으로 세우면");
    expect(market).toContain("2026-11-18 RUSI[4]");
    const plain = fallbackWebBrief(
      input({
        articles: [{ org: "Kyiv Post", title: "Gerasimov claims Orikhiv captured", date: "2026-12-09", url: "https://example.org/kp", summary: null }],
      }),
      webBriefSourcesOf(
        input({
          articles: [{ org: "Kyiv Post", title: "Gerasimov claims Orikhiv captured", date: "2026-12-09", url: "https://example.org/kp", summary: null }],
        }),
      ),
    );
    const plainMarket = plain.sections[0]!.paragraphs.join(" ");
    expect(plainMarket).not.toContain("Gerasimov claims Orikhiv captured");
    expect(plainMarket).not.toContain("Kyiv Post");
  });
});

describe("웹 심층 보고서 요청 다듬기", () => {
  it("모르는 언어·종류·제목 없음은 거절하고, 넘치는 목록은 자른다", () => {
    expect(sanitizeWebBriefInput({ lang: "fr", anchorKind: "case", title: "x" })).toBeNull();
    expect(sanitizeWebBriefInput({ lang: "ko", anchorKind: "unknown", title: "x" })).toBeNull();
    expect(sanitizeWebBriefInput({ lang: "ko", anchorKind: "case", title: "" })).toBeNull();
    const parsed = sanitizeWebBriefInput({
      ...input(),
      articles: Array.from({ length: 20 }, (_, i) => ({
        org: "o",
        title: `t${i}`,
        date: "2026-12-09",
        url: `https://example.org/${i}`,
        summary: null,
      })),
    });
    expect(parsed!.articles).toHaveLength(8);
  });

  it("실시간 논문 요청은 시장·지표 행을 다듬고 수치 범위를 벗어나면 버린다", () => {
    const live = liveInput();
    const parsed = sanitizeWebBriefInput({
      ...live,
      marketRows: [
        ...live.marketRows!,
        { ...live.marketRows![0]!, question: "두 번째 질문", probabilityPct: 140, changePp24h: -3.24, volumeUsd: -5 },
        { ...live.marketRows![0]!, question: "세 번째 질문" },
        { ...live.marketRows![0]!, question: "네 번째 질문" },
      ],
      signalRows: Array.from({ length: 12 }, (_, i) => ({ ...live.signalRows![0]!, label: `지표 ${i}` })),
    });
    expect(parsed).not.toBeNull();
    expect(parsed!.anchorKind).toBe("live");
    expect(parsed!.marketRows).toHaveLength(3);
    expect(parsed!.marketRows![1]!.probabilityPct).toBeNull();
    expect(parsed!.marketRows![1]!.changePp24h).toBe(-3.24);
    expect(parsed!.marketRows![1]!.volumeUsd).toBeNull();
    expect(parsed!.signalRows).toHaveLength(8);
    expect(parsed!.marketState).toBe("ok");
    expect(parsed!.snapshotId).toBe("live:m1:abc123");
    expect(parsed!.facts).toEqual([]);
    // 모르는 상태 값은 버린다
    const weird = sanitizeWebBriefInput({ ...live, marketState: "maybe" });
    expect(weird!.marketState).toBeUndefined();
  });

  it("같은 사안·같은 근거는 같은 열쇠, 근거·수치가 바뀌면 다른 열쇠", () => {
    const base = input();
    const a = webBriefKey(base, webBriefSourcesOf(base));
    const b = webBriefKey(base, webBriefSourcesOf(base));
    const c = webBriefKey(input({ articles: [] }), webBriefSourcesOf(input({ articles: [] })));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    // 제목만으로 만든 옛 캐시를 버릴 수 있게 열쇠에 버전이 붙는다
    expect(a).toContain(`webbrief:${WEB_BRIEF_KEY_VERSION}:`);
    expect(WEB_BRIEF_KEY_VERSION).toBe("v2");

    const live = liveInput();
    const liveKey = webBriefKey(live, webBriefSourcesOf(live));
    expect(liveKey).toBe(webBriefKey(liveInput(), webBriefSourcesOf(liveInput())));
    const moved = liveInput({
      marketRows: [{ ...liveInput().marketRows![0]!, changePp24h: 15.1 }],
    });
    expect(liveKey).not.toBe(webBriefKey(moved, webBriefSourcesOf(moved)));
    const newSignal = liveInput({ snapshotId: "live:m1:def456" });
    expect(liveKey).not.toBe(webBriefKey(newSignal, webBriefSourcesOf(newSignal)));
  });
});
