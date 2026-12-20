import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { deskStyle, deskStyleTells, DESK_STYLE_EN, DESK_STYLE_KO, FACT_INSIGHT_EN, FACT_INSIGHT_KO, RETIRED_TEMPLATE_PHRASES } from "./deskStyle";
import { buildIssueSummarySystem } from "@/lib/issues/summary";
import { buildRipplePrompt, catalogFor } from "@/lib/insight/koreaRipple";
import { buildWebBriefSystem, fallbackWebBrief, type WebBriefInput } from "@/lib/deepReport/webBrief";
import { WRITER_SYSTEM } from "@/lib/deepReport/writer";
import { buildDeepNarrativeSystem } from "@/lib/insight/deepReportAiNarrative";
import { buildDocBriefSystem } from "@/lib/llm/docBriefPrompt";
import { buildDossierClaimsSystem } from "@/lib/llm/dossierClaimsPrompt";
import { buildNewsInsightSystem } from "@/lib/llm/newsInsightPrompt";
import { buildUserAnalyzeSystem } from "@/lib/llm/userAnalyzePrompt";
import { buildWhyMattersQuickSystem, buildWhyMattersSystem } from "@/lib/llm/whyMattersPrompt";

/**
 * 문체 규칙이 상시로 걸리는지 본다.
 *
 * 1) 공용 블록 자체가 규칙을 지키는지(금지 표기를 스스로 쓰지 않는지).
 * 2) 보고서·브리핑을 만드는 프롬프트가 모두 공용 블록을 싣는지.
 * 3) 예전 보고서가 되풀이하던 기계적 문구가 코드로 돌아오지 않는지.
 * 4) 규칙 기반 폴백 문장이 금지 표기에 걸리지 않는지.
 *
 * 3번은 저장소 파일을 읽는다. 프롬프트 문구는 문자열로만 있어 타입 검사가 잡지 못한다.
 */

const ROOT = process.cwd();

/** 공용 블록을 반드시 싣는 프롬프트 모듈 */
const STYLED_PROMPT_MODULES = [
  "src/lib/deepReport/webBrief.ts",
  "src/lib/deepReport/writer.ts",
  "src/lib/llm/docBriefPrompt.ts",
  "src/lib/llm/newsInsightPrompt.ts",
  "src/lib/llm/whyMattersPrompt.ts",
  "src/lib/llm/userAnalyzePrompt.ts",
  "src/lib/llm/dossierClaimsPrompt.ts",
  "src/lib/llm/airRaidNarrative.ts",
  "src/lib/llm/lampNarrative.ts",
  "src/lib/issues/summary.ts",
  "src/lib/insight/koreaRipple.ts",
  "src/lib/insight/deepReportAiNarrative.ts",
  "src/lib/insight/traderTerminalSummary.ts",
];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full));
      continue;
    }
    if (!/\.(ts|tsx)$/.test(name)) continue;
    if (/\.test\.(ts|tsx)$/.test(name)) continue;
    out.push(full);
  }
  return out;
}

describe("공용 문체 규칙", () => {
  it("한국어·영어 규칙이 금지 표기를 스스로 쓰지 않는다", () => {
    const ko = deskStyle("ko");
    const en = deskStyle("en");
    expect(ko).not.toMatch(/[\u2014\u2013]/);
    expect(en).not.toMatch(/[\u2014\u2013]/);
  });

  it("금지 항목이 빠지지 않는다", () => {
    const ko = DESK_STYLE_KO.join(" ");
    for (const token of ["번역투", "되어집니다", "상투어", "주목됩니다", "엠대시", "U+2014", "대조투", "(추정)", "명사형 종결", "홍보성"]) {
      expect(ko).toContain(token);
    }
    const en = DESK_STYLE_EN.join(" ").toLowerCase();
    for (const token of ["stock phrases", "em dashes", "adjectives", "invent nothing"]) {
      expect(en).toContain(token);
    }
  });

  it("블록은 머리말을 포함하고 문장마다 한 규칙만 둔다", () => {
    expect(deskStyle("ko").split("\n")[0]).toBe("문체 규칙(모든 보고서 프롬프트 공통):");
    expect(deskStyle("en").split("\n")[0]).toBe("STYLE RULES (shared by every report prompt):");
    for (const line of [...DESK_STYLE_KO, ...DESK_STYLE_EN, ...FACT_INSIGHT_KO, ...FACT_INSIGHT_EN]) {
      expect(line.length).toBeLessThan(220);
    }
  });
});

describe("극단적 팩트주의 ACH 인사이트 규칙", () => {
  it("공용 블록이 관측·추론 분리, 최소 3개 가설, 반증 가설, 린치핀 금지, 단정 표현 금지를 담는다", () => {
    const ko = deskStyle("ko");
    for (const token of ["관측·주장·추론·미확인", "최소 3개", "반증 가설", "모든 가설에 맞는 근거", "단일 출처", "자료 없음·미확인", "연관 가능성", "평시 가동"]) {
      expect(ko).toContain(token);
    }
    for (const banned of ["확실히", "명백히", "틀림없이", "긴장이 고조되고 있다", "clearly", "obviously", "proves", "definitely"]) {
      expect(ko).toContain(banned);
    }
    const en = deskStyle("en");
    for (const token of ["observation, assertion, inference and unknown", "at least three", "counter-hypothesis", "every hypothesis", "single source", "no material", "possible link"]) {
      expect(en).toContain(token);
    }
  });

  it("주요 AI 인사이트 프롬프트가 모두 이 규칙을 싣는다", () => {
    const koPrompts: [string, string][] = [
      ["심층 보고서(웹)", buildWebBriefSystem("ko")],
      ["심층 보고서(메일)", buildDeepNarrativeSystem("ko")],
      ["작성기", WRITER_SYSTEM],
      ["장기 사안 요약", buildIssueSummarySystem("ko")],
      ["공식 문서 브리핑", buildDocBriefSystem("ko")],
      ["쟁점 분해", buildDossierClaimsSystem()],
      ["뉴스 인사이트", buildNewsInsightSystem("ko", "conflict")],
      ["왜 중요?", buildWhyMattersSystem("ko")],
      ["왜 중요?(짧은)", buildWhyMattersQuickSystem("ko")],
      ["사용자 분석", buildUserAnalyzeSystem("ko")],
    ];
    for (const [name, prompt] of koPrompts) {
      expect(`${name}:${prompt.includes("관측·주장·추론·미확인을 구분한다")}`).toBe(`${name}:true`);
      expect(`${name}:${prompt.includes("가설은 최소 3개")}`).toBe(`${name}:true`);
      expect(`${name}:${prompt.includes("연관 가능성")}`).toBe(`${name}:true`);
    }
    const enPrompts: [string, string][] = [
      ["심층 보고서(웹)", buildWebBriefSystem("en")],
      ["심층 보고서(메일)", buildDeepNarrativeSystem("en")],
      ["장기 사안 요약", buildIssueSummarySystem("en")],
      ["공식 문서 브리핑", buildDocBriefSystem("en")],
      ["뉴스 인사이트", buildNewsInsightSystem("en", "conflict")],
      ["왜 중요?", buildWhyMattersSystem("en")],
      ["왜 중요?(짧은)", buildWhyMattersQuickSystem("en")],
      ["사용자 분석", buildUserAnalyzeSystem("en")],
    ];
    for (const [name, prompt] of enPrompts) {
      expect(`${name}:${prompt.includes("Separate observation, assertion, inference and unknown")}`).toBe(`${name}:true`);
      expect(`${name}:${prompt.includes("at least three")}`).toBe(`${name}:true`);
      expect(`${name}:${prompt.includes("possible link")}`).toBe(`${name}:true`);
    }
  });
});

describe("프롬프트가 공용 문체 규칙을 싣는다", () => {
  it("심층 보고서(웹) 프롬프트", () => {
    const ko = buildWebBriefSystem("ko");
    const en = buildWebBriefSystem("en");
    expect(ko).toContain("문체 규칙(모든 보고서 프롬프트 공통)");
    expect(en).toContain("STYLE RULES (shared by every report prompt)");
    expect(ko).not.toMatch(/[\u2014\u2013]/);
  });

  it("공식 문서 브리핑 프롬프트", () => {
    const ko = buildDocBriefSystem("ko");
    expect(ko).toContain("문체 규칙(모든 보고서 프롬프트 공통)");
    expect(ko).not.toMatch(/[\u2014\u2013]/);
  });

  it("장기 사안 요약 프롬프트", () => {
    expect(buildIssueSummarySystem("ko")).toContain("문체 규칙(모든 보고서 프롬프트 공통)");
    expect(buildIssueSummarySystem("en")).toContain("STYLE RULES (shared by every report prompt)");
  });

  it("작성기·한국 파장 프롬프트", () => {
    expect(WRITER_SYSTEM).toContain("문체 규칙(모든 보고서 프롬프트 공통)");
    const prompt = buildRipplePrompt(
      { title: "Tanker hit near Hormuz", source: "Reuters", pubDate: "2026-12-01", theater: "middle-east" } as never,
      catalogFor("middle-east", Date.parse("2026-12-10T00:00:00Z")).slice(0, 1),
    );
    expect(prompt.system).toContain("문체 규칙(모든 보고서 프롬프트 공통)");
  });

  it("심층 보고서(메일) 프롬프트", () => {
    const ko = buildDeepNarrativeSystem("ko");
    const en = buildDeepNarrativeSystem("en");
    expect(ko).toContain("문체 규칙(모든 보고서 프롬프트 공통)");
    expect(en).toContain("STYLE RULES (shared by every report prompt)");
    expect(ko).not.toMatch(/[\u2014\u2013]/);
    expect(ko).toContain("{{q:7}}");
  });

  it("프롬프트 모듈마다 공용 블록을 부른다", () => {
    for (const rel of STYLED_PROMPT_MODULES) {
      const text = readFileSync(path.join(ROOT, rel), "utf8");
      const uses = /from "@\/lib\/llm\/deskStyle"/.test(text) && /[Dd]eskStyle\(/.test(text);
      expect(`${rel}:${uses}`).toBe(`${rel}:true`);
    }
  });
});

describe("기계적 문구가 돌아오지 않는다", () => {
  it("예전 템플릿 문구가 소스에 남아 있지 않다", { timeout: 60_000 }, () => {
    const files = sourceFiles(path.join(ROOT, "src")).filter((file) => !file.endsWith(path.join("llm", "deskStyle.ts")));
    const hits: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const phrase of RETIRED_TEMPLATE_PHRASES) {
        if (text.includes(phrase)) hits.push(`${path.relative(ROOT, file)}: ${phrase}`);
      }
    }
    expect(hits).toEqual([]);
  });
});

describe("규칙 기반 폴백 문장", () => {
  const input: WebBriefInput = {
    lang: "ko",
    anchorKind: "case",
    title: "오리히우 방향 전투",
    place: "우크라이나 자포리자주",
    dateLabel: "2026년 12월 9일",
    verdict: null,
    counts: { checked: 3, confirmed: 0, likely: 0, noData: 3, articles: 1, official: 0, research: 1 },
    officialDocs: [],
    researchItems: [{ org: "ISW", title: "러시아 공세 평가", date: "2026-12-09", url: "https://isw.test/a", quote: "The town remains under Ukrainian control.", bodySeen: true }],
    articles: [{ org: "Ukrainska Pravda", title: "오리히우 전투", date: "2026-12-09", url: "https://news.test/1", summary: "러시아군이 마을 점령을 주장했다." }],
    gaps: ["점령 여부를 확인한 독립 영상이 없다."],
    checks: [],
  };

  it("금지 표기를 쓰지 않고, 빈칸 안내를 상투구로 잇지 않는다", () => {
    const sources = [
      { n: 1, kind: "news" as const, org: "Ukrainska Pravda", title: "오리히우 전투", date: "2026-12-09", url: "https://news.test/1", quote: null, bodySeen: false, summary: "러시아군이 마을 점령을 주장했다." },
      { n: 2, kind: "research" as const, org: "ISW", title: "러시아 공세 평가", date: "2026-12-09", url: "https://isw.test/a", quote: "The town remains under Ukrainian control.", bodySeen: true },
    ];
    const body = fallbackWebBrief(input, sources);
    const all = [body.thesis, body.summary, ...body.sections.flatMap((s) => s.paragraphs), ...body.watch, ...body.limits].join(" ");
    expect(deskStyleTells(all)).toEqual([]);
    for (const phrase of RETIRED_TEMPLATE_PHRASES) expect(all).not.toContain(phrase);
    expect(body.sections).toHaveLength(5);
    expect(body.watch).toHaveLength(3);
  });
});
