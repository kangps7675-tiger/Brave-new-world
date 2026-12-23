import { describe, expect, it } from "vitest";
import {
  briefInputOfDoc,
  briefInputOfThread,
  fallbackDocBrief,
  groundDocBrief,
  normalizeDocBrief,
  parseDocBriefText,
  sanitizeBriefRequest,
  scrubAiTells,
  sentencesOf,
  type DocBriefInput,
} from "@/lib/officialDocs/docBrief";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { DiplomacyThread } from "@/lib/officialDocs/threads";
import { buildDocBriefSystem, buildDocBriefUser, docBriefGroundingText } from "@/lib/llm/docBriefPrompt";

const DOC: PolledDoc = {
  id: "us:fr-2026-12-06-1",
  issuerId: "us",
  kind: "joint-statement",
  weight: "high",
  title: "Joint Statement on Maritime Security in the Red Sea",
  url: "https://www.state.gov/red-sea-joint-statement",
  publishedAt: "2026-12-06T12:00:00Z",
  summary:
    "The United States and the United Kingdom called on all parties to stop attacks on commercial shipping. The statement listed escort commitments for the next quarter. It did not name a date for a new naval exercise.",
  tags: "red-sea,topic:defense-industry,topic:sanctions",
  feed: "state",
  agency: "Office of the Spokesperson",
  titleKo: "홍해 해양 안보 공동성명",
  summaryKo:
    "미국과 영국은 모든 당사국에 상선 공격을 멈추라고 요구했다. 다음 분기 호위 약속을 적었다. 새 해군 훈련 일자는 밝히지 않았다.",
};

const INPUT: DocBriefInput = {
  sourceId: DOC.id,
  title: DOC.titleKo!,
  issuerId: "us",
  issuerName: "미국",
  kind: DOC.kind,
  publishedAt: DOC.publishedAt,
  agency: DOC.agency,
  summary: DOC.summaryKo!,
  tags: DOC.tags,
};

describe("docBrief 폴백", () => {
  it("자료만으로 세 칸을 채우고 빈칸을 남기지 않는다", () => {
    const brief = fallbackDocBrief(INPUT, false);
    expect(brief.what).toContain("미국");
    expect(brief.what).toContain("공동성명");
    expect(brief.what).toContain("2026-12-06");
    expect(brief.points.length).toBeGreaterThanOrEqual(1);
    expect(brief.points.length).toBeLessThanOrEqual(4);
    expect(brief.outlook.length).toBeGreaterThan(20);
    expect(brief.watch.length).toBeGreaterThanOrEqual(1);
  });

  it("요약이 없으면 없다고 적고 원문 링크를 가리킨다", () => {
    const brief = fallbackDocBrief({ ...INPUT, summary: "" }, false);
    expect(brief.points).toHaveLength(1);
    expect(brief.points[0]).toContain("요약이 없고");
  });

  it("영어 폴백도 같은 칸을 채운다", () => {
    const brief = fallbackDocBrief({ ...INPUT, summary: DOC.summary }, true);
    expect(brief.what).toContain("Joint statement");
    expect(brief.watch[0]!.length).toBeGreaterThan(10);
  });

  it("폴백 문장에는 엠대시·엔대시와 (추정) 꼬리표가 없다", () => {
    const brief = fallbackDocBrief(INPUT, false);
    const all = [brief.what, ...brief.points, brief.outlook, ...brief.watch].join(" ");
    expect(all).not.toMatch(/[\u2014\u2013]/);
    expect(all).not.toContain("(추정)");
    expect(all).not.toContain("(예상)");
  });
});

describe("scrubAiTells", () => {
  it("문장을 끊는 엠대시를 쉼표로 바꾼다", () => {
    const out = scrubAiTells("미국은 성명을 냈다 — 영국도 동참했다.");
    expect(out).not.toMatch(/[\u2014\u2013]/);
    expect(out).toContain("냈다, 영국도");
  });

  it("(추정) 꼬리표를 지운다", () => {
    expect(scrubAiTells("훈련은 다음 달로 미뤄졌다(추정).")).toBe("훈련은 다음 달로 미뤄졌다.");
    expect(scrubAiTells("The drill was delayed (likely).")).toBe("The drill was delayed.");
  });

  it("쉼표가 겹치거나 마침표 앞에 남지 않게 정리한다", () => {
    expect(scrubAiTells("첫째 — , 둘째 —.")).toBe("첫째, 둘째.");
  });
});

describe("parseDocBriefText", () => {
  it("코드펜스가 섞여도 JSON을 꺼낸다", () => {
    const text = [
      "```json",
      JSON.stringify({
        what: "미국과 영국이 낸 공동성명이다.",
        points: ["상선 공격 중단을 요구했다.", "호위 약속을 적었다.", "훈련 일자는 밝히지 않았다."],
        outlook: "호위 약속이 실제 배치로 이어지는지가 다음 관찰점이다.",
        watch: ["호위 함정 배치", "상대 당국의 공식 반응"],
      }),
      "```",
    ].join("\n");
    const brief = parseDocBriefText(text);
    expect(brief).not.toBeNull();
    expect(brief!.points).toHaveLength(3);
    expect(brief!.watch).toHaveLength(2);
  });

  it("세 칸 중 하나가 비면 받지 않는다", () => {
    expect(parseDocBriefText(JSON.stringify({ what: "문서", points: ["하나"], outlook: "" }))).toBeNull();
    expect(parseDocBriefText(JSON.stringify({ what: "문서", points: [], outlook: "파장" }))).toBeNull();
    expect(parseDocBriefText("no json here")).toBeNull();
  });

  it("항목 수와 길이를 자르고 문체를 다듬는다", () => {
    const brief = normalizeDocBrief({
      what: "A — B",
      points: ["하나", "둘", "셋", "넷", "다섯"],
      outlook: "파장(추정)",
      watch: ["가", "나", "다", "라"],
    });
    expect(brief).not.toBeNull();
    expect(brief!.points).toHaveLength(4);
    expect(brief!.watch).toHaveLength(3);
    expect(brief!.what).not.toMatch(/[\u2014\u2013]/);
    expect(brief!.outlook).toBe("파장");
  });
});

describe("sanitizeBriefRequest", () => {
  it("필수 칸이 없으면 null", () => {
    expect(sanitizeBriefRequest(null)).toBeNull();
    expect(sanitizeBriefRequest({ lang: "ko" })).toBeNull();
    expect(sanitizeBriefRequest({ lang: "ko", input: { sourceId: "x" } })).toBeNull();
    expect(sanitizeBriefRequest({ lang: "ko", input: { sourceId: "x", title: "  " } })).toBeNull();
  });

  it("언어를 고정하고 긴 본문을 자른다", () => {
    const parsed = sanitizeBriefRequest({
      lang: "fr",
      input: {
        sourceId: "us:1",
        title: "성명",
        issuerId: "us",
        issuerName: "미국",
        kind: "statement",
        publishedAt: "2026-12-06",
        summary: "가".repeat(9000),
        relatedTitles: ["하나", "둘"],
      },
    });
    expect(parsed).not.toBeNull();
    expect(parsed!.lang).toBe("ko");
    expect(parsed!.input.summary.length).toBe(4000);
    expect(parsed!.input.relatedTitles).toEqual(["하나", "둘"]);
  });

  it("제어문자를 걷어 낸다", () => {
    const parsed = sanitizeBriefRequest({
      lang: "en",
      input: { sourceId: "us:1", title: "line\u0000one\u0007", kind: "statement" },
    });
    expect(parsed!.input.title).toBe("line one");
  });
});

describe("브리핑 입력 만들기", () => {
  it("문서는 화면 언어의 제목·요약을 쓴다", () => {
    const ko = briefInputOfDoc(DOC, false);
    expect(ko.title).toBe(DOC.titleKo);
    expect(ko.summary).toContain("상선 공격");
    expect(ko.issuerName).toBe("미국");
    const en = briefInputOfDoc(DOC, true);
    expect(en.title).toBe(DOC.title);
  });

  it("가닥은 최근 성명을 본문으로 하고 가닥 id를 캐시 키로 쓴다", () => {
    const thread: DiplomacyThread = {
      id: "thread:red-sea",
      actors: ["us", "gb"],
      issuerIds: ["us", "gb"],
      silent: [],
      roles: { us: { spoke: 2, named: 1, mediation: 0 } },
      mediators: [],
      tags: ["red-sea"],
      topics: ["defense-industry"],
      docs: [DOC],
      firstAt: "2026-12-05",
      lastAt: "2026-12-06",
    };
    const input = briefInputOfThread(thread, false);
    expect(input.sourceId).toBe("thread:red-sea");
    expect(input.title).toBe(DOC.titleKo);
    expect(input.context).toContain("1건");
    expect(input.relatedTitles).toEqual([DOC.titleKo]);
  });
});

describe("sentencesOf", () => {
  it("마침표 단위로 나누고 빈 문장을 버린다", () => {
    expect(sentencesOf("첫 문장. 둘째 문장!  셋째?"))
      .toEqual(["첫 문장.", "둘째 문장!", "셋째?"]);
    expect(sentencesOf("   ")).toEqual([]);
  });
});

describe("프롬프트 문체 규칙", () => {
  const system = buildDocBriefSystem("ko");

  it("엠대시 금지를 유니코드 이름으로 적고, 프롬프트 자체에는 대시를 쓰지 않는다", () => {
    expect(system).toContain("U+2014");
    expect(system).not.toMatch(/[\u2014\u2013]/);
  });

  it("대조투·괄호 꼬리표·번역투를 금지하고, 두괄식·짧은 문장을 요구한다", () => {
    expect(system).toContain("대조투");
    expect(system).toContain("(추정)");
    expect(system).toContain("번역투");
    expect(system).toContain("명사형 종결");
    expect(system).toContain("두괄식");
    expect(system).toContain("개발 용어");
  });

  it("자료 밖으로 나가지 말고 셋째 칸은 확인된 것만 쓰라고 잠근다", () => {
    expect(system).toContain("자료만 쓴다");
    expect(system).toContain("outlook");
    expect(buildDocBriefUser(INPUT, "ko")).toContain("홍해 해양 안보 공동성명");
  });
});

describe("groundDocBrief — 모델 응답을 건넨 자료에 묶는다", () => {
  const grounding = docBriefGroundingText(INPUT, "ko");
  const brief = {
    what: "미국과 영국이 공동성명을 냈다. 자세한 내용은 https://fake.example/doc 에서 확인한다.",
    points: ["상선 공격 중단을 요구했다.", "호위 함정은 73% 늘어난다."],
    outlook: "호위 약속이 실제 배치로 이어지는지가 다음 관찰점이다.",
    watch: ["호위 함정 배치"],
  };

  it("지어낸 URL·수치가 든 문장은 빼고 근거 있는 문장은 남긴다", () => {
    const out = groundDocBrief(brief, grounding, "ko");
    expect(out.changed).toBe(true);
    expect(out.brief).not.toBeNull();
    expect(out.brief!.what).not.toContain("fake.example");
    expect(out.brief!.what).toContain("미국과 영국이 공동성명을 냈다.");
    expect(out.brief!.points.join(" ")).not.toContain("73%");
    expect(out.brief!.points).toContain("상선 공격 중단을 요구했다.");
    const kinds = out.violations.map((v) => v.kind);
    expect(kinds).toContain("fabricated-url");
    expect(kinds).toContain("unsupported-number");
  });

  it("필수 칸이 통째로 비면 null을 돌려주고 라우트는 규칙 폴백으로 간다", () => {
    const out = groundDocBrief(
      { ...brief, what: "근거는 https://fake.example/only 입니다." },
      grounding,
      "ko",
    );
    expect(out.brief).toBeNull();
  });
});
