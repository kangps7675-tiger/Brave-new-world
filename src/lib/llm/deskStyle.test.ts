import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { deskStyle, deskStyleTells, DESK_STYLE_EN, DESK_STYLE_KO, RETIRED_TEMPLATE_PHRASES } from "./deskStyle";
import { buildIssueSummarySystem } from "@/lib/issues/summary";
import { buildRipplePrompt, catalogFor } from "@/lib/insight/koreaRipple";
import { buildWebBriefSystem, fallbackWebBrief, type WebBriefInput } from "@/lib/deepReport/webBrief";
import { WRITER_SYSTEM } from "@/lib/deepReport/writer";
import { buildDeepNarrativeSystem } from "@/lib/insight/deepReportAiNarrative";
import { buildDocBriefSystem } from "@/lib/llm/docBriefPrompt";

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
  "src/lib/llm/dossierClaimsPrompt.ts",
  "src/lib/llm/airRaidNarrative.ts",
  "src/lib/llm/lampNarrative.ts",
  "src/lib/issues/summary.ts",
  "src/lib/insight/koreaRipple.ts",
  "src/lib/insight/deepReportAiNarrative.ts",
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
    for (const line of [...DESK_STYLE_KO, ...DESK_STYLE_EN]) {
      expect(line.length).toBeLessThan(220);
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
