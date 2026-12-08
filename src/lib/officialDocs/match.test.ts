import { describe, expect, it } from "vitest";
import type { OfficialDocMeta } from "@/data/officialDocs";
import { MAX_ARTICLES, articlesForFlash, docsForFlash } from "@/lib/officialDocs/match";
import type { NewsStreamItem } from "@/lib/news/types";

const doc = (id: string, tags: string[], at = "2026-11-01"): OfficialDocMeta => ({
  id, issuerIds: ["us"], kind: "factsheet", weight: "unilateral", title: id, publishedAt: at,
  sourceUrl: "https://x.gov/" + id, fetchedAt: "2026-11-12", sha256: "a".repeat(64), language: "en", relatedTags: tags, terms: "t",
});

describe("속보에 붙는 근거 문서", () => {
  const AT = Date.parse("2026-11-12T00:00:00Z");
  it("희귀 지명이 겹칠 때만 붙이고 나라 이름만으로는 안 붙인다", () => {
    const docs = [doc("a", ["hormuz"]), doc("b", ["gaza"])];
    expect(docsForFlash("Tanker attacked near the Strait of Hormuz", docs, AT).map((d) => d.id)).toEqual(["a"]);
    expect(docsForFlash("United States announces new sanctions", docs, AT)).toEqual([]);
  });
  it("몇 해 전 문서는 지명 태그 하나로 붙지 않고, 같은 사안 유형까지 겹쳐야 붙는다", () => {
    const old = doc("old", ["hormuz"], "2019-05-01");
    expect(docsForFlash("Tanker attacked near the Strait of Hormuz", [old], AT)).toEqual([]);
    const onSubject = { ...doc("subject", ["hormuz"], "1982-12-10"), title: "Transit passage through straits" };
    expect(docsForFlash("Iran threatens to shut the Strait of Hormuz to shipping", [onSubject], AT).map((d) => d.id)).toEqual([
      "subject",
    ]);
  });
  it("keywords 구절이 글에 있으면 붙는다", () => {
    const d = { ...doc("start", []), keywords: ["new start"] };
    expect(docsForFlash("Russia and the New START treaty: what next", [d], AT).map((x) => x.id)).toEqual(["start"]);
    expect(docsForFlash("Unrelated story", [d], AT)).toEqual([]);
  });
  it("둘 이상이 낸 문서는 낸 당사자가 모두 글에 나올 때만 붙는다", () => {
    const joint = { ...doc("joint", []), issuerIds: ["us", "ru"] };
    expect(docsForFlash("Russia and the United States trade accusations", [joint], AT).map((x) => x.id)).toEqual(["joint"]);
    expect(docsForFlash("Russia strikes Kharkiv", [joint], AT)).toEqual([]);
  });
  it("최신 문서부터 최대 3건", () => {
    const docs = [1, 2, 3, 4].map((n) => doc(`d${n}`, ["gaza"], `2026-11-0${n}`));
    expect(docsForFlash("Strike in Gaza", docs, AT).map((d) => d.id)).toEqual(["d4", "d3", "d2"]);
  });
});

describe("속보에 붙는 관련 기사", () => {
  const now = Date.parse("2026-11-12T00:00:00Z");
  const row = (title: string, link: string, hoursAgo: number, trustTier: 1 | 2 | 3): NewsStreamItem =>
    ({ title, link, pubDate: new Date(now - hoursAgo * 3_600_000).toISOString(), source: "S", publisher: "Outlet", trustTier }) as NewsStreamItem;

  it("같은 사건·72시간 안만, 일반 매체를 먼저, 자기 주소는 뺀다", () => {
    const pool = [
      row("Iran says it seized a ship in the Strait of Hormuz", "https://a.com/1", 2, 3),
      row("Hormuz ship seizure condemned by allies", "https://b.com/2", 3, 1),
      row("Hormuz tanker story from last month", "https://c.com/3", 24 * 30, 1),
      row("Unrelated football news", "https://d.com/4", 1, 1),
      row("Hormuz own report", "https://own.com/5", 1, 1),
    ];
    const out = articlesForFlash("Tanker seized in Hormuz", now, pool, "https://own.com/5");
    expect(out.map((r) => r.url)).toEqual(["https://b.com/2", "https://a.com/1"]);
    expect(out[1].tier).toBe(3);
    expect(out[0].label).toBeNull();
  });
});

describe("속보에 붙는 관련 기사 — 넓힌 상한", () => {
  const now = Date.parse("2026-11-12T00:00:00Z");
  it("같은 사건 기사는 최대 12건까지 모은다(판정과 화면이 같은 목록을 쓴다)", () => {
    const pool = Array.from({ length: 20 }, (_, i) => ({
      title: `Hormuz tanker seizure report ${i}`,
      link: `https://a.com/${i}`,
      pubDate: new Date(now - (i + 1) * 600_000).toISOString(),
      source: "S",
      publisher: `Outlet ${i}`,
      trustTier: 1 as const,
    })) as NewsStreamItem[];
    const out = articlesForFlash("Tanker seized in Hormuz", now, pool);
    expect(out).toHaveLength(MAX_ARTICLES);
    expect(MAX_ARTICLES).toBe(12);
  });
});
