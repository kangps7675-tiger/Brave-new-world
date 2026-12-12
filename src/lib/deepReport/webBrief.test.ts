import { describe, expect, it } from "vitest";
import {
  WEB_BRIEF_SECTIONS,
  assembleWebBriefText,
  buildWebBriefSystem,
  buildWebBriefUser,
  fallbackWebBrief,
  parseWebBriefResponse,
  sanitizeWebBriefInput,
  webBriefKey,
  webBriefSourcesOf,
  type WebBriefInput,
} from "@/lib/deepReport/webBrief";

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
        summary: null,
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
        bodySeen: false,
      },
    ],
    articles: [
      { org: "Kyiv Post", title: "Gerasimov claims Orikhiv captured", date: "2026-12-09", url: "https://example.org/kp", summary: null },
      { org: "Ukrainska Pravda", title: "Orikhiv is not occupied", date: "2026-12-09", url: "https://example.org/up", summary: null },
    ],
    gaps: ["현장 영상 확인 안 됨"],
    checks: ["12월 7일 이후 ISW 평가", "러시아 측부인 발표", "자포리자 시 공격 기록"],
    ...patch,
  };
}

const validModel = JSON.stringify({
  thesis: "점령 주장을 뒷받침하는 독립 근거는 아직 없다.",
  summary:
    "러시아 측이 오리히우 점령을 주장했지만, 독립 기관은 그 지역 지상 활동을 보고하지 않았다. 어느 쪽도 결정적 근거를 내지 못한 상태다.",
  sections: {
    what: ["러시아 측은 오리히우를 점령했다고 주장했다[[1]][[2]]. 우크라이나 측은 계속 통제 중이라고 밝혔다."],
    independent: ["미국 연구기관은 {{q:4}}라고 썼다."],
    divide: ["기관마다 올해 전선 평가의 강조점이 다르다[[3]]."],
    consensus: ["올해 러시아군이 뚜렷한 전진을 내지 못했다는 데는 여러 기관이 같은 결론에 닿는다."],
    analysis: ["이 부분은 위 근거에서 이끌어 낸 추론이다. 점령 주장은 아직 보고 단계에 머문다[[1]]."],
  },
  watch: ["12월 7일 이후 현장 영상이 나오는가", "러시아 측부인이 발표하는가", "자포리자시 공격 기록이 이어지는가"],
  limits: ["근거 5건으로 썼다.", "제목과 요약만 봤다.", "자료가 없는 기간은 아무 일도 없었다는 뜻이 아니다."],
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

  it("http(s)가 아닌 주소는 원문 없음으로 두고 인용은 확인된 문장만 남긴다", () => {
    const sources = webBriefSourcesOf(
      input({
        articles: [{ org: "Kyiv Post", title: "t", date: "2026-12-09", url: "javascript:alert(1)", summary: null }],
        researchItems: [
          { org: "RUSI", title: "r", date: "2026-11-18", url: "https://example.org/r", quote: null, bodySeen: true },
        ],
      }),
    );
    expect(sources[0]!.url).toBeNull();
    expect(sources.find((s) => s.kind === "research")!.quote).toBeNull();
  });
});

describe("웹 심층 보고서 프롬프트", () => {
  it("번호 근거와 인용 표지만 쓰라고 이르고, 근거 밖 인용을 금한다", () => {
    const ko = buildWebBriefSystem("ko");
    expect(ko).toContain("[[3]]");
    expect(ko).toContain("{{q:3}}");
    expect(ko).toContain("인용문을 직접 타이핑하지 않고");
    const en = buildWebBriefSystem("en");
    expect(en).toContain("quote verified");
    expect(en).toContain('"limits"');
  });

  it("넘긴 근거만 사용자 프롬프트에 넣고, 인용 확인 여부를 표시한다", () => {
    const base = input();
    const sources = webBriefSourcesOf(base);
    const user = buildWebBriefUser(base, sources);
    expect(user).toContain("[1] Kyiv Post");
    expect(user).toContain("인용 확인");
    expect(user).toContain("제목만 확인");
    expect(user).toContain("비어 있는 칸");
  });

  it("맥락·해설과 인용 풀이를 요구하고, 출처 나열을 금한다", () => {
    const ko = buildWebBriefSystem("ko");
    expect(ko).toContain("맥락과 해설");
    expect(ko).toContain("왜 이 사안이 지금 문제가 되는지");
    expect(ko).toContain("출처를 하나씩 옮겨 적지 않는다");
    expect(ko).toContain("근거가 무엇을 말하는지 풀어 쓴 다음에는 바로 이어서 그것이 이 사안에서 왜 중요한지");
    expect(ko).toContain("원문 제목과 원문 문장은 보고서 아래 번호 주석에 실린다");
    expect(ko).toContain("근거가 말하지 않은 원인·역사·의도를 짐작으로 채우지 않고");
    const en = buildWebBriefSystem("en");
    expect(en).toContain("CONTEXT AND EXPLANATION");
    expect(en).toContain("Never copy a headline or sentence into the body");
    expect(en).toContain("Do not fill in causes, history or intentions the sources never state");
  });

  it("번호만 달고 지나가지 말고 근거 하나하나의 내용을 풀어 쓰라고 이른다", () => {
    const ko = buildWebBriefSystem("ko");
    expect(ko).toContain("근거 풀어쓰기");
    expect(ko).toContain("번호만 달고 지나가지 않는다");
    expect(ko).toContain("근거마다 본문에 한 번은 나온다");
    expect(ko).toContain("요약만 받은 근거는 요약이 말한 데까지만 쓴다");
    expect(ko).toContain("제목만 받은 근거는 제목이 말한 것만 쓰고");
    expect(ko).toContain("어떻게 이어지는지 바로 붙인다");
    const en = buildWebBriefSystem("en");
    expect(en).toContain("WHAT EACH SOURCE SAYS");
    expect(en).toContain("Never cite a number and move on");
    expect(en).toContain("Every numbered source appears at least once");
    // 마지막 지시(쓰는 법)에도 같은 요구가 남는다
    const user = buildWebBriefUser(input(), webBriefSourcesOf(input()));
    const tail = user.slice(user.indexOf("쓰는 법"));
    expect(tail).toContain("근거를 하나도 빼지 말고 본문에서 한 번씩 풀어 쓴다");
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
    const en = buildWebBriefUser(input({ lang: "en" }), webBriefSourcesOf(input({ lang: "en" })));
    expect(en).toContain("HOW TO WRITE");
    expect(en).toContain("the notes carry them");
  });
});

describe("웹 심층 보고서 조립", () => {
  it("번호표를 [n]으로 바꾸고 인용 표지는 본문에 원문을 넣지 않고 각주 번호로만 바꾼다", () => {
    const sources = webBriefSourcesOf(input());
    const out = assembleWebBriefText("그 기관은 {{q:4}}라고 썼다[[4]].", sources);
    expect(out.issues).toEqual([]);
    // 원문 문장은 주석(근거 목록)이 싣는다 — 본문에는 번호만 남는다
    expect(out.text).not.toContain("Neither Russian nor Ukrainian sources");
    expect(out.text).toContain("[4]");
    expect(out.text).not.toContain("{{q:");
    // 인용 표지와 번호표가 붙어 있으면 번호는 한 번만 남는다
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

describe("웹 심층 보고서 응답 다듬기", () => {
  it("다섯 장과 신호 셋, 한계가 다 서면 화면 모양으로 돌려준다", () => {
    const sources = webBriefSourcesOf(input());
    const parsed = parseWebBriefResponse(validModel, sources);
    expect(parsed).not.toBeNull();
    expect(parsed!.brief.sections.map((s) => s.id)).toEqual(WEB_BRIEF_SECTIONS.map((s) => s.id));
    expect(parsed!.brief.watch).toHaveLength(3);
    expect(parsed!.brief.sections[1]!.paragraphs[0]).not.toContain("“Neither Russian");
    expect(parsed!.brief.sections[1]!.paragraphs[0]).toContain("[4]");
    expect(parsed!.issues).toEqual([]);
  });

  it("장이 빠지면 null — 화면은 폴백으로 간다", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sections = { ...(raw.sections as Record<string, unknown>) };
    delete sections.divide;
    const sources = webBriefSourcesOf(input());
    expect(parseWebBriefResponse(JSON.stringify({ ...raw, sections }), sources)).toBeNull();
  });

  it("근거에 없는 직접 인용이 든 문장만 빼고, 나머지 글은 살린다", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sections = { ...(raw.sections as Record<string, unknown>) };
    sections.what = ['한 매체는 "Russian forces captured the town after two days of fighting"라고 전했다[[1]]. 우크라이나 측은 점령을 부인했다[[2]].'];
    const sources = webBriefSourcesOf(input());
    const parsed = parseWebBriefResponse(JSON.stringify({ ...raw, sections }), sources);
    expect(parsed?.issues).toContain("unverified-quote");
    const what = parsed!.brief.sections[0]!.paragraphs.join(" ");
    expect(what).not.toContain("two days of fighting");
    expect(what).toContain("점령을 부인했다[2]");
  });

  it("없는 번호를 단 문장만 빼고, 장이 통째로 비면 null", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sources = webBriefSourcesOf(input());
    const partial = { ...(raw.sections as Record<string, unknown>), divide: ["없는 근거다[[9]]. 기관마다 강조점이 다르다[[5]]."] };
    const kept = parseWebBriefResponse(JSON.stringify({ ...raw, sections: partial }), sources);
    expect(kept?.issues).toContain("unknown-marker:9");
    expect(kept!.brief.sections[2]!.paragraphs.join(" ")).not.toContain("없는 근거");
    const empty = { ...(raw.sections as Record<string, unknown>), divide: ["없는 근거다[[9]]."] };
    expect(parseWebBriefResponse(JSON.stringify({ ...raw, sections: empty }), sources)).toBeNull();
  });

  it("근거 글의 제목을 따옴표로 옮긴 것은 지어낸 인용으로 보지 않는다", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sections = { ...(raw.sections as Record<string, unknown>) };
    sections.what = ['키이우포스트는 "Gerasimov claims Orikhiv captured"라는 제목으로 전했다[[1]].'];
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
});

describe("웹 심층 보고서 폴백", () => {
  it("근거가 없어도 다섯 장과 신호 셋을 세우고, 없는 인용을 만들지 않는다", () => {
    const base = input({ articles: [], researchItems: [], officialDocs: [] });
    const sources = webBriefSourcesOf(base);
    const fallback = fallbackWebBrief(base, sources);
    expect(fallback.sections).toHaveLength(5);
    expect(fallback.watch).toHaveLength(3);
    expect(fallback.limits.length).toBeGreaterThanOrEqual(2);
    const all = JSON.stringify(fallback);
    expect(all).not.toContain("{{q:");
    expect(fallback.sections[1]!.paragraphs[0]).toContain("독립 연구기관 글");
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
    const what = fallback.sections[0]!.paragraphs.join(" ");
    // 제목은 본문이 아니라 주석(근거 목록)에 있다. 본문에는 요약 내용이 풀려 있다
    expect(what).not.toContain("Gerasimov claims Orikhiv captured");
    expect(what).toContain("Ukrainska Pravda");
    expect(what).toContain("The town remains under Ukrainian control");
    expect(fallback.summary).toContain("Kyiv Post");
    expect(fallback.sections[2]!.paragraphs[0]).toContain("Critical Threats");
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
    expect(fallback.summary).toContain("최근 30일 연구기관 글은 4건");
    expect(fallback.sections[0]!.paragraphs.join(" ")).toContain("우크라이나 국방부");
    expect(fallback.sections[3]!.paragraphs[0]).toContain("함께 걸렸다");
  });

  it("장기 사안 요청은 받고, 사실 문장도 다듬어 넘긴다", () => {
    const parsed = sanitizeWebBriefInput({ ...input(), anchorKind: "issue", facts: ["  센 값  ", 3, "다른 값"] });
    expect(parsed?.anchorKind).toBe("issue");
    expect(parsed?.facts).toEqual(["센 값", "다른 값"]);
    const user = buildWebBriefUser(parsed!, webBriefSourcesOf(parsed!));
    expect(user).toContain("장기 사안: 러시아군, 오리히우 점령 주장");
    expect(user).toContain("- 센 값");
  });

  it("보도·문서 요약을 근거 줄에 함께 넘긴다", () => {
    const base = input({ articles: [{ org: "Kyiv Post", title: "Gerasimov claims Orikhiv captured", date: "2026-12-09", url: "https://example.org/kp", summary: "Russia's top general said the town fell" }] });
    const user = buildWebBriefUser(base, webBriefSourcesOf(base));
    expect(user).toContain("발행처·피드 요약: Russia's top general said the town fell");
  });

  it("확인된 인용은 본문이 아니라 주석에 있고, 본문에는 번호만 붙는다", () => {
    const base = input();
    const sources = webBriefSourcesOf(base);
    const fallback = fallbackWebBrief(base, sources);
    const joined = fallback.sections[1]!.paragraphs.join(" ");
    expect(joined).not.toContain("Neither Russian nor Ukrainian sources");
    expect(joined).toContain("[4]");
    expect(sources.find((s) => s.n === 4)?.quote).toContain("Neither Russian nor Ukrainian sources");
  });

  it("인용 뒤에 그 문장의 쓸모와 원문에서 확인할 지점을 붙인다", () => {
    const base = input();
    const fallback = fallbackWebBrief(base, webBriefSourcesOf(base));
    const independent = fallback.sections[1]!.paragraphs[0]!;
    expect(independent).toContain("주석에 실은 문장은 Critical Threats가 이 사안을 어느 지점에서 판단하는지 보여 줍니다");
    expect(independent).toContain("원문의 앞뒤 문맥과 글 끝에 붙은 자료");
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
    // 모든 근거가 번호로 본문에 서고, 제목은 본문이 아니라 주석(근거 목록)에 있다
    for (const source of sources) {
      expect(all).toContain(`[${source.n}]`);
      expect(all).not.toContain(source.title);
    }
    // 요약이 있는 근거는 요약 내용까지, 없는 근거는 제목만 주석에 있다고 밝힌다
    expect(all).toContain("Russia's top general said the town fell");
    expect(all).toContain("The town remains under Ukrainian control");
    // 확인된 원문 문장은 본문에 옮기지 않는다
    expect(all).not.toContain("Neither Russian nor Ukrainian sources");
    expect(all).not.toContain("Russian advances remain marginal.");
    expect(all).toContain("본문 문장은 확인하지 못해 제목만 주석에 옮겼습니다");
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
    const what = fallbackWebBrief(withSummary, webBriefSourcesOf(withSummary)).sections[0]!.paragraphs.join(" ");
    expect(what).toContain("Russia's top general said the town fell");
    expect(what).toContain("매체가 직접 단 짧은 설명");
    expect(what).toContain("문서는 발행처가 자기 입장을 적은 글");
    expect(what).toContain("자료를 날짜 순으로 세우면");
    expect(what).toContain("2026-11-18 RUSI[4]");
    const plain = fallbackWebBrief(input(), webBriefSourcesOf(input()));
    const plainWhat = plain.sections[0]!.paragraphs.join(" ");
    expect(plainWhat).toContain("요약이 붙지 않은 자료는");
    expect(plainWhat).toContain("제목만 주석에 있고");
  });
});

describe("다각도 해부", () => {
  it("속 내용을 먼저 짚고 네 각도로 견주라고 이르며, 출처를 줄 세우는 서술을 금한다", () => {
    const ko = buildWebBriefSystem("ko");
    expect(ko).toContain("다각도 해부");
    expect(ko).toContain("속 내용부터 짚는다");
    expect(ko).toContain("① 현장과 군사적 영향");
    expect(ko).toContain("② 당사자와 외교적 이해관계");
    expect(ko).toContain("③ 시장과 공급망 파장");
    expect(ko).toContain("④ 보도·정부 문서·연구기관 사이의 일치와 충돌");
    expect(ko).toContain("출처를 줄 세우는 서술은 쓰지 않는다");
    expect(ko).toContain("비어 있다고 적고");

    const en = buildWebBriefSystem("en");
    expect(en).toContain("MULTI-ANGLE DISSECTION");
    expect(en).toContain("the ground and military effect");
    expect(en).toContain("market and supply-chain consequences");
    expect(en).toContain("Never line sources up");

    // 마지막에 읽는 지시(쓰는 법)에도 같은 요구가 남는다
    const user = buildWebBriefUser(input(), webBriefSourcesOf(input()));
    expect(user.slice(user.indexOf("쓰는 법"))).toContain("각도에서 풀어 쓴다");
  });

  it("요약은 1,000자까지 넘겨 속 내용을 넓히고, 그보다 긴 요약만 자른다", () => {
    const long = "가".repeat(1_400);
    const cut = webBriefSourcesOf(
      input({ articles: [{ org: "Kyiv Post", title: "t", date: "2026-12-09", url: "https://example.org/kp", summary: long }] }),
    );
    expect(cut[0]!.summary).toHaveLength(1_000);
    const short = "짧은 요약입니다.";
    const kept = webBriefSourcesOf(
      input({ articles: [{ org: "Kyiv Post", title: "t", date: "2026-12-09", url: "https://example.org/kp", summary: short }] }),
    );
    expect(kept[0]!.summary).toBe(short);
  });

  it("연구기관 글의 요약도 근거 줄에 넘기고, 확인된 문장과 구분해 적는다", () => {
    const base = input({
      researchItems: [
        {
          org: "RUSI",
          title: "Ukraine straddles diverging fronts",
          date: "2026-11-18",
          url: "https://example.org/rusi",
          quote: "Neither Russian nor Ukrainian sources reported ground activity in the Orikhiv tactical area.",
          summary: "The front has shifted south of Orikhiv, the piece argues.",
          bodySeen: false,
        },
      ],
    });
    const user = buildWebBriefUser(base, webBriefSourcesOf(base));
    expect(user).toContain("인용 확인");
    expect(user).toContain("확인된 문장: “Neither Russian nor Ukrainian sources");
    expect(user).toContain("발행처·피드 요약: The front has shifted south of Orikhiv");
  });

  it("폴백은 자료를 하나씩 읊지 않고 확인된 사실 → 보도 → 공식 문서 순으로 묶는다", () => {
    const base = input({
      articles: [
        { org: "Kyiv Post", title: "a", date: "2026-12-09", url: "https://example.org/1", summary: "The town fell after two days of fighting." },
        { org: "Reuters", title: "b", date: "2026-12-08", url: "https://example.org/2", summary: "Fighting continued on the southern front." },
      ],
      officialDocs: [
        { org: "우크라이나 국방부", title: "s", date: "2026-12-09", url: "https://example.org/3", summary: "The town remains under Ukrainian control." },
      ],
    });
    const what = fallbackWebBrief(base, webBriefSourcesOf(base)).sections[0]!.paragraphs;
    expect(what[0]).toContain("모였습니다");
    expect(what[1]).toContain("보도가 전한 속 내용은 이렇습니다");
    expect(what[1]).toContain("The town fell after two days of fighting");
    expect(what[1]).toContain("Fighting continued on the southern front");
    expect(what[2]).toContain("정부·국제기구 문서가 밝힌 입장은 이렇습니다");
    expect(what[2]).toContain("The town remains under Ukrainian control");
    // 자료마다 "…가 보도했습니다"를 세우지 않는다
    const all = what.join(" ");
    expect(all).not.toContain("보도했습니다");
    expect(all).not.toContain("문서를 냈습니다");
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

  it("같은 사안·같은 근거는 같은 열쇠, 근거가 바뀌면 다른 열쇠", () => {
    const base = input();
    const a = webBriefKey(base, webBriefSourcesOf(base));
    const b = webBriefKey(base, webBriefSourcesOf(base));
    const c = webBriefKey(base, webBriefSourcesOf(input({ articles: [] })));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
