import { describe, expect, it } from "vitest";
import {
  buildEvidenceBreakdown,
  extractNumberClaims,
  EVIDENCE_STATUS_LABEL,
} from "@/lib/crossCheck/evidenceBreakdown";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import type { FlashVerdictInfo } from "@/lib/news/flashVerdict";

const AT = Date.parse("2027-01-02T06:00:00Z");

const info = (over: Partial<FlashVerdictInfo> = {}): Pick<FlashVerdictInfo, "verdict" | "independentCount" | "wireMerged" | "unvettedCount" | "partyOnly"> => ({
  verdict: "confirmed",
  independentCount: 2,
  wireMerged: 1,
  unvettedCount: 0,
  partyOnly: false,
  ...over,
});

function article(over: Partial<RelatedArticle> & { title: string; source: string }): RelatedArticle {
  return {
    url: `https://example.com/${over.source.toLowerCase().replace(/\W+/g, "-")}`,
    at: AT,
    tier: 1,
    label: null,
    labelEn: null,
    summary: "",
    outletVetted: true,
    ...over,
  };
}

describe("evidenceBreakdown — 출처별 교차근거 뜯어보기", () => {
  it("독립 출처와 통신사 전재를 나눠 센다", () => {
    const rows = [
      article({ title: "Al Udeid air base struck by missiles", source: "Reuters", tier: 1 }),
      article({
        title: "Al Udeid air base struck by missiles (Reuters)",
        source: "Local Daily",
        tier: 2,
      }),
      article({ title: "Al Udeid air base hit, officials say", source: "Associated Press", tier: 1 }),
    ];
    const out = buildEvidenceBreakdown({
      anchorTitle: "Missile attack on Al Udeid air base",
      info: info(),
      articles: rows,
    });
    expect(out.counts.sources).toBe(3);
    expect(out.counts.independentOrigins).toBe(2);
    expect(out.counts.syndicatedCopies).toBe(1);
    expect(out.counts.matches).toBe(3);
    expect(out.rows[1]!.kind).toBe("syndicated");
    expect(out.rows[1]!.independent).toBe(true);
    expect(out.rows[1]!.note).toContain("통신사 전재");
    expect(out.rows.every((r) => r.statusLabel === EVIDENCE_STATUS_LABEL.match.ko)).toBe(true);
    expect(out.verdictLabel).toBe("확인");
    expect(out.verdictRule).toContain("독립 매체 2곳");
  });

  it("독립 보도가 1곳뿐이면 그 출처를 «미확인·단독»으로 남긴다", () => {
    const out = buildEvidenceBreakdown({
      anchorTitle: "Al Udeid air base struck by missiles",
      info: info({ verdict: "solo", independentCount: 1, wireMerged: 0 }),
      articles: [article({ title: "Al Udeid air base struck by missiles", source: "Vetted Times", tier: 2 })],
    });
    expect(out.counts.independentOrigins).toBe(1);
    expect(out.rows[0]!.status).toBe("unconfirmed");
    expect(out.rows[0]!.statusLabel).toBe("미확인·단독");
    expect(out.rows[0]!.note).toContain("독립 보도 1곳뿐");
    expect(out.verdictLabel).toBe("단독");
  });

  it("당사자·국영 매체와 데스크 미확인 매체는 독립 출처로 세지 않는다", () => {
    const out = buildEvidenceBreakdown({
      anchorTitle: "Al Udeid air base struck by missiles",
      info: info({ verdict: "likely", independentCount: 1, partyOnly: true }),
      articles: [
        article({
          title: "Statement on the strike at Al Udeid",
          source: "State News Agency",
          tier: 3,
          label: "국영",
          labelEn: "state-run",
        }),
        article({
          title: "Al Udeid air base struck by missiles",
          source: "Unknown Blog",
          tier: 2,
          outletVetted: false,
        }),
      ],
    });
    expect(out.counts.independentOrigins).toBe(0);
    expect(out.counts.partyMedia).toBe(1);
    expect(out.counts.unvetted).toBe(1);
    expect(out.rows[0]!.statusLabel).toBe("미확인·단독");
    expect(out.rows[0]!.note).toContain("당사자·국영");
    expect(out.rows[1]!.statusLabel).toBe("미확인·단독");
    expect(out.rows[1]!.note).toContain("편집 데스크가 확인하지 않은");
  });

  it("숫자가 어긋나면 «차이·충돌»로 표시한다", () => {
    const out = buildEvidenceBreakdown({
      anchorTitle: "Strike on Al Udeid air base kills 12",
      info: info(),
      articles: [
        article({ title: "Strike on Al Udeid air base kills 15, medics say", source: "Reuters", tier: 1 }),
      ],
    });
    expect(out.counts.conflicts).toBe(1);
    expect(out.rows[0]!.status).toBe("conflict");
    expect(out.rows[0]!.statusLabel).toBe("차이·충돌");
    expect(out.rows[0]!.note).toContain("12");
    expect(out.rows[0]!.note).toContain("15");
  });

  it("숫자가 같으면 충돌로 치지 않는다", () => {
    const out = buildEvidenceBreakdown({
      anchorTitle: "Strike on Al Udeid air base kills 12",
      info: info(),
      articles: [
        article({ title: "Al Udeid base strike kills 12, officials confirm", source: "Reuters", tier: 1 }),
        article({ title: "Al Udeid base strike leaves 12 dead", source: "Associated Press", tier: 1 }),
      ],
    });
    expect(out.counts.conflicts).toBe(0);
    expect(out.rows[0]!.status).toBe("match");
    expect(out.rows[1]!.status).toBe("match");
  });

  it("한쪽에만 부인·반박 표현이 있으면 «차이·충돌»로 표시한다", () => {
    const out = buildEvidenceBreakdown({
      anchorTitle: "Al Udeid air base struck by missiles",
      info: info(),
      articles: [
        article({
          title: "Officials deny Al Udeid air base was struck by missiles",
          source: "Reuters",
          tier: 1,
        }),
      ],
    });
    expect(out.rows[0]!.status).toBe("conflict");
    expect(out.rows[0]!.note).toContain("부인");
  });

  it("제목이 같은 기사는 중복으로 세고 독립 출처를 늘리지 않는다", () => {
    const title = "Al Udeid air base struck by missiles";
    const out = buildEvidenceBreakdown({
      anchorTitle: title,
      info: info(),
      articles: [
        article({ title, source: "Reuters", tier: 1 }),
        article({ title, source: "Other Paper", tier: 2 }),
        article({ title, source: "Third Paper", tier: 1 }),
      ],
    });
    expect(out.counts.independentOrigins).toBe(1);
    expect(out.counts.duplicateTitles).toBe(2);
    expect(out.rows[1]!.kind).toBe("duplicate");
    expect(out.rows[2]!.kind).toBe("duplicate");
  });

  it("기사가 없으면 빈 목록과 «자료 없음» 판정 규칙만 남긴다", () => {
    const out = buildEvidenceBreakdown({
      anchorTitle: "Something unconfirmed",
      info: info({ verdict: "nodata", independentCount: 0, wireMerged: 0, partyOnly: false }),
      articles: [],
    });
    expect(out.rows).toEqual([]);
    expect(out.counts.sources).toBe(0);
    expect(out.verdictLabel).toBe("자료 없음");
    expect(out.footnote).toContain("참·거짓을 판정하지 않습니다");
  });

  it("영어 화면은 영어 라벨과 규칙 문장을 쓴다", () => {
    const out = buildEvidenceBreakdown({
      anchorTitle: "Strike on Al Udeid air base kills 12",
      info: info(),
      en: true,
      articles: [
        article({ title: "Strike on Al Udeid air base kills 15", source: "Reuters", tier: 1 }),
        article({ title: "Al Udeid air base hit", source: "AP", tier: 1 }),
      ],
    });
    expect(out.rows[0]!.statusLabel).toBe("Differs");
    expect(out.rows[0]!.note).toContain("Numbers differ");
    expect(out.verdictLabel).toBe("Confirmed");
    expect(out.verdictRule).toContain("2+ independent outlets");
  });

  it("숫자 추출은 분류별로 읽는다", () => {
    const claims = extractNumberClaims("12 killed and 30 injured; 2 missiles fired");
    expect(claims).toEqual(
      expect.arrayContaining([
        { category: "killed", value: "12" },
        { category: "injured", value: "30" },
        { category: "missiles", value: "2" },
      ]),
    );
  });
});
