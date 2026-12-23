import { beforeEach, describe, expect, it, vi } from "vitest";

/** D1 읽기·쓰기 진단값 — 운영 「모으는 중」의 원인을 가른다(2026-12-23) */

const state = vi.hoisted(() => ({
  rows: [] as Array<{ payloadJson: string; fetchedAt: string }>,
  readError: null as null | Error,
  writeError: null as null | Error,
}));

vi.mock("@/db", () => ({
  getDb: async () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            if (state.readError) throw state.readError;
            return state.rows;
          },
        }),
      }),
    }),
    insert: () => ({
      values: () => ({
        onConflictDoUpdate: async () => {
          if (state.writeError) throw state.writeError;
        },
      }),
    }),
    delete: () => ({ where: async () => undefined }),
  }),
}));

import { newsD1Diagnostics, readNewsStreamFromD1, writeNewsStreamToD1 } from "@/lib/news/d1NewsSnapshots";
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
});

describe("뉴스 D1 진단값", () => {
  it("사본이 없으면 no_row", async () => {
    await readNewsStreamFromD1("default:ko");
    expect(newsD1Diagnostics().lastRead?.result).toBe("no_row");
  });

  it("2시간 넘은 사본은 too_old와 그 시각", async () => {
    const old = payload(3 * 60 * 60_000);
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
