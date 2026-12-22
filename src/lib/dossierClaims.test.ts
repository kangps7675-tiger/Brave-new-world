import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import type { FlashVerdictInfo } from "@/lib/news/flashVerdict";
import type { DossierSignalSet } from "@/lib/dossierSignals";
import {
  aiStyleHits,
  buildClaimFacts,
  buildRuleBasedClaimMatrix,
  CLAIM_ACTORS_MAX,
  CLAIM_ACTOR_BASIS_LABEL,
  claimRowCounts,
  parseClaimMatrix,
  parseClaimMatrixText,
  claimMatrixFootnote,
  claimMatrixSourceTag,
  containsStockPhrase,
  sanitizeClaimFacts,
  targetClaimText,
  type ClaimMatrix,
  type ClaimMatrixRow,
  type ClaimRowStatus,
} from "@/lib/dossierClaims";
import { buildDossierClaimsSystem } from "@/lib/llm/dossierClaimsPrompt";

/* ── 고정 자료 ─────────────────────────────────────────────────── */

const EVENT_AT = Date.UTC(2026, 11, 5, 6, 34);

const ITEM = {
  id: "liveua:evt-kaniv-1",
  source: "liveua",
  at: EVENT_AT,
  title: "러시아, 드니프로강 카니우 수력발전댐 타격",
  place: "카니우, 체르카시주, 우크라이나",
  lat: 49.75,
  lng: 31.47,
  sea: null,
  liveua: {
    bodyKo: "러시아 미사일이 카니우 수력발전소와 댐을 파괴했습니다. 현장 상황은 확인되지 않았습니다.",
    body: "Russian missiles destroyed the Kaniv hydroelectric plant and dam. The site has not been confirmed.",
    sourceUrl: "https://t.me/example/1",
  },
} as unknown as StackItem;

const NO_DATA = { ko: "자료 없음 · ", en: "No data · " } as const;

function verdictOf(over: Partial<FlashVerdictInfo> = {}): FlashVerdictInfo {
  return {
    verdict: "nodata",
    independentCount: 0,
    sources: [],
    partyOnly: true,
    ...over,
  };
}

function article(over: Partial<RelatedArticle> = {}): RelatedArticle {
  return {
    title: "Kaniv dam hit",
    url: "https://example.com/a",
    source: "Example News",
    at: EVENT_AT + 3_600_000,
    tier: 1,
    label: null,
    ...over,
  };
}

function doc(over: Partial<OfficialDocMeta> = {}): OfficialDocMeta {
  return {
    id: "doc-1",
    issuerIds: ["unsc"],
    kind: "statement",
    weight: "unilateral",
    title: "Statement on strikes against critical infrastructure",
    publishedAt: "2026-12-05",
    sourceUrl: "https://example.org/doc",
    fetchedAt: "2026-12-06",
    sha256: "0".repeat(64),
    language: "en",
    relatedTags: [],
    terms: "public domain",
    ...over,
  } as OfficialDocMeta;
}

const EMPTY_SIGNALS: DossierSignalSet = {
  heat: null,
  navarea: [],
  outages: [],
  matched: false,
  loaded: { fires: true, navarea: true, outages: true },
};

function matchedSignals(): DossierSignalSet {
  return {
    heat: {
      count: 2,
      maxFrp: 12.4,
      nearestKm: 3.2,
      nearestAt: EVENT_AT + 1_800_000,
      items: [],
      radiusKm: 30,
      windowHours: 24,
    },
    navarea: [
      {
        id: "nav-1",
        region: "III",
        date: "2026-12-05",
        description: "Firing exercises, area closed",
        areaHint: "Black Sea",
        km: 42,
        inside: false,
      },
    ],
    outages: [
      {
        id: "ioda-1",
        countryCode: "UA",
        countryLabel: "Ukraine",
        severity: "warning",
        startTime: "2026-12-05T06:00:00Z",
        lastSeenTime: "2026-12-05T07:00:00Z",
        sources: ["bgp"],
        condition: null,
        url: "https://ioda.inetintel.cc.gatech.edu/",
      },
    ],
    matched: true,
    loaded: { fires: true, navarea: true, outages: true },
  };
}

function ruleMatrix(args: {
  verdict?: FlashVerdictInfo;
  articles?: RelatedArticle[];
  docs?: OfficialDocMeta[];
  signals?: DossierSignalSet | null;
  en?: boolean;
} = {}): ClaimMatrix {
  return buildRuleBasedClaimMatrix({
    item: ITEM,
    verdict: args.verdict ?? verdictOf(),
    articles: args.articles ?? [],
    officialDocs: args.docs ?? [],
    dossierSignals: args.signals === undefined ? EMPTY_SIGNALS : args.signals,
    en: args.en ?? false,
  });
}

const statusOf = (rows: readonly ClaimMatrixRow[], n: string): ClaimRowStatus => {
  const row = rows.find((r) => r.n === n);
  if (!row) throw new Error(`row ${n} missing`);
  return row.status;
};

/* ── 규칙 표 ───────────────────────────────────────────────────── */

describe("buildRuleBasedClaimMatrix", () => {
  it("항상 01~05 다섯 축을 만들고, 자료가 없는 축도 빈 칸으로 남긴다", () => {
    const matrix = ruleMatrix();
    expect(matrix.rows.map((r) => r.n)).toEqual(["01", "02", "03", "04", "05"]);
    for (const row of matrix.rows) {
      expect(row.claim.length).toBeGreaterThan(0);
      expect(row.sourceType.length).toBeGreaterThan(0);
      expect(row.summary.length).toBeGreaterThan(0);
    }
    // 자료가 하나도 없으면 다섯 칸 모두 no_data 이고, 그 문장은 "자료 없음 · "으로 시작한다
    expect(matrix.rows.every((r) => r.status === "no_data")).toBe(true);
    for (const row of matrix.rows) {
      expect(row.summary.startsWith(NO_DATA.ko)).toBe(true);
    }
    expect(matrix.conclusion).toMatchObject({ confirmedCount: 0, likelyCount: 0, noDataCount: 5 });
  });

  it("검증 대상 주장은 출처가 쓴 첫 문장을 쓴다", () => {
    expect(targetClaimText(ITEM)).toBe("러시아 미사일이 카니우 수력발전소와 댐을 파괴했습니다.");
    expect(ruleMatrix().targetClaim.claim).toContain("카니우");
    expect(ruleMatrix().targetClaim.context.length).toBeGreaterThan(0);
  });

  it("독립 매체 두 곳 이상이면 01을 확인으로 올린다", () => {
    const matrix = ruleMatrix({
      verdict: verdictOf({
        verdict: "confirmed",
        independentCount: 2,
        sources: ["Reuters", "BBC"],
        partyOnly: false,
      }),
      articles: [article(), article({ source: "BBC", url: "https://bbc.example/a" })],
    });
    expect(statusOf(matrix.rows, "01")).toBe("confirmed");
    expect(matrix.conclusion.confirmedCount).toBe(1);
    expect(matrix.rows[0].summary).toContain("Reuters");
  });

  it("매체 한 곳뿐이면 01은 유력이다", () => {
    const matrix = ruleMatrix({
      verdict: verdictOf({ verdict: "likely", independentCount: 1, sources: ["Example News"], partyOnly: false }),
      articles: [article()],
    });
    expect(statusOf(matrix.rows, "01")).toBe("likely");
  });

  it("정부 문서가 있으면 02를 확인으로 올리고, 발언만 있으면 유력에 둔다", () => {
    const firm = ruleMatrix({ docs: [doc()] });
    expect(statusOf(firm.rows, "02")).toBe("confirmed");
    expect(firm.rows[1].summary).toContain("2026");

    const remarks = ruleMatrix({ docs: [doc({ weight: "remarks", title: "Remarks to press" })] });
    expect(statusOf(remarks.rows, "02")).toBe("likely");
  });

  it("양측 기사가 있으면 03은 유력, 한쪽뿐이면 자료 없음 빈 칸", () => {
    const both = ruleMatrix({
      verdict: verdictOf({ partyOnly: false }),
      articles: [article(), article({ tier: 3, source: "TASS", url: "https://tass.example/a" })],
    });
    expect(statusOf(both.rows, "03")).toBe("likely");

    const oneSide = ruleMatrix({ articles: [article({ tier: 3 })] });
    expect(statusOf(oneSide.rows, "03")).toBe("no_data");
    expect(oneSide.rows[2].summary.startsWith(NO_DATA.ko)).toBe(true);
  });

  it("겹치는 센서·항행 신호가 있으면 04·05를 유력으로 두고, 없으면 빈 칸으로 남긴다", () => {
    const matched = ruleMatrix({ signals: matchedSignals() });
    expect(statusOf(matched.rows, "04")).toBe("likely");
    expect(statusOf(matched.rows, "05")).toBe("likely");
    expect(matched.rows[3].summary).toContain("위성 열원");
    expect(matched.rows[4].summary).toContain("항행경보");

    const empty = ruleMatrix({ signals: EMPTY_SIGNALS });
    expect(statusOf(empty.rows, "04")).toBe("no_data");
    expect(statusOf(empty.rows, "05")).toBe("no_data");
    expect(empty.rows[3].summary).toContain("0건");
    expect(empty.rows[4].summary.startsWith(NO_DATA.ko)).toBe(true);
  });

  it("신호 자료를 아직 못 받았으면 0건이 아니라 '받지 못했다'고 적는다", () => {
    const matrix = ruleMatrix({ signals: null });
    expect(statusOf(matrix.rows, "04")).toBe("no_data");
    expect(matrix.rows[3].summary).toContain("받지 못했다");
  });

  it("문장은 기자 단문 — 상투어 없이 짧게 끝난다", () => {
    const matrix = ruleMatrix({ docs: [doc()], signals: matchedSignals() });
    for (const row of matrix.rows) {
      expect(containsStockPhrase(row.summary)).toBe(false);
      // 1~2문장: 문장 끝 마침표가 3개 이상이면 너무 길다(소수점은 세지 않는다)
      expect((row.summary.match(/[.!?](?:\s|$)/g) ?? []).length).toBeLessThanOrEqual(2);
    }
    expect(containsStockPhrase(matrix.conclusion.summary)).toBe(false);
    expect(containsStockPhrase("종합적으로 보면 확인해 볼 필요가 있습니다")).toBe(true);
    expect(containsStockPhrase("주지사는 인프라 피해만 발표했다. 맞은 시설은 밝히지 않았다.")).toBe(false);
  });

  it("다음 확인 지점은 1~3개이고, 자료가 빈 곳을 먼저 가리킨다", () => {
    const matrix = ruleMatrix();
    expect(matrix.nextChecks.length).toBeGreaterThanOrEqual(1);
    expect(matrix.nextChecks.length).toBeLessThanOrEqual(3);
    expect(matrix.nextChecks[0].label).toContain("공식");
    for (const check of matrix.nextChecks) {
      expect(check.label.length).toBeGreaterThan(0);
      expect(check.target.length).toBeGreaterThan(0);
      expect(check.statusText.length).toBeGreaterThan(0);
    }
  });

  it("영어 모드에서는 영어 문장과 'No data · ' 접두사를 쓴다", () => {
    const matrix = ruleMatrix({ en: true });
    expect(matrix.rows[0].claim).toBe("Cross-reporting");
    for (const row of matrix.rows) {
      expect(row.summary.startsWith(NO_DATA.en)).toBe(true);
    }
    expect(matrix.targetClaim.context).toContain("check state");
  });

  it("결론 숫자는 언제나 행에서 센 값과 같다", () => {
    const matrix = ruleMatrix({
      verdict: verdictOf({ verdict: "confirmed", independentCount: 3, sources: ["A", "B", "C"], partyOnly: false }),
      docs: [doc()],
      signals: matchedSignals(),
      articles: [article(), article({ tier: 3 })],
    });
    const counts = claimRowCounts(matrix.rows);
    expect(matrix.conclusion).toMatchObject(counts);
    expect(counts.confirmedCount + counts.likelyCount + counts.noDataCount).toBe(matrix.rows.length);
  });
});

describe("표 출처 표기", () => {
  it("머리말 태그는 짧고, 각주는 한 줄로만 말한다", () => {
    expect(claimMatrixSourceTag("claude", "ko")).toBe("자동 정리");
    expect(claimMatrixSourceTag("rule-fallback", "ko")).toBe("기본 정리");
    expect(claimMatrixSourceTag("rule-fallback", "en")).toBe("basic");
    expect(claimMatrixSourceTag("loading", "ko")).toBe("정리 중…");
    expect(claimMatrixFootnote("claude", "ko")).toContain("정리했습니다");
    expect(claimMatrixFootnote("rule-fallback", "ko")).toBe("추가 AI 호출 없음 · 수신된 공식 문서·센서·보도 기준 규칙 대조");
    expect(claimMatrixFootnote("rule-fallback", "en")).toBe(
      "No added AI call · rule-based cross-check of the official documents, sensors and reports received",
    );
    expect(claimMatrixFootnote("rule-fallback", "ko")).not.toContain("기본 틀");
    expect(claimMatrixFootnote("claude", "en")).toContain("Sorted");
    expect(claimMatrixFootnote("loading", "ko")).toContain("기본 표");
  });
});

/* ── 모델 응답 검증 ─────────────────────────────────────────────── */

function modelPayload(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    targetClaim: { claim: "러시아가 카니우 댐을 파괴했다.", context: "12월 5일 주장" },
    rows: [
      { n: "01", claim: "타격이 있었나", sourceType: "공식 발표", status: "confirmed", summary: "주지사 발표." },
      { n: "02", claim: "발전소가 표적인가", sourceType: "공식 발표", status: "likely", summary: "총리 발언." },
      { n: "03", claim: "설비 손상", sourceType: "위성 · SAR", status: "no_data", summary: "자료 없음 · SAR 측정치 없음." },
    ],
    nextChecks: [{ label: "운영사 점검", target: "우크르히드로에너르고", statusText: "아직 없음" }],
    conclusion: { confirmedCount: 99, likelyCount: 99, noDataCount: 99, summary: "타격은 확인, 파괴는 미확인." },
    ...over,
  };
}

describe("parseClaimMatrix", () => {
  it("올바른 응답을 받고, 결론 숫자는 행에서 다시 센다", () => {
    const matrix = parseClaimMatrix(modelPayload());
    expect(matrix).not.toBeNull();
    expect(matrix!.rows.map((r) => r.n)).toEqual(["01", "02", "03"]);
    expect(matrix!.conclusion).toMatchObject({ confirmedCount: 1, likelyCount: 1, noDataCount: 1 });
    expect(matrix!.conclusion.summary).toBe("타격은 확인, 파괴는 미확인.");
  });

  it("행이 3개 미만이거나 6개를 넘으면 버린다", () => {
    const twoRows = (modelPayload().rows as unknown[]).slice(0, 2);
    expect(parseClaimMatrix(modelPayload({ rows: twoRows }))).toBeNull();
    const seven = Array.from({ length: 7 }, (_, i) => ({
      n: String(i + 1).padStart(2, "0"),
      claim: "쟁점",
      sourceType: "공식",
      status: "no_data",
      summary: "자료 없음 · 없음",
    }));
    expect(parseClaimMatrix(modelPayload({ rows: seven }))).toBeNull();
  });

  it("행 번호가 겹치거나 상태가 목록 밖이면 버린다", () => {
    const dup = modelPayload().rows as Record<string, unknown>[];
    expect(parseClaimMatrix(modelPayload({ rows: [dup[0], dup[0], dup[2]] }))).toBeNull();
    const bad = structuredClone(modelPayload()) as { rows: Record<string, unknown>[] };
    bad.rows[1].status = "verified";
    expect(parseClaimMatrix(bad)).toBeNull();
  });

  it("다음 확인 지점이 없거나 결론 요약이 비면 버린다", () => {
    expect(parseClaimMatrix(modelPayload({ nextChecks: [] }))).toBeNull();
    expect(parseClaimMatrix(modelPayload({ conclusion: { summary: "" } }))).toBeNull();
    expect(parseClaimMatrix(null)).toBeNull();
  });

  it("상투어가 섞인 요약은 형식 오류로 보고 버린다", () => {
    const bad = structuredClone(modelPayload()) as { rows: Record<string, unknown>[] };
    bad.rows[0].summary = "피해 규모는 확인해 볼 필요가 있을 것으로 보입니다.";
    expect(parseClaimMatrix(bad)).toBeNull();
  });

  it("코드펜스가 섞인 응답에서도 JSON만 꺼낸다", () => {
    const text = `여기 표입니다.\n\`\`\`json\n${JSON.stringify(modelPayload())}\n\`\`\`\n끝.`;
    const matrix = parseClaimMatrixText(text);
    expect(matrix).not.toBeNull();
    expect(matrix!.rows).toHaveLength(3);
    expect(parseClaimMatrixText("표를 만들 수 없습니다.")).toBeNull();
  });
});

/* ── 요청 본문 검증 ─────────────────────────────────────────────── */

describe("sanitizeClaimFacts / buildClaimFacts", () => {
  it("eventId와 claim이 없으면 거절한다", () => {
    expect(sanitizeClaimFacts({ claim: "x" })).toBeNull();
    expect(sanitizeClaimFacts({ eventId: "e1" })).toBeNull();
    expect(sanitizeClaimFacts("nope")).toBeNull();
  });

  it("여분 필드는 버리고 배열 길이를 자른다", () => {
    const body = {
      eventId: "evt-1",
      lang: "en",
      claim: "Claim text",
      articles: Array.from({ length: 20 }, (_, i) => ({ source: `S${i}`, title: `T${i}`, tier: 2 })),
      docs: [],
      signals: null,
      axes: [],
      evil: "drop me",
    };
    const facts = sanitizeClaimFacts(body);
    expect(facts).not.toBeNull();
    expect(facts!.lang).toBe("en");
    expect(facts!.articles.length).toBeLessThanOrEqual(12);
    expect(Object.keys(facts!)).not.toContain("evil");
  });

  it("화면 자료를 요청 모양으로 만들 때 축과 언어를 함께 보낸다", () => {
    const matrix = ruleMatrix({ en: true, docs: [doc()] });
    const facts = buildClaimFacts({
      item: ITEM,
      verdict: verdictOf(),
      articles: [article()],
      officialDocs: [doc()],
      dossierSignals: matchedSignals(),
      en: true,
      claim: matrix.targetClaim.claim,
      context: matrix.targetClaim.context,
      axes: matrix.rows,
    });
    expect(facts.lang).toBe("en");
    expect(facts.eventId).toBe(ITEM.id);
    expect(facts.axes.map((a) => a.n)).toEqual(["01", "02", "03", "04", "05"]);
    expect(facts.docs[0].title.length).toBeGreaterThan(0);
    expect(facts.signals?.loaded.fires).toBe(true);
  });
});

/* ── 당사자 의중 · 동향 ──────────────────────────────────────── */

/** parseClaimMatrix가 받아들이는 최소 응답 — actors만 바꿔 가며 시험한다 */
function responseWith(actors: unknown): unknown {
  return {
    targetClaim: { claim: "러시아 미사일이 카니우 댐을 파괴했다.", context: "출처 문장을 줄였다." },
    rows: [
      { n: "01", claim: "교차 보도", sourceType: "독립 매체", status: "likely", summary: "한 매체만 보도했다." },
      { n: "02", claim: "공식 발표", sourceType: "관보", status: "no_data", summary: "자료 없음 · 공식 문서가 없다." },
      { n: "03", claim: "당사자 입장", sourceType: "국영 매체", status: "no_data", summary: "자료 없음 · 반대 측 입장이 없다." },
    ],
    nextChecks: [{ label: "공식 발표", target: "러시아 국방부", statusText: "아직 없음" }],
    actors,
    conclusion: { summary: "확인 0칸, 유력 1칸, 자료 없음 2칸." },
  };
}

describe("규칙 폴백의 당사자 칸", () => {
  it("글에서 당사자를 읽고, 이유를 밝힌 자료가 없으면 그렇게 적는다", () => {
    const matrix = ruleMatrix();
    expect(matrix.actors).toHaveLength(1);
    expect(matrix.actors[0].name).toBe("러시아");
    expect(matrix.actors[0].basis).toBe("none");
    expect(matrix.actors[0].why).toContain("아직 없습니다");
    expect(matrix.actors[0].moves).toContain("다음 확인");
  });

  it("당사자가 낸 문서가 있으면 official로 올린다", () => {
    const matrix = ruleMatrix({ docs: [doc({ issuerIds: ["ru"], summary: "러시아는 인프라 시설을 겨냥했다고 밝혔다." })] });
    expect(matrix.actors[0].basis).toBe("official");
    expect(matrix.actors[0].why).toContain("인프라");
  });

  it("당사자 매체 보도만 있으면 reported로 둔다", () => {
    const matrix = ruleMatrix({ articles: [article({ tier: 3, title: "러시아, 드니프로강 댐 공격" })] });
    expect(matrix.actors[0].basis).toBe("reported");
    expect(matrix.actors[0].why).toContain("당사자 매체");
  });

  it("영어 화면에서는 이름과 문장을 영어로 쓴다", () => {
    const matrix = ruleMatrix({ en: true });
    expect(matrix.actors[0].name).toBe("Russia");
    expect(CLAIM_ACTOR_BASIS_LABEL[matrix.actors[0].basis].en.length).toBeGreaterThan(0);
  });

  it("글에서 당사자를 못 읽으면 빈 배열을 돌려준다", () => {
    const quiet = { ...ITEM, title: "Dam damaged overnight", liveua: undefined, detail: null } as unknown as StackItem;
    const matrix = buildRuleBasedClaimMatrix({
      item: quiet,
      verdict: verdictOf(),
      articles: [],
      officialDocs: [],
      dossierSignals: EMPTY_SIGNALS,
      en: false,
    });
    expect(matrix.actors).toEqual([]);
  });
});

describe("parseClaimMatrix의 당사자 칸", () => {
  it("actors를 읽고 기준을 그대로 둔다", () => {
    const matrix = parseClaimMatrix(
      responseWith([
        { name: "러시아 국방부", why: "댐을 군사 목표로 봤다고 밝혔다.", moves: "다음 발표에서 피해 시설을 밝힐지 지켜본다.", basis: "official" },
        { name: "우크라이나 대통령실", why: "복구와 서방 지원을 요구할 것으로 읽힙니다.", moves: "긴급 복구 발표가 예상된다.", basis: "inference" },
      ]),
    );
    expect(matrix).not.toBeNull();
    expect(matrix!.actors).toHaveLength(2);
    expect(matrix!.actors[0].basis).toBe("official");
    expect(matrix!.actors[1].basis).toBe("inference");
  });

  it("기준을 밝히지 않은 문장은 해석으로 둔다", () => {
    const matrix = parseClaimMatrix(
      responseWith([{ name: "러시아", why: "보복 성격으로 읽힙니다.", moves: "추가 타격 가능성을 본다." }]),
    );
    expect(matrix!.actors[0].basis).toBe("inference");
  });

  it("당사자는 최대 세 명까지만 받는다", () => {
    const rows = Array.from({ length: 5 }, (_, i) => ({
      name: `당사자 ${i}`,
      why: "자료에 적힌 이유가 있다.",
      moves: "다음 발표를 지켜본다.",
      basis: "reported",
    }));
    const matrix = parseClaimMatrix(responseWith(rows));
    expect(matrix!.actors).toHaveLength(CLAIM_ACTORS_MAX);
  });

  it("(추정) 꼬리표가 붙은 당사자 문장은 버리고 나머지는 남긴다", () => {
    const matrix = parseClaimMatrix(
      responseWith([
        { name: "러시아", why: "보복 성격이다(추정).", moves: "추가 타격을 준비한다.", basis: "inference" },
        { name: "우크라이나", why: "복구를 요구했다.", moves: "서방 지원을 요청한다.", basis: "official" },
      ]),
    );
    expect(matrix!.actors).toHaveLength(1);
    expect(matrix!.actors[0].name).toBe("우크라이나");
  });

  it("엠대시는 쉼표로 바꿔 저장한다", () => {
    const matrix = parseClaimMatrix(
      responseWith([{ name: "러시아", why: "댐 파괴는 보복의 일부로 읽힙니다 — 발표에는 이유가 없다.", moves: "추가 타격.", basis: "inference" }]),
    );
    expect(matrix!.actors[0].why).not.toContain("—");
    expect(matrix!.actors[0].why).toContain(",");
  });

  it("actors가 없으면 빈 배열로 두고 표는 살린다", () => {
    const matrix = parseClaimMatrix(responseWith(undefined));
    expect(matrix).not.toBeNull();
    expect(matrix!.actors).toEqual([]);
  });
});

/* ── AI 문체 ─────────────────────────────────────────────────── */

describe("AI 문체 표식", () => {
  it("엠대시, 괄호 꼬리표, 인위적 대구를 잡는다", () => {
    expect(aiStyleHits("발표는 짧았다 — 이유는 없었다.")).toContain("em-dash");
    expect(aiStyleHits("보복 성격이다(추정).")).toContain("hedge-tag");
    expect(aiStyleHits("원인이 아니라 결과다.")).toContain("contrast-template");
    expect(aiStyleHits("주의를 기울일 필요가 있다")).not.toContain("em-dash");
    expect(aiStyleHits("러시아가 댐을 파괴했다. 우크라이나는 복구를 요청했다.")).toEqual([]);
  });

  it("규칙 표와 당사자 칸 문장에는 문체 표식이 없다", () => {
    const matrices = [
      ruleMatrix(),
      ruleMatrix({ en: true }),
      ruleMatrix({ docs: [doc()], articles: [article(), article({ tier: 3 })] }),
    ];
    for (const matrix of matrices) {
      const text = [
        matrix.targetClaim.claim,
        matrix.targetClaim.context,
        matrix.conclusion.summary,
        ...matrix.rows.map((r) => `${r.claim} ${r.summary}`),
        ...matrix.nextChecks.map((c) => `${c.label} ${c.target} ${c.statusText}`),
        ...matrix.actors.map((a) => `${a.name} ${a.why} ${a.moves}`),
      ].join(" ");
      expect(aiStyleHits(text)).toEqual([]);
    }
  });

  it("화면에 나가는 문장에는 부품 이름·개발자 용어가 없다", () => {
    const matrix = ruleMatrix({ docs: [doc()], articles: [article(), article({ tier: 3 })] });
    const texts = [
      claimMatrixSourceTag("claude", "ko"),
      claimMatrixSourceTag("rule-fallback", "ko"),
      claimMatrixFootnote("claude", "ko"),
      claimMatrixFootnote("rule-fallback", "ko"),
      claimMatrixFootnote("loading", "ko"),
      ...matrix.actors.map((a) => `${a.why} ${a.moves}`),
      ...matrix.nextChecks.map((c) => `${c.label} ${c.target}`),
    ].join(" ");
    expect(texts).not.toMatch(/Claude|OpenAI|API|JSON|ParchmentDossier|LiveFlashDesk|official-doc/i);
  });

  it("당사자 동향 문장은 화면 라벨과 겹치는 말로 시작하지 않는다", () => {
    // 화면이 "다음 선 · "을 앞에 붙이므로 문장 자체가 "다음 확인:"으로 시작하면 같은 말이 두 번 나온다
    for (const en of [false, true]) {
      const matrix = ruleMatrix({ en });
      for (const actor of matrix.actors) {
        expect(actor.moves.startsWith("다음 확인")).toBe(false);
        expect(actor.moves.startsWith("Next:")).toBe(false);
      }
    }
  });

  it("프롬프트가 문체 규칙 네 가지와 당사자 규칙을 담고, 스스로는 엠대시를 쓰지 않는다", () => {
    const prompt = buildDossierClaimsSystem();
    expect(prompt).toContain("엠대시");
    expect(prompt).toContain("(추정)");
    expect(prompt).toContain("actors");
    expect(prompt).toContain("inference");
    expect(prompt).not.toContain("—");
  });
});
