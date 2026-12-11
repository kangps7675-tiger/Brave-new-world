import { describe, expect, it } from "vitest";
import { LEADERS } from "@/data/leadership";
import type { PersonRecord } from "./attribution";
import { latestRecords, mergeHits, mergeRecords, parseNewsSearch, searchPlans, statementsOf, titleKey } from "./latestNews";

const putin = LEADERS.find((l) => l.id === "putin")!;

const item = (title: string, link: string, date: string, source = "Reuters") =>
  `<item><title>${title} - ${source}</title><link>${link}</link><pubDate>${date}</pubDate><source url="https://x">${source}</source></item>`;

const XML = `<rss><channel>
${item("Putin vows to take Donetsk", "https://n.example/1", "Tue, 09 Dec 2026 10:00:00 GMT")}
${item("Putin meets Xi in Beijing", "https://n.example/2", "Mon, 08 Dec 2026 10:00:00 GMT")}
${item("Ukraine hits depot, Putin&#39;s war machine strained", "https://n.example/3", "Wed, 10 Dec 2026 01:00:00 GMT")}
${item("Putin warns the West", "https://n.example/4", "Sat, 06 Dec 2026 10:00:00 GMT", "AP")}
${item("Putin says talks with Kyiv are possible", "https://n.example/5", "Fri, 05 Dec 2026 10:00:00 GMT")}
${item("Putin visits Tehran for talks with the president", "https://n.example/6", "Thu, 04 Dec 2026 10:00:00 GMT")}
</channel></rss>`;

const record = (title: string, at: string, extra: Partial<PersonRecord> = {}): PersonRecord => ({
  id: `r-${title}`,
  kind: "statement",
  at,
  source: "AP",
  title,
  url: `https://n.example/${encodeURIComponent(title)}`,
  ...extra,
});

describe("이름 검색 결과 읽기", () => {
  it("항목을 읽고 제목 끝의 매체명을 뗀다", () => {
    const hits = parseNewsSearch(XML);
    expect(hits).toHaveLength(6);
    expect(hits[0]!.title).toBe("Putin vows to take Donetsk");
    expect(hits[0]!.source).toBe("Reuters");
  });

  it("그 사람이 주어인 기사만 갈래별 최신순으로 모은다", () => {
    const r = latestRecords(parseNewsSearch(XML), putin, 2);
    // 12/10 기사는 푸틴이 목적어·소유격이라 가장 최신이어도 들어가지 못한다
    expect(r.statement.map((row) => row.title)).toEqual(["Putin vows to take Donetsk", "Putin warns the West"]);
    expect(r.activity.map((row) => row.title)).toEqual([
      "Putin meets Xi in Beijing",
      "Putin visits Tehran for talks with the president",
    ]);
  });

  it("갈래마다 기본 상한은 6건이다", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      item(`Putin says the same thing number ${i}`, `https://n.example/s${i}`, "Tue, 09 Dec 2026 10:00:00 GMT"),
    );
    const r = latestRecords(parseNewsSearch(`<rss><channel>${many.join("")}</channel></rss>`), putin);
    expect(r.statement).toHaveLength(6);
  });

  it("찾지 못한 갈래는 비워 둔다(지어내지 않는다)", () => {
    const r = latestRecords(
      parseNewsSearch(item("Weather in Moscow", "https://n.example/9", "Tue, 09 Dec 2026 10:00:00 GMT")),
      putin,
    );
    expect(r.statement).toEqual([]);
    expect(r.activity).toEqual([]);
  });

  it("구글 뉴스의 링크 목록 설명은 요약으로 쓰지 않는다", () => {
    const xml = `<rss><channel><item><title>Putin warns the West - Reuters</title><link>https://n.example/4</link><pubDate>Sat, 06 Dec 2026 10:00:00 GMT</pubDate><description>&lt;ol&gt;&lt;li&gt;&lt;a href="https://n.example/4"&gt;Putin warns the West&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font&gt;Reuters&lt;/font&gt;&lt;/li&gt;&lt;/ol&gt;</description></item></channel></rss>`;
    expect(parseNewsSearch(xml)[0]?.summary).toBeUndefined();
  });

  it("실제 발췌가 들어오면 요약으로 싣는다", () => {
    const xml = `<rss><channel><item><title>Putin warns the West - Reuters</title><link>https://n.example/4</link><pubDate>Sat, 06 Dec 2026 10:00:00 GMT</pubDate><description>Russian President Vladimir Putin warned the West on Saturday that missile deliveries would be met with a response.</description></item></channel></rss>`;
    expect(parseNewsSearch(xml)[0]?.summary).toContain("warned the West");
  });

  it("검색이 겹쳐 들어와도 같은 기사는 한 번만 센다", () => {
    const hits = parseNewsSearch(XML);
    expect(mergeHits([hits, hits])).toHaveLength(6);
  });
});

describe("검색 계획", () => {
  it("1차는 이름·말했다·했다·연설과 한국어, 2차는 1년 범위로 넓힌다", () => {
    const first = searchPlans(putin, 1);
    expect(first.length).toBeGreaterThanOrEqual(4);
    expect(first.some((p) => p.hl === "ko")).toBe(true);
    expect(first.filter((p) => p.hl === "ko").length).toBeGreaterThanOrEqual(2);
    expect(searchPlans(putin, 2).every((p) => p.q.includes("when:365d"))).toBe(true);
  });
});

describe("이름 검색과 속보 기록 합치기", () => {
  it("같은 기사는 한 번만 남기고 요약이 붙은 쪽을 쓴다", () => {
    const url = "https://n.example/dup";
    const fromSearch = record("Putin warns the West over missiles", "2026-12-09T10:00:00Z", { url });
    const fromFeed = record("Putin warns the West over missiles", "2026-12-09T10:00:00Z", { url, summary: "미사일 지원에 대응하겠다고 경고했다" });
    const merged = mergeRecords([fromSearch], [fromFeed]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.summary).toBe("미사일 지원에 대응하겠다고 경고했다");
  });

  it("합친 목록은 날짜 최신순으로 상한까지만 남긴다", () => {
    const merged = mergeRecords(
      [record("Putin says one", "2026-12-09T10:00:00Z"), record("Putin says two", "2026-12-07T10:00:00Z")],
      [record("Putin visits Tehran", "2026-12-08T10:00:00Z"), record("Putin meets Xi", "2026-12-01T10:00:00Z")],
      3,
    );
    expect(merged.map((row) => row.title)).toEqual([
      "Putin says one",
      "Putin visits Tehran",
      "Putin says two",
    ]);
  });

  it("제목 열쇠는 매체별로 붙는 말을 걷어 낸다", () => {
    expect(titleKey("Putin warns the West")).toBe(titleKey("[속보] Putin warns the West!"));
  });
});

describe("예전 응답 읽기", () => {
  it("목록이 없는 응답은 한 건으로 읽는다", () => {
    const one = record("Putin warns the West", "2026-12-06T10:00:00Z");
    expect(statementsOf({ state: "ok", statement: one, activity: null })).toEqual([one]);
    expect(statementsOf(null)).toEqual([]);
  });
});
