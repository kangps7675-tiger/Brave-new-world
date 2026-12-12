import { describe, expect, it } from "vitest";
import type { DispatchDb } from "./dailyBriefingDispatch";
import { d1DeepDraftStore, deepDraftKeyOf, memoryDeepDraftStore, parseStoredNarrative } from "./deepReportDraftCache";
import type { DeepNarrative } from "./deepReportNarrative";

/**
 * 같은 날·분야·언어의 원고를 한 번만 쓰게 하는 저장소.
 * 표가 없거나 D1이 실패해도 발송은 그대로 가야 하고, 남의 모양이 섞인 JSON은 쓰지 않아야 한다.
 */

const narrative = (summary = "정리한 요약입니다."): DeepNarrative => ({
  notice: "이 보고서는 보도 2건으로 썼습니다.",
  summaryHeading: "한 문단 요약",
  summary,
  sections: Array.from({ length: 6 }, (_, i) => ({
    n: String(i + 1),
    heading: `${i + 1}. 절`,
    paragraphs: [`${i + 1}번 절 문단입니다.`],
  })),
  sourcesHeading: "출처",
  sources: [{ n: 1, org: "Reuters", title: "제목", date: "2026-12-10", url: "https://news.test/1", note: "제목·요약만 확인" }],
  researchOrgs: 0,
  researchQuotes: 0,
});

/** D1 흉내 — (날짜, 분야, 언어) 키 하나에 JSON 한 줄 */
function fakeDb(options: { failRead?: boolean; failWrite?: boolean } = {}) {
  const rows = new Map<string, { narrative_json: string; source: string; model: string | null; created_at: string }>();
  const writes: string[] = [];
  const db = {
    prepare(sql: string) {
      let params: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          params = args;
          return stmt;
        },
        async first<T>() {
          if (options.failRead) throw new Error("no such table: deep_report_drafts");
          const key = `${params[0]}|${params[1]}|${params[2]}`;
          return (rows.get(key) ?? null) as T | null;
        },
        async all<T>() {
          return { results: [...rows.values()] as T[] };
        },
        async run() {
          if (options.failWrite) throw new Error("no such table: deep_report_drafts");
          if (/INSERT INTO deep_report_drafts/.test(sql)) {
            const key = `${params[0]}|${params[1]}|${params[2]}`;
            writes.push(key);
            if (!rows.has(key)) {
              rows.set(key, {
                narrative_json: String(params[3]),
                source: String(params[4] ?? "ai"),
                model: params[5] === null ? null : String(params[5]),
                created_at: String(params[6]),
              });
            }
          }
          return { meta: { changes: 1 } };
        },
      };
      return stmt;
    },
  } as unknown as DispatchDb;
  return { db, rows, writes };
}

describe("원고 저장소 — D1", () => {
  it("날짜 키는 한국시간으로 만든다 — 크론 시각(22:30 UTC)은 이미 다음 날이다", () => {
    const key = deepDraftKeyOf(Date.parse("2026-12-10T22:30:00Z"), "nuclear", "ko");
    expect(key).toEqual({ dateKey: "2026-12-11", category: "nuclear", lang: "ko" });
  });

  it("쓴 원고를 그대로 다시 읽고, 같은 키는 덮어쓰지 않는다", async () => {
    const { db, rows, writes } = fakeDb();
    const store = d1DeepDraftStore(db);
    const key = deepDraftKeyOf(Date.parse("2026-12-10T12:00:00Z"), "nuclear", "ko");
    expect(await store.get(key)).toBeNull();
    await store.put(key, narrative("첫 원고"), { source: "ai" });
    await store.put(key, narrative("두 번째 원고"), { source: "ai" });
    expect(writes).toHaveLength(2);
    expect(rows.size).toBe(1);
    const back = await store.get(key);
    expect(back?.summary).toBe("첫 원고");
    expect(back?.sections).toHaveLength(6);
    // 언어가 다르면 다른 원고다
    await store.put({ ...key, lang: "en" }, narrative("English draft"));
    expect(rows.size).toBe(2);
  });

  it("표가 없어도 발송을 막지 않는다 — 읽기는 null, 쓰기는 조용히 넘어간다", async () => {
    const { db } = fakeDb({ failRead: true, failWrite: true });
    const logs: string[] = [];
    const store = d1DeepDraftStore(db, (message) => logs.push(message));
    const key = deepDraftKeyOf(Date.now(), "nuclear", "ko");
    expect(await store.get(key)).toBeNull();
    await expect(store.put(key, narrative())).resolves.toBeUndefined();
    expect(logs.length).toBe(2);
    expect(logs[0]).toContain("draft cache read skipped");
  });

  it("모양이 어긋난 JSON은 쓰지 않는다 — 남의 데이터가 메일에 실리지 않게", () => {
    expect(parseStoredNarrative(JSON.stringify(narrative()))).not.toBeNull();
    expect(parseStoredNarrative("not json")).toBeNull();
    const five = { ...narrative(), sections: narrative().sections.slice(0, 5) };
    expect(parseStoredNarrative(JSON.stringify(five))).toBeNull();
    const badUrl = { ...narrative(), sources: [{ ...narrative().sources[0]!, url: "javascript:alert(1)" }] };
    expect(parseStoredNarrative(JSON.stringify(badUrl))).toBeNull();
    const emptySummary = { ...narrative(), summary: "" };
    expect(parseStoredNarrative(JSON.stringify(emptySummary))).toBeNull();
  });
});

describe("원고 저장소 — 메모리", () => {
  it("같은 키는 처음 쓴 원고를 지킨다", async () => {
    const store = memoryDeepDraftStore();
    const key = { dateKey: "2026-12-11", category: "nuclear", lang: "ko" as const };
    await store.put(key, narrative("첫 원고"));
    await store.put(key, narrative("두 번째 원고"));
    expect((await store.get(key))?.summary).toBe("첫 원고");
    expect(store.keys()).toEqual(["2026-12-11|nuclear|ko"]);
  });
});
