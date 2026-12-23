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

import { pickArticlePhotos, pickDocPhotos } from "./koreaCardPhotos";

describe("카드 사진", () => {
  const now = Date.parse("2026-12-06T01:00:00Z");
  const row = (title: string, img: string | undefined, pub = "2026-12-05T10:00:00Z", link = `https://n.test/${title.length}${img}`) => ({
    title, link, source: "매체", pubDate: pub, imageUrl: img,
  });

  it("주제에 맞는 최근 기사의 사진만, 같은 사진은 한 번만 고른다", () => {
    const out = pickArticlePhotos(
      [
        row("반도체 수출통제 강화", "https://i.test/1.jpg"),
        row("반도체 수출통제 후속", "https://i.test/1.jpg"),
        row("반도체 수출통제 사진 없음", undefined),
        row("프로야구 결과", "https://i.test/2.jpg"),
        row("반도체 수출통제 오래된 기사", "https://i.test/3.jpg", "2026-11-01T00:00:00Z"),
        row("반도체 수출통제 http 사진", "http://i.test/4.jpg"),
      ],
      EXPORT_CONTROL_CARD.topic,
      now,
    );
    expect(out.map((p) => p.imageUrl)).toEqual(["https://i.test/1.jpg"]);
    expect(out[0]!.caption).toContain("매체");
  });

  it("원문 사진은 찍어 둔(웹페이지로 된) 문서만, 우리 주소로 만든다", () => {
    const out = pickDocPhotos(
      [
        { id: "a1", title: "Export controls fact sheet", url: "https://gov.test/a1", fileAvailable: true, fileRendered: true },
        { id: "a2", title: "Export controls PDF", url: "https://gov.test/a2", fileAvailable: true, fileRendered: false },
        { id: "a3", title: "Export controls other country", url: "https://gov.test/a3", fileAvailable: false, fileRendered: true },
      ],
      EXPORT_CONTROL_CARD.topic,
      "https://site.test/",
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.imageUrl).toBe("https://site.test/api/official-docs/image/a1");
  });

  it("메일에는 사진 칸이 출처 캡션·링크와 함께 들어가고, 사진이 없으면 칸이 없다", () => {
    const withPhotos = renderKoreaCardEmail(EXPORT_CONTROL_CARD, resolve, evidence, {
      articles: [{ imageUrl: "https://i.test/1.jpg", href: "https://n.test/a", caption: "매체: 제목" }],
      docs: [{ imageUrl: "https://site.test/api/official-docs/image/a1", href: "https://gov.test/a1", caption: "문서" }],
    });
    expect(withPhotos.html).toContain('src="https://i.test/1.jpg"');
    expect(withPhotos.html).toContain("관련 기사 사진");
    expect(withPhotos.html).toContain("공식 문서 원문(첫 화면)");
    const none = renderKoreaCardEmail(EXPORT_CONTROL_CARD, resolve, evidence);
    expect(none.html).not.toContain("<img");
  });
});
