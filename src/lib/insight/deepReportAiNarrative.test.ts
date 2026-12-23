import { describe, expect, it } from "vitest";
import {
  buildDeepNarrativeSystem,
  buildDeepNarrativeUser,
  composeGroundedNarrative,
  groundedDeepNarrative,
  narrativeSourcesOf,
  parseGroundedDraft,
  type DeepTextWriter,
} from "./deepReportAiNarrative";
import { buildWebBriefSystem } from "@/lib/deepReport/webBrief";
import { memoryDeepDraftStore } from "./deepReportDraftCache";
import { buildDeepNarrative, narrativeHeadings, type NarrativeInput } from "./deepReportNarrative";

/**
 * 모델이 쓴 글을 **첨부한 근거 안에서만** 조립하는지 본다.
 * 없는 번호·확인되지 않은 인용·근거에 없는 연도를 쓴 문장은 버리고,
 * 다섯 절이 다 차지 않으면 반쪽 글을 보내지 않고 규칙 조립으로 내려간다.
 */

const NOW = Date.parse("2026-12-10T12:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();
const HOURS = 3_600_000;
const DAYS = 24 * HOURS;

const input = (over: Partial<NarrativeInput> = {}): NarrativeInput => ({
  lang: "ko",
  categoryLabel: "핵·군비통제",
  now: NOW,
  windowLabel: "지난 7일",
  windowDays: 7,
  widened: false,
  news: [
    {
      title: "북한 우라늄 농축 시설 확장, IAEA 밝혀",
      source: "Reuters",
      link: "https://news.test/n1",
      at: NOW - 5 * DAYS,
      summary: "위성 사진에서 신축 건물이 보였다.",
    },
    { title: "IAEA, 접근 재차 요구", source: "AP", link: "https://news.test/n2", at: NOW - 6 * DAYS },
  ],
  docs: [
    {
      title: "북한 핵 프로그램 관련 성명",
      issuer: "State Department",
      kind: "statement",
      date: iso(NOW - 2 * DAYS).slice(0, 10),
      link: "https://docs.test/d1",
      summary: "미국은 비핵화 입장을 유지한다.",
    },
  ],
  research: {
    state: "ok",
    quotes: [
      { org: "ISW", title: "DPRK enrichment assessment", url: "https://isw.test/a", at: iso(NOW - 3 * DAYS), quote: "North Korea has not tested a nuclear device this year." },
      { org: "CSIS", title: "The North's fuel cycle", url: "https://csis.test/b", at: iso(NOW - 2 * DAYS), quote: "The enrichment site appears to have expanded since the spring." },
    ],
  },
  ...over,
});

/** 모델이 돌려줄 법한 JSON — 표지·인용 표지를 섞는다 */
function draftJson(over: Record<string, unknown> = {}): string {
  const sections = {
    what:
      "북한이 우라늄 농축 시설을 넓혔다는 보도가 위성 사진을 근거로 나왔습니다[[1]]. 매체가 붙인 요약은 신축 건물이 보였다는 것입니다. IAEA는 접근을 다시 요구했습니다[[2]]. 같은 시기 미국은 비핵화 입장을 담은 성명을 냈습니다[[3]].",
    analysis:
      "ISW는 올해 핵실험이 없었다고 썼습니다 {{q:4}}. 이 문장은 시설 확장 보도와 다른 축을 짚습니다. CSIS는 봄 이후 시설이 넓어 보인다고 했습니다[[5]].",
    divide:
      "두 기관 모두 시설의 움직임을 다루지만 한 곳은 핵실험 부재를, 다른 곳은 시설 확장을 앞에 둡니다[[4]][[5]]. 같은 사실을 두고 강조점이 다릅니다.",
    consensus:
      "시설이 움직였다는 점과 핵실험이 없었다는 점은 두 기관이 함께 말합니다[[4]][[5]]. 무엇이 늘었는지는 원문에서 확인해야 합니다.",
    inference:
      "보도와 문서, 기관 글을 겹쳐 보면 시설 확장이 이번 주의 중심입니다[[1]][[3]]. 다만 확장의 규모는 자료에 없습니다. 이 문장은 추론입니다.",
  };
  return JSON.stringify({ summary: "북한 우라늄 농축 시설 확장 보도가 나왔고[[1]], IAEA와 미국이 각각 반응을 냈습니다[[2]][[3]]. 독립 기관 두 곳은 시설의 움직임과 핵실험 부재를 나눠 짚었습니다[[4]][[5]].", sections, ...over });
}

function writerReturning(text: string | null): DeepTextWriter & { calls: number } {
  const fn = Object.assign(
    (async () => {
      fn.calls += 1;
      return text;
    }) as DeepTextWriter,
    { calls: 0 },
  );
  return fn;
}

describe("근거 번호 세우기", () => {
  it("보도 → 공식 문서 → 연구기관 순서로 번호를 매기고, 연구기관 인용을 붙인다", () => {
    const sources = narrativeSourcesOf(input());
    expect(sources.map((s) => [s.n, s.kind])).toEqual([
      [1, "news"],
      [2, "news"],
      [3, "doc"],
      [4, "research"],
      [5, "research"],
    ]);
    expect(sources[3]).toMatchObject({ org: "ISW", url: "https://isw.test/a" });
    expect(sources[3]!.quote).toContain("North Korea has not tested");
    expect(sources[0]!.quote).toBeNull();
    expect(sources[0]!.summary).toContain("신축 건물");
  });

  it("연구기관 글은 주소 하나를 한 줄로 세고, 같은 글의 두 문장을 함께 붙인다", () => {
    const base = input();
    const two = {
      ...base,
      research: {
        state: "ok" as const,
        quotes: [
          { ...base.research.quotes[0]!, quote: "First sentence from ISW." },
          { ...base.research.quotes[0]!, quote: "Second sentence from ISW." },
        ],
      },
    };
    const sources = narrativeSourcesOf(two);
    expect(sources.filter((s) => s.kind === "research")).toHaveLength(1);
    expect(sources[3]!.quote).toContain("First sentence");
    expect(sources[3]!.quote).toContain("Second sentence");
  });
});

describe("프롬프트", () => {
  it("공용 문체 규칙을 싣고, 근거 목록에 첨부한 자료만 넣는다", () => {
    const system = buildDeepNarrativeSystem("ko");
    expect(system).toContain("문체 규칙(모든 보고서 프롬프트 공통)");
    expect(system).toContain("[[3]]");
    expect(system).toContain("{{q:7}}");
    expect(system).not.toMatch(/[\u2014\u2013]/);
    expect(buildDeepNarrativeSystem("en")).toContain("STYLE RULES (shared by every report prompt)");

    const user = buildDeepNarrativeUser(input(), narrativeSourcesOf(input()));
    expect(user).toContain("분야: 핵·군비통제");
    expect(user).toContain("[1] Reuters");
    expect(user).toContain("[3] State Department");
    expect(user).toContain("[4] ISW");
    expect(user).toContain("확인된 문장");
    expect(user).toContain("매체·발행처 요약");
    expect(user).toContain("연구기관 인용은 2곳입니다");
    // 첨부하지 않은 자료는 프롬프트에 없다
    expect(user).not.toContain("https://example.test/not-attached");
  });
});

describe("다각도 해부", () => {
  it("웹과 이메일 프롬프트가 같은 수준의 다각도 분석 지시를 갖는다", () => {
    const web = buildWebBriefSystem("ko");
    for (const prompt of [buildDeepNarrativeSystem("ko"), web]) {
      expect(prompt).toContain("다각도 해부");
      expect(prompt).toContain("속 내용부터 짚는다");
      expect(prompt).toContain("시장과 공급망 파장");
      expect(prompt).toContain("출처를 줄 세우는 서술은 쓰지 않는다");
      expect(prompt).toContain("비어 있다고 적고");
    }
    for (const prompt of [buildDeepNarrativeSystem("en"), buildWebBriefSystem("en")]) {
      expect(prompt).toContain("MULTI-ANGLE DISSECTION");
      expect(prompt).toContain("market and supply-chain consequences");
      expect(prompt).toContain("Never line sources up");
    }
    // 마지막으로 읽는 지시에도 같은 요구가 남는다
    expect(buildDeepNarrativeUser(input(), narrativeSourcesOf(input()))).toContain("각도에서 풀어 쓴다");
  });

  it("연구기관 글의 요약도 맥락으로 넘기고, 요약은 900자까지 넣는다", () => {
    const long = "North Korea has expanded the site since the spring, satellite images show. ".repeat(20);
    const base = input();
    const withSummary = input({
      research: { state: "ok", quotes: [{ ...base.research.quotes[0]!, summary: long }] },
    });
    const rows = narrativeSourcesOf(withSummary);
    expect(rows[3]!.summary).toHaveLength(900);
    expect(rows[3]!.quote).toContain("North Korea has not tested");
    const user = buildDeepNarrativeUser(withSummary, rows);
    expect(user).toContain("매체·발행처 요약");
  });
});

describe("모델 응답 조립", () => {
  it("인용 표지는 본문에서 각주 번호가 되고 원문 문장은 주석에 실린다", () => {
    const sources = narrativeSourcesOf(input());
    const draft = parseGroundedDraft(draftJson(), input(), sources);
    expect(draft).not.toBeNull();
    const narrative = composeGroundedNarrative(input(), draft!, sources);
    expect(narrative.sections.map((s) => s.heading)).toEqual(narrativeHeadings("ko"));
    expect(narrative.sections).toHaveLength(6);
    const body = narrative.sections.map((s) => s.paragraphs.join(" ")).join(" ");
    expect(body).not.toContain("{{q:");
    expect(body).not.toContain("[[");
    expect(body).not.toContain("North Korea has not tested a nuclear device this year.");
    expect(body).toContain("[4]");
    // 원문 문장은 주석 번호 4번에 그대로 있다
    expect(narrative.sources.find((s) => s.n === 4)?.quote).toContain("North Korea has not tested a nuclear device this year.");
    // 6번 절은 서버가 센 값이다
    expect(narrative.sections[5]!.paragraphs.join(" ")).toContain("이번 보고서의 근거는");
    // 출처는 첨부한 자료 그대로
    expect(narrative.sources.map((s) => s.url)).toContain("https://isw.test/a");
    expect(narrative.sources.find((s) => s.url === "https://isw.test/a")?.note).toBe("요약에서 인용, 본문 미확인");
  });

  it("없는 번호·확인되지 않은 인용·근거에 없는 연도를 쓴 문장은 뺀다", () => {
    const sources = narrativeSourcesOf(input());
    const sections = JSON.parse(draftJson()).sections as Record<string, string>;
    const dirty = JSON.stringify({
      summary: JSON.parse(draftJson()).summary,
      sections: {
        ...sections,
        what: `${sections.what} 없는 근거를 가리킨 문장입니다[[99]]. 1999년에 체결된 협정이라고 적힌 문장입니다. “An invented quotation that never appeared in any source text.”`,
        analysis: `${sections.analysis} 확인되지 않은 인용 “This sentence is not in any attached source at all.”도 있습니다.`,
      },
    });
    const draft = parseGroundedDraft(dirty, input(), sources);
    expect(draft).not.toBeNull();
    const what = draft!.sections.what.join(" ");
    expect(what).not.toContain("[[99]]");
    expect(what).not.toContain("없는 근거를 가리킨");
    expect(what).not.toContain("1999년");
    expect(what).not.toContain("An invented quotation");
    // 멀쩡한 문장은 남는다
    expect(what).toContain("IAEA는 접근을 다시 요구했습니다");
  });

  it("인용 표지에 인용문이 없는 근거를 쓰면 그 문장을 뺀다", () => {
    const sources = narrativeSourcesOf(input());
    const parsed = JSON.parse(draftJson());
    parsed.sections.divide = `${parsed.sections.divide} 보도에 인용 표지를 붙였습니다 {{q:1}}.`;
    const draft = parseGroundedDraft(JSON.stringify(parsed), input(), sources);
    expect(draft).not.toBeNull();
    expect(draft!.sections.divide.join(" ")).not.toContain("보도에 인용 표지를 붙였습니다");
  });

  it("글머리표로 끊은 문단은 줄글에서 표시를 걷어 낸다", () => {
    const sources = narrativeSourcesOf(input());
    const parsed = JSON.parse(draftJson());
    parsed.sections.consensus = "- 첫째, 시설이 움직였다는 점은 두 기관이 함께 말합니다[[4]].\n- 둘째, 핵실험이 없었다는 점도 함께 말합니다[[5]].";
    const draft = parseGroundedDraft(JSON.stringify(parsed), input(), sources);
    expect(draft).not.toBeNull();
    const text = draft!.sections.consensus.join(" ");
    expect(text).not.toMatch(/^[-*•] /);
    expect(text).toContain("시설이 움직였다");
  });

  it("다섯 절 가운데 하나라도 비면 null — 반쪽 모델 글을 보내지 않는다", () => {
    const sources = narrativeSourcesOf(input());
    const parsed = JSON.parse(draftJson());
    parsed.sections.divide = "";
    expect(parseGroundedDraft(JSON.stringify(parsed), input(), sources)).toBeNull();
    expect(parseGroundedDraft("죄송합니다. 쓸 수 없습니다.", input(), sources)).toBeNull();
  });

  it("표지를 하나도 쓰지 않은 글은 근거에 붙은 글이 아니라 버린다", () => {
    const sources = narrativeSourcesOf(input());
    const parsed = JSON.parse(draftJson());
    parsed.summary = "북한 우라늄 농축 시설 확장 보도가 나왔고 IAEA와 미국이 각각 반응을 냈습니다. 독립 기관 두 곳은 시설의 움직임과 핵실험 부재를 나눠 짚었습니다.";
    for (const key of Object.keys(parsed.sections)) {
      parsed.sections[key] = "보도와 문서를 보면 시설이 움직였다는 점이 보입니다. 무엇이 늘었는지는 자료에 없습니다.";
    }
    expect(parseGroundedDraft(JSON.stringify(parsed), input(), sources)).toBeNull();
  });
});

describe("회담·합의 문서의 당사자", () => {
  /** 회담 요약 — 참석자는 이 문서의 제목·요약에 있는 미국과 일본뿐이다 */
  const readout = input({
    docs: [
      {
        title: "Readout of the U.S.-Japan summit",
        issuer: "White House",
        kind: "readout",
        date: "2026-12-09",
        link: "https://docs.test/readout",
        summary: "The United States and Japan reaffirmed the alliance and discussed trade.",
      },
    ],
  });

  const withWhat = (what: string): string => {
    const sections: Record<string, string[]> = {};
    for (const key of ["what", "analysis", "divide", "consensus", "inference"]) {
      sections[key] = [`${key} 절은 첨부한 보도와 문서를 견줘 쓴 문단입니다. 문서 밖의 수치나 날짜는 넣지 않았습니다[[1]].`];
    }
    sections.what = [what];
    return JSON.stringify({
      summary: "회담 요약을 보면 두 나라가 동맹을 확인하고 무역을 논의했습니다[[3]]. 백악관이 낸 문서에 적힌 내용만 담았습니다.",
      sections,
    });
  };

  it("프롬프트가 회담 문서의 당사자만 쓰라고 못 박고, 문서 갈래를 표시한다", () => {
    const ko = buildDeepNarrativeSystem("ko");
    expect(ko).toContain("회담 결과·회담 요약(readout)·공동성명·조약·협상 타결문");
    expect(ko).toContain("참여한 국가와 세력의 것만");
    expect(ko).toContain("참여하지 않은 나라의 반응은 그 문서의 내용이 아니다");
    const en = buildDeepNarrativeSystem("en");
    expect(en).toContain("TALKS AND AGREEMENTS");
    expect(en).toContain("only to the states and factions that took part");

    const user = buildDeepNarrativeUser(readout, narrativeSourcesOf(readout));
    expect(user).toContain("회담 요약");
    expect(user).toContain("참여하지 않은 나라의 반응을 더하지 않는다");
  });

  it("회담 요약에 없는 나라의 입장을 붙인 문장은 뺀다 — 참석한 나라의 문장은 남긴다", () => {
    const sources = narrativeSourcesOf(readout);
    const text = withWhat(
      "일본은 동맹 강화를 강조했습니다[[3]]. 중국은 회담에 우려를 표했다고 적었습니다[[3]]. 회담 뒤 두 나라는 공동성명도 준비했습니다[[3]].",
    );
    const draft = parseGroundedDraft(text, readout, sources);
    expect(draft).not.toBeNull();
    const what = draft!.sections.what.join(" ");
    expect(what).toContain("일본은 동맹 강화를 강조했습니다");
    expect(what).not.toContain("중국은 회담에 우려를");
    expect(what).toContain("공동성명도 준비했습니다");
  });

  it("보도를 함께 인용한 문장은 검사하지 않는다 — 다른 근거가 그 말을 받치고 있다", () => {
    const sources = narrativeSourcesOf(readout);
    const text = withWhat("중국은 이 회담에 우려를 표했습니다[[3]][[1]]. 보도가 중국의 반응을 따로 전했습니다.");
    const draft = parseGroundedDraft(text, readout, sources);
    expect(draft).not.toBeNull();
    expect(draft!.sections.what.join(" ")).toContain("중국은 이 회담에 우려를");
  });

  it("규칙 조립도 회담 문서를 쓸 때 당사자 범위를 밝힌다", () => {
    const n = buildDeepNarrative(readout);
    const what = n.sections[0]!.paragraphs.join(" ");
    expect(what).toContain("회담 결과·합의 문서라");
    expect(what).toContain("참여한 나라와 세력의 말만 적혀 있습니다");
    expect(what).toContain("참여하지 않은 나라의 입장은 문서에 없는 것으로 둡니다");
  });
});

describe("모델 글과 규칙 조립의 갈림길", () => {
  it("모델이 없으면 규칙 조립으로 가고, 5번 절은 해설이 빠진 이유를 솔직히 적는다", async () => {
    const { narrative, from } = await groundedDeepNarrative(input(), {});
    expect(from).toBe("rules");
    const inference = narrative.sections[4]!.paragraphs.join(" ");
    expect(inference).toContain("자동 해설은 넣지 않았습니다");
    // 근거와 무관한 고정 템플릿은 사라졌다
    expect(inference).not.toContain("앞으로 볼 신호는 셋");
    expect(inference).not.toContain("다음 주에 늘어나는지");
  });

  it("호출이 실패하면 '실패'로 적고, 성공하면 모델 글을 쓴다", async () => {
    const failed = await groundedDeepNarrative(input(), { writer: writerReturning(null) });
    expect(failed.from).toBe("rules");
    expect(failed.narrative.sections[4]!.paragraphs.join(" ")).toContain("호출이 실패해");

    const writer = writerReturning(draftJson());
    const ok = await groundedDeepNarrative(input(), { writer });
    expect(ok.from).toBe("ai");
    expect(writer.calls).toBe(1);
    expect(ok.narrative.sections[0]!.paragraphs.join(" ")).toContain("우라늄 농축 시설");
  });

  it("같은 날·분야·언어의 원고가 저장소에 있으면 모델을 다시 부르지 않는다", async () => {
    const store = memoryDeepDraftStore();
    const writer = writerReturning(draftJson());
    const key = { dateKey: "2026-12-11", category: "nuclear", lang: "ko" as const };
    const first = await groundedDeepNarrative(input(), { writer, store, key });
    const second = await groundedDeepNarrative(input(), { writer, store, key });
    expect(first.from).toBe("ai");
    expect(second.from).toBe("cache");
    expect(writer.calls).toBe(1);
    expect(second.narrative.summary).toBe(first.narrative.summary);
  });

  it("점검에 걸린 글은 저장하지 않는다 — 다음 실행이 다시 쓴다", async () => {
    const store = memoryDeepDraftStore();
    const writer = writerReturning("{}");
    const key = { dateKey: "2026-12-11", category: "nuclear", lang: "ko" as const };
    const result = await groundedDeepNarrative(input(), { writer, store, key });
    expect(result.from).toBe("rules");
    expect(store.keys()).toHaveLength(0);
  });
});
