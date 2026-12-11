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
});

describe("웹 심층 보고서 조립", () => {
  it("번호표를 [n]으로 바꾸고 인용 표지를 확인된 원문 문장으로 바꾼다", () => {
    const sources = webBriefSourcesOf(input());
    const out = assembleWebBriefText("그 기관은 {{q:4}}라고 썼다[[4]].", sources);
    expect(out.issues).toEqual([]);
    expect(out.text).toContain("“Neither Russian nor Ukrainian sources reported ground activity in the Orikhiv tactical area.”");
    expect(out.text).toContain("[4]");
    expect(out.text).not.toContain("{{q:");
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
    expect(parsed!.brief.sections[1]!.paragraphs[0]).toContain("“Neither Russian");
    expect(parsed!.issues).toEqual([]);
  });

  it("장이 빠지면 null — 화면은 폴백으로 간다", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sections = { ...(raw.sections as Record<string, unknown>) };
    delete sections.divide;
    const sources = webBriefSourcesOf(input());
    expect(parseWebBriefResponse(JSON.stringify({ ...raw, sections }), sources)).toBeNull();
  });

  it("근거에 없는 직접 인용을 넣으면 문제로 표시한다", () => {
    const raw = JSON.parse(validModel) as Record<string, unknown>;
    const sections = { ...(raw.sections as Record<string, unknown>) };
    sections.what = ['한 매체는 "Russian forces captured the town after two days of fighting"라고 전했다[[1]].'];
    const sources = webBriefSourcesOf(input());
    const parsed = parseWebBriefResponse(JSON.stringify({ ...raw, sections }), sources);
    expect(parsed?.issues).toContain("unverified-quote");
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

  it("확인된 인용은 그대로 넣고 번호를 붙인다", () => {
    const base = input();
    const sources = webBriefSourcesOf(base);
    const fallback = fallbackWebBrief(base, sources);
    const joined = fallback.sections[1]!.paragraphs.join(" ");
    expect(joined).toContain("Neither Russian nor Ukrainian sources");
    expect(joined).toContain("[4]");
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
