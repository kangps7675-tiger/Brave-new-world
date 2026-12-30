import { beforeEach, describe, expect, it, vi } from "vitest";

/** D1 읽기·쓰기 진단값 — 운영 「모으는 중」의 원인을 가른다(2026-12-23) */

const state = vi.hoisted(() => ({
  rows: [] as Array<{ payloadJson: string; fetchedAt: string }>,
  readError: null as null | Error,
  writeError: null as null | Error,
  itemBatches: [] as number[],
}));

vi.mock("@/db", () => ({
  dbBackend: () => "binding",
  getDb: async () => ({
    select: () => ({
      from: () => ({
        limit: async () => state.rows.map((r) => ({ cacheKey: "default:ko", fetchedAt: r.fetchedAt })),
        where: () => ({
          limit: async () => {
            if (state.readError) throw state.readError;
            return state.rows;
          },
        }),
      }),
    }),
    insert: () => ({
      values: (rows: unknown) => {
        if (Array.isArray(rows)) state.itemBatches.push(rows.length);
        return {
          onConflictDoUpdate: async () => {
            if (state.writeError) throw state.writeError;
          },
          onConflictDoNothing: async () => {
            if (state.writeError) throw state.writeError;
          },
        };
      },
    }),
    delete: () => ({ where: async () => undefined }),
  }),
}));

import {
  probeNewsSnapshots,
  d1RowsPerInsert,
  newsD1Diagnostics,
  noteNewsBuild,
  readNewsStreamFromD1,
  writeNewsStreamToD1,
} from "@/lib/news/d1NewsSnapshots";
import type { NewsStreamPayload } from "@/lib/news/types";

function payload(ageMs = 0): NewsStreamPayload {
  return {
    fetchedAt: new Date(Date.now() - ageMs).toISOString(),
    hero: null,
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: { total: 0, tier1: 0, tier2: 0, tier3: 0, economy: 0, theaters: {} as NewsStreamPayload["stats"]["theaters"] },
  };
}

beforeEach(() => {
  state.rows = [];
  state.readError = null;
  state.writeError = null;
  state.itemBatches = [];
});

describe("뉴스 D1 진단값", () => {
  it("사본이 없으면 no_row", async () => {
    await readNewsStreamFromD1("default:ko");
    expect(newsD1Diagnostics().lastRead?.result).toBe("no_row");
  });

  it("12시간 넘은 사본은 too_old와 그 시각", async () => {
    const old = payload(13 * 60 * 60_000);
    state.rows = [{ payloadJson: JSON.stringify(old), fetchedAt: old.fetchedAt }];
    await readNewsStreamFromD1("default:ko");
    expect(newsD1Diagnostics().lastRead?.result).toBe(`too_old:${old.fetchedAt}`);
  });

  it("읽기 오류는 문구를 남긴다", async () => {
    state.readError = new Error("D1_ERROR: network lost");
    await readNewsStreamFromD1("default:ko");
    expect(newsD1Diagnostics().lastRead?.result).toBe("error:D1_ERROR: network lost");
  });

  it("쓰기 실패는 단계와 크기를 남긴다", async () => {
    state.writeError = new Error("SQLITE_TOOBIG");
    const ok = await writeNewsStreamToD1({ cacheKey: "default:ko", lang: "ko", payload: payload() });
    expect(ok).toBe(false);
    const write = newsD1Diagnostics().lastWrite;
    expect(write?.result).toBe("error@snapshot:SQLITE_TOOBIG");
    expect(write?.bytes).toBeGreaterThan(50);
  });
});

describe("D1 묶음 값 100개 상한 (2026-12-23)", () => {
  it("17칸이면 한 번에 5줄", () => {
    expect(d1RowsPerInsert(17)).toBe(5);
    expect(d1RowsPerInsert(200)).toBe(1);
  });

  it("아이템은 한 문장에 묶는 값이 100개를 넘지 않게 나눠 넣는다", async () => {
    const p = payload();
    const item = {
      id: "x",
      title: "t",
      link: "https://example.com/a",
      source: "Reuters",
      pubDate: p.fetchedAt,
      theater: "global",
      trustTier: 1,
    } as unknown as NewsStreamPayload["verified"][number];
    p.verified = Array.from({ length: 23 }, (_, i) => ({ ...item, id: `x${i}` }));
    const ok = await writeNewsStreamToD1({ cacheKey: "default:ko", lang: "ko", payload: p });
    expect(ok).toBe(true);
    expect(state.itemBatches.reduce((a, b) => a + b, 0)).toBe(23);
    expect(Math.max(...state.itemBatches) * 17).toBeLessThanOrEqual(100);
  });

  it("키마다 쓰기 결과를 따로 남기고, 오류는 cause를 앞에 둔다", async () => {
    state.writeError = new Error("Failed query: insert into news_stream_snapshots ...", {
      cause: new Error("D1_ERROR: too many SQL variables"),
    });
    await writeNewsStreamToD1({ cacheKey: "default:ko", lang: "ko", payload: payload() });
    state.writeError = null;
    const fresh = payload();
    state.rows = [{ payloadJson: "{}", fetchedAt: fresh.fetchedAt }];
    await writeNewsStreamToD1({ cacheKey: "geo-trader:ko", lang: "ko", payload: fresh });
    const d = newsD1Diagnostics();
    expect(d.writes?.["default:ko"]?.result).toMatch(/^error@snapshot:D1_ERROR: too many SQL variables \| Failed query/);
    expect(d.writes?.["geo-trader:ko"]?.result).toBe("ok");
    expect(d.backend).toBe("binding");
  });

  it("점검용 조회는 판마다 시각과 붙은 경로만 낸다", async () => {
    state.rows = [{ payloadJson: "{\"secret\":1}", fetchedAt: "2026-12-23T06:15:46.000Z" }];
    const probe = await probeNewsSnapshots();
    expect(probe).toEqual({ backend: "binding", keys: { "default:ko": "2026-12-23T06:15:46.000Z" } });
  });

  it("쓴 뒤 다시 읽은 사본이 다르면 결과에 남긴다 (2026-12-23 12차 점검)", async () => {
    state.rows = [{ payloadJson: "{}", fetchedAt: "2026-12-22T19:25:00.000Z" }];
    const p = payload();
    await writeNewsStreamToD1({ cacheKey: "default:ko", lang: "ko", payload: p });
    expect(newsD1Diagnostics().writes?.["default:ko"]?.result).toBe("ok verify:stored=2026-12-22T19:25:00.000Z");
  });

  it("빌드 시작만 있고 끝이 없으면 finishedAt이 비어 있다", () => {
    noteNewsBuild("default:en", "start");
    expect(newsD1Diagnostics().builds?.["default:en"]?.finishedAt).toBeUndefined();
    noteNewsBuild("default:en", "ok");
    expect(newsD1Diagnostics().builds?.["default:en"]?.result).toBe("ok");
  });
});

describe("목록에 같은 기사가 두 번 있어도 쓰기가 깨지지 않는다 (2026-12-23)", () => {
  it("기본 키가 겹치는 줄은 한 번만 넣는다", async () => {
    const p = payload();
    const item = {
      id: "dup",
      title: "t",
      link: "https://example.com/a",
      source: "연합뉴스",
      pubDate: p.fetchedAt,
      theater: "korea",
      trustTier: 1,
    } as unknown as NewsStreamPayload["verified"][number];
    p.verified = [item, { ...item }, { ...item, id: "other" }];
    const ok = await writeNewsStreamToD1({ cacheKey: "default:ko", lang: "ko", payload: p });
    expect(ok).toBe(true);
    expect(state.itemBatches.reduce((a, b) => a + b, 0)).toBe(2);
  });
});
