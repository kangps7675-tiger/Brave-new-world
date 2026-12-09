import { describe, expect, it } from "vitest";
import { LEADERS } from "@/data/leadership";
import { latestRecords, mergeHits, parseNewsSearch, searchPlans } from "./latestNews";

const putin = LEADERS.find((l) => l.id === "putin")!;

const item = (title: string, link: string, date: string, source = "Reuters") =>
  `<item><title>${title} - ${source}</title><link>${link}</link><pubDate>${date}</pubDate><source url="https://x">${source}</source></item>`;

const XML = `<rss><channel>
${item("Putin vows to take Donetsk", "https://n.example/1", "Tue, 09 Dec 2026 10:00:00 GMT")}
${item("Putin meets Xi in Beijing", "https://n.example/2", "Mon, 08 Dec 2026 10:00:00 GMT")}
${item("Ukraine hits depot, Putin&#39;s war machine strained", "https://n.example/3", "Wed, 10 Dec 2026 01:00:00 GMT")}
${item("Putin warns the West", "https://n.example/4", "Sat, 06 Dec 2026 10:00:00 GMT", "AP")}
</channel></rss>`;

describe("이름 검색 결과 읽기", () => {
  it("항목을 읽고 제목 끝의 매체명을 뗀다", () => {
    const hits = parseNewsSearch(XML);
    expect(hits).toHaveLength(4);
    expect(hits[0]!.title).toBe("Putin vows to take Donetsk");
    expect(hits[0]!.source).toBe("Reuters");
  });

  it("그 사람이 주어인 기사만 갈래별로 가장 최근 것을 고른다", () => {
    const r = latestRecords(parseNewsSearch(XML), putin, 1);
    // 12/10 기사는 푸틴이 목적어·소유격이라 가장 최신이어도 들어가지 못한다
    expect(r.statement[0]!.title).toBe("Putin vows to take Donetsk");
    expect(r.activity[0]!.title).toBe("Putin meets Xi in Beijing");
  });

  it("찾지 못한 갈래는 비워 둔다(지어내지 않는다)", () => {
    const r = latestRecords(parseNewsSearch(item("Weather in Moscow", "https://n.example/9", "Tue, 09 Dec 2026 10:00:00 GMT")), putin, 1);
    expect(r.statement).toEqual([]);
    expect(r.activity).toEqual([]);
  });

  it("검색이 겹쳐 들어와도 같은 기사는 한 번만 센다", () => {
    const hits = parseNewsSearch(XML);
    expect(mergeHits([hits, hits])).toHaveLength(4);
  });
});

describe("검색 계획", () => {
  it("1차는 이름·말했다·했다·한국어, 2차는 1년 범위로 넓힌다", () => {
    expect(searchPlans(putin, 1).length).toBeGreaterThanOrEqual(4);
    expect(searchPlans(putin, 1).some((p) => p.hl === "ko")).toBe(true);
    expect(searchPlans(putin, 2).every((p) => p.q.includes("when:365d"))).toBe(true);
  });
});
