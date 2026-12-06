import { describe, expect, it } from "vitest";
import { linkEntry } from "@/data/koreaLinkMap";
import { buildDigest } from "@/lib/emailDigest";
import { EXPORT_CONTROL_CARD, cardEvidence } from "./koreaCard";
import { renderKoreaCardEmail, type EmailRef } from "./koreaCardEmail";

const resolve = (id: string): EmailRef | null => {
  const e = linkEntry(id);
  const s = e?.sources[0];
  if (!e || !s || e.confidence === "unverified") return null;
  return { confidence: e.confidence, sourceName: s.name, url: s.url, retrievedAt: s.retrievedAt };
};
const ev = cardEvidence(EXPORT_CONTROL_CARD, Date.parse("2026-12-06"));
const evidence = { total: ev.entries.length, verified: ev.verified, secondary: ev.secondary, oldestRetrievedAt: ev.oldestRetrievedAt };

describe("한국 시점 카드 메일", () => {
  const mail = renderKoreaCardEmail(EXPORT_CONTROL_CARD, resolve, evidence);

  it("모든 문장에 사실·판단·가정 표시가 있고, 판단에는 확신도, 사실에는 출처 링크가 달린다", () => {
    expect(mail.text).toContain("(사실)");
    expect(mail.text).toMatch(/\(판단 · 확신도 (높음|중간|낮음)\)/);
    expect(mail.text).toContain("(가정)");
    expect(mail.text).toMatch(/\[공식: https?:\/\//);
    expect(mail.text).toMatch(/\[보도: https?:\/\//);
    expect(mail.html).toContain("우리의 해석 · 검수 전");
  });

  it("근거 현황과 가장 오래된 확인일, 정책 비권고 문구로 끝난다", () => {
    expect(mail.text).toContain(`근거 ${evidence.total}건`);
    expect(mail.text).toContain(evidence.oldestRetrievedAt!);
    expect(mail.text.trim().endsWith("정책을 권하는 글이 아닙니다.")).toBe(true);
  });

  it("html에 넣는 글은 이스케이프된다", () => {
    const evil = { ...EXPORT_CONTROL_CARD, title: "<script>x</script>" };
    expect(renderKoreaCardEmail(evil, resolve, evidence).html).not.toContain("<script>");
  });
});

describe("다이제스트에 구역 덧붙이기", () => {
  const base = { incidents: [], quotes: [], unsubscribeUrl: "https://x.test/u?token=1" };
  it("구역만 있어서는 메일을 보내지 않는다", () => {
    expect(buildDigest({ ...base, sections: [{ text: "t", html: "<p>t</p>" }] }, "ko")).toBeNull();
  });
  it("사건이 있으면 구역이 해지 링크 앞에 붙는다", () => {
    const m = buildDigest(
      {
        ...base,
        incidents: [{ source: "UKMTO", title: "사건", place: "홍해" }],
        sections: [{ text: "SECTION-TEXT", html: "<p>SECTION-HTML</p>" }],
      },
      "ko",
    )!;
    expect(m.text.indexOf("SECTION-TEXT")).toBeGreaterThan(0);
    expect(m.text.indexOf("SECTION-TEXT")).toBeLessThan(m.text.indexOf("수신 해지"));
    expect(m.html).toContain("SECTION-HTML");
  });
});
