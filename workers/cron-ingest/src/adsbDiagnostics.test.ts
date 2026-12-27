import { describe, expect, it } from "vitest";
import worker from "./index";
import type { IngestEnv } from "./env";
import {
  MAX_DIAGNOSTIC_ERROR_ITEMS,
  MAX_DIAGNOSTIC_TEXT_LEN,
  extractAdsbRunDiagnostics,
  normalizeIngestedAt,
  sanitizeDiagnosticText,
  sanitizeErrorMessage,
  summarizeAdsbByMode,
} from "./adsbDiagnostics";

describe("extractAdsbRunDiagnostics — 최근 ingest_runs.detail_json 에서 ADS-B 두 필드만", () => {
  it("adsbCount 와 adsbErrors 를 꺼낸다", () => {
    const detail = JSON.stringify({
      firmsErrors: ["secret-ish"],
      adsbCount: 1731,
      adsbErrors: ["adsb.lol 403 in 120ms", "opensky timeout"],
      aisCount: 4000,
    });
    expect(extractAdsbRunDiagnostics(detail)).toEqual({
      adsbLastCount: 1731,
      adsbLastErrors: ["adsb.lol 403 in 120ms", "opensky timeout"],
    });
  });

  it("이미 객체로 파싱된 detail 도 받는다", () => {
    expect(extractAdsbRunDiagnostics({ adsbCount: 0, adsbErrors: [] })).toEqual({
      adsbLastCount: 0,
      adsbLastErrors: [],
    });
  });

  it("비었거나 깨진 JSON 이면 지어내지 않고 null / [] 이다", () => {
    expect(extractAdsbRunDiagnostics(null)).toEqual({ adsbLastCount: null, adsbLastErrors: [] });
    expect(extractAdsbRunDiagnostics("")).toEqual({ adsbLastCount: null, adsbLastErrors: [] });
    expect(extractAdsbRunDiagnostics("{not json")).toEqual({ adsbLastCount: null, adsbLastErrors: [] });
    expect(extractAdsbRunDiagnostics("[]")).toEqual({ adsbLastCount: null, adsbLastErrors: [] });
    expect(extractAdsbRunDiagnostics(JSON.stringify({ aisCount: 3 }))).toEqual({
      adsbLastCount: null,
      adsbLastErrors: [],
    });
  });

  it("adsbErrors 안의 시크릿·토큰 모양을 지우고 개수·길이를 제한한다", () => {
    const key = "abcdef12msh0123456789abcdefp0123456789abcdefjsn0123456789abcdef";
    const detail = JSON.stringify({
      adsbCount: 12,
      adsbErrors: [
        `rapid ${key} rejected`,
        "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig",
        "GET https://api.example.com/v2?api_key=supersecret123&x=1 failed",
        ...Array.from({ length: 40 }, (_, i) => `err-${i} ${"x".repeat(400)}`),
      ],
    });
    const out = extractAdsbRunDiagnostics(detail);
    expect(out.adsbLastCount).toBe(12);
    expect(out.adsbLastErrors).toHaveLength(MAX_DIAGNOSTIC_ERROR_ITEMS);
    const joined = out.adsbLastErrors.join("\n");
    expect(joined).not.toContain(key);
    expect(joined).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(joined).not.toContain("supersecret123");
    expect(joined).toContain("Bearer ***");
    expect(out.adsbLastErrors[0]).toBe("rapid *** rejected");
    for (const line of out.adsbLastErrors) {
      expect(line.length).toBeLessThanOrEqual(MAX_DIAGNOSTIC_TEXT_LEN);
      expect(line).not.toContain("\n");
    }
  });

  it("문자열이 아닌 항목도 문자열로 바뀌어 들어간다", () => {
    const out = extractAdsbRunDiagnostics({ adsbCount: "88", adsbErrors: [{ code: 502 }, null, ""] });
    expect(out.adsbLastCount).toBe(88);
    expect(out.adsbLastErrors).toEqual(['{"code":502}']);
  });
});

describe("sanitizeErrorMessage — /adsb readError 용 한 줄 오류", () => {
  it("스택트레이스는 첫 줄만 남기고 길이를 자른다", () => {
    const error = new RangeError(`broken ${"y".repeat(500)}\n    at readAdsbAircraft (/workers/src/db.ts:500:11)\n    at async fetch`);
    const out = sanitizeErrorMessage(error);
    expect(out.startsWith("RangeError: broken")).toBe(true);
    expect(out).not.toContain("readAdsbAircraft");
    expect(out).not.toContain("\n");
    expect(out.length).toBeLessThanOrEqual(MAX_DIAGNOSTIC_TEXT_LEN);
  });

  it("Bearer·key=값을 지운다", () => {
    const out = sanitizeErrorMessage(new Error("D1_ERROR: upstream said Authorization: Bearer tok_live_1234567890abcdef &token=abc123"));
    expect(out).toContain("D1_ERROR");
    expect(out).not.toContain("tok_live_1234567890abcdef");
    expect(out).not.toContain("abc123");
    expect(out).toContain("Bearer ***");
    expect(out).toContain("token=***");
  });

  it("빈 값·문자열·일반 오류 모두 비지 않은 한 줄이 된다", () => {
    expect(sanitizeErrorMessage("plain failure")).toBe("plain failure");
    expect(sanitizeErrorMessage(new Error(""))).toBe("error");
    expect(sanitizeErrorMessage(undefined)).toBe("error");
    expect(sanitizeDiagnosticText("  a \n b  ")).toBe("a");
  });
});

describe("summarizeAdsbByMode — mode 별 건수·최신 시각", () => {
  it("GROUP BY 결과를 { mode, count, maxIngestedAt } 로 맞추고 mil · civ 순서를 지킨다", () => {
    expect(
      summarizeAdsbByMode([
        { mode: "civ", c: 16118, latest: "2026-12-26T13:57:10.000Z" },
        { mode: "mil", c: 1200, latest: "2026-12-26T13:57:18.000Z" },
      ]),
    ).toEqual([
      { mode: "mil", count: 1200, maxIngestedAt: "2026-12-26T13:57:18.000Z" },
      { mode: "civ", count: 16118, maxIngestedAt: "2026-12-26T13:57:10.000Z" },
    ]);
  });

  it("행이 없는 mode 도 0건으로 자리를 지킨다", () => {
    expect(summarizeAdsbByMode([{ mode: "mil", c: 7, latest: "2026-12-26T13:57:18.000Z" }])).toEqual([
      { mode: "mil", count: 7, maxIngestedAt: "2026-12-26T13:57:18.000Z" },
      { mode: "civ", count: 0, maxIngestedAt: null },
    ]);
  });

  it("예상 밖의 mode 값(대문자·오타)은 숨기지 않고 뒤에 붙인다", () => {
    const out = summarizeAdsbByMode([
      { mode: "MIL", c: 3, latest: "2026-12-26T13:57:18.000Z" },
      { mode: "mil", c: 1, latest: null },
    ]);
    expect(out.map((r) => r.mode)).toEqual(["mil", "civ", "MIL"]);
    expect(out[2]).toEqual({ mode: "MIL", count: 3, maxIngestedAt: "2026-12-26T13:57:18.000Z" });
  });

  it("null/빈 배열이면 mil · civ 0건이다", () => {
    expect(summarizeAdsbByMode([])).toEqual([
      { mode: "mil", count: 0, maxIngestedAt: null },
      { mode: "civ", count: 0, maxIngestedAt: null },
    ]);
    expect(summarizeAdsbByMode(null).map((r) => r.count)).toEqual([0, 0]);
  });

  it("normalizeIngestedAt 은 빈 값·비문자열을 null 로 둔다", () => {
    expect(normalizeIngestedAt(" 2026-12-26T13:57:18.000Z ")).toBe("2026-12-26T13:57:18.000Z");
    expect(normalizeIngestedAt("")).toBeNull();
    expect(normalizeIngestedAt(undefined)).toBeNull();
    expect(normalizeIngestedAt(123)).toBeNull();
  });
});

/** SQL 문자열로 응답을 갈라 주는 가짜 D1 */
type FakeReply = { first?: unknown; all?: unknown[] } | Error;

function fakeDb(reply: (sql: string, params: unknown[]) => FakeReply): D1Database {
  const prepare = (sql: string) => {
    let params: unknown[] = [];
    const statement = {
      bind(...next: unknown[]) {
        params = next;
        return statement;
      },
      async first<T>() {
        const out = reply(sql, params);
        if (out instanceof Error) throw out;
        return (out.first ?? null) as T | null;
      },
      async all<T>() {
        const out = reply(sql, params);
        if (out instanceof Error) throw out;
        return { results: (out.all ?? []) as T[], success: true, meta: {} };
      },
      async run() {
        const out = reply(sql, params);
        if (out instanceof Error) throw out;
        return { success: true, meta: { changes: 0 } };
      },
    };
    return statement;
  };
  return { prepare } as unknown as D1Database;
}

const ctx = {
  waitUntil() {},
  passThroughOnException() {},
} as unknown as ExecutionContext;

function envWith(db: D1Database): IngestEnv {
  return { DB: db } as unknown as IngestEnv;
}

function latestDb(options: { failMode?: Error; failDetail?: Error; detailJson?: string | null } = {}) {
  return fakeDb((sql) => {
    if (sql.includes("FROM firms_fires")) return { first: { c: 581 } };
    if (sql.includes("FROM gdelt_points")) return { first: { c: 38 } };
    if (sql.includes("FROM telegram_alerts")) return { first: { c: 2756 } };
    if (sql.includes("FROM ais_vessels")) return { first: { c: 4052 } };
    if (sql.includes("SELECT COUNT(*) AS c FROM adsb_aircraft")) return { first: { c: 17318 } };
    if (sql.includes("SELECT MAX(ingested_at) AS latest FROM adsb_aircraft")) {
      return { first: { latest: "2026-12-26T13:57:18.000Z" } };
    }
    if (sql.includes("GROUP BY mode")) {
      if (options.failMode) return options.failMode;
      return {
        all: [
          { mode: "mil", c: 1200, latest: "2026-12-26T13:57:18.000Z" },
          { mode: "civ", c: 16118, latest: "2026-12-26T13:57:10.000Z" },
        ],
      };
    }
    if (sql.includes("SELECT detail_json FROM ingest_runs")) {
      if (options.failDetail) return options.failDetail;
      const detailJson =
        options.detailJson !== undefined
          ? options.detailJson
          : JSON.stringify({ adsbCount: 1731, adsbErrors: ["adsb.lol 403 in 120ms"] });
      return { first: { detail_json: detailJson } };
    }
    if (sql.includes("FROM ingest_runs ORDER BY id DESC")) {
      return {
        first: {
          started_at: "2026-12-26T13:50:35.000Z",
          finished_at: "2026-12-26T13:57:18.000Z",
          firms_count: 581,
          gdelt_count: 38,
          ok: 1,
          error: null,
        },
      };
    }
    if (sql.includes("FROM news_stream_snapshots")) return { first: { c: 6 } };
    if (sql.includes("FROM news_stream_items")) return { first: { c: 620 } };
    return new Error(`unexpected sql: ${sql}`);
  });
}

describe("GET /latest — ADS-B 진단 필드", () => {
  it("기존 필드를 그대로 두고 진단 필드를 더한다", async () => {
    const res = await worker.fetch(new Request("https://worker.test/latest"), envWith(latestDb()), ctx);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      firmsRows: 581,
      gdeltRows: 38,
      telegramRows: 2756,
      aisRows: 4052,
      adsbRows: 17318,
      newsSnapshots: 6,
      newsItems: 620,
      adsbMaxIngestedAt: "2026-12-26T13:57:18.000Z",
      adsbByMode: [
        { mode: "mil", count: 1200, maxIngestedAt: "2026-12-26T13:57:18.000Z" },
        { mode: "civ", count: 16118, maxIngestedAt: "2026-12-26T13:57:10.000Z" },
      ],
      adsbLastCount: 1731,
      adsbLastErrors: ["adsb.lol 403 in 120ms"],
      adsbDiagError: null,
    });
    // detail_json 전체(다른 errors 필드 포함)는 응답에 새지 않는다
    expect(body).not.toHaveProperty("detail_json");
    expect(body.lastRun).toEqual({
      started_at: "2026-12-26T13:50:35.000Z",
      finished_at: "2026-12-26T13:57:18.000Z",
      firms_count: 581,
      gdelt_count: 38,
      ok: 1,
      error: null,
    });
  });

  it("detail_json 이 없거나 이상해도 /latest 는 200 이고 adsbLastCount 는 null 이다", async () => {
    const res = await worker.fetch(
      new Request("https://worker.test/latest"),
      envWith(latestDb({ detailJson: "{broken" })),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.adsbLastCount).toBeNull();
    expect(body.adsbLastErrors).toEqual([]);
    expect(body.adsbDiagError).toBeNull();
  });

  it("진단 조회가 실패해도 /latest 는 살아 있고 adsbDiagError 에 짧은 오류를 남긴다", async () => {
    const res = await worker.fetch(
      new Request("https://worker.test/latest"),
      envWith(latestDb({ failDetail: new Error("D1_ERROR: no such column: detail_json") })),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.adsbDiagError).toBe("D1_ERROR: no such column: detail_json");
    expect(body.adsbRows).toBe(17318);
    // mode 조회는 성공했으므로 그 값은 남는다
    expect(body.adsbByMode).toEqual([
      { mode: "mil", count: 1200, maxIngestedAt: "2026-12-26T13:57:18.000Z" },
      { mode: "civ", count: 16118, maxIngestedAt: "2026-12-26T13:57:10.000Z" },
    ]);
  });
});

describe("GET /adsb — readError 필드", () => {
  it("정상이면 기존 계약 그대로 readError 는 null 이다", async () => {
    const db = fakeDb((sql) => {
      if (sql.includes("FROM adsb_aircraft") && sql.includes("WHERE mode = ?")) {
        return {
          all: [
            { hex: "ae1234", callsign: "RCH01", lat: 38.1, lng: 127.2, payload_json: '{"hex":"ae1234","mode":"mil"}' },
            { hex: "ae5678", callsign: "RCH02", lat: 39.1, lng: 128.2, payload_json: "not-json" },
          ],
        };
      }
      return new Error(`unexpected sql: ${sql}`);
    });
    const res = await worker.fetch(new Request("https://worker.test/adsb?mode=mil&maxAge=1440&max=5"), envWith(db), ctx);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.source).toBe("d1-cron");
    expect(body.mode).toBe("mil");
    expect(body.count).toBe(2);
    expect(body.readError).toBeNull();
    expect((body.aircraft as Array<Record<string, unknown>>)[0]).toEqual({ hex: "ae1234", mode: "mil" });
    expect((body.aircraft as Array<Record<string, unknown>>)[1]).toMatchObject({ hex: "ae5678", callsign: "RCH02" });
  });

  it("읽기가 던지면 빈 목록 + 짧은 readError 를 돌려준다(시크릿·스택 없음)", async () => {
    const db = fakeDb((sql) => {
      if (sql.includes("FROM adsb_aircraft")) {
        return new Error(
          "D1_ERROR: auth failed Authorization: Bearer tok_live_1234567890abcdef\n    at readAdsbAircraft (db.ts:500:11)",
        );
      }
      return new Error(`unexpected sql: ${sql}`);
    });
    const res = await worker.fetch(new Request("https://worker.test/adsb?mode=civ&maxAge=1440&max=5"), envWith(db), ctx);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ source: "d1-cron", mode: "civ", count: 0, aircraft: [] });
    const readError = body.readError as string;
    expect(readError).toContain("D1_ERROR");
    expect(readError).not.toContain("tok_live_1234567890abcdef");
    expect(readError).not.toContain("readAdsbAircraft");
    expect(readError).not.toContain("\n");
  });
});

describe("GET /adsb — 빈 bbox 파라미터가 (0,0) 한 점으로 오판되지 않는다", () => {
  const row = {
    hex: "ae1234",
    callsign: "RCH01",
    lat: 38.1,
    lng: 127.2,
    payload_json: '{"hex":"ae1234","mode":"mil"}',
  };

  function recordingDb() {
    const calls: Array<{ sql: string; params: unknown[] }> = [];
    const db = fakeDb((sql, params) => {
      calls.push({ sql, params });
      if (sql.includes("FROM adsb_aircraft")) return { all: [row] };
      return new Error(`unexpected sql: ${sql}`);
    });
    return { db, calls };
  }

  it("west/south/east/north 를 안 보내면 bbox 없이 전역으로 조회해 실제 행을 돌려준다", async () => {
    const { db, calls } = recordingDb();
    const res = await worker.fetch(new Request("https://worker.test/adsb?mode=mil"), envWith(db), ctx);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.count).toBe(1);
    expect(body.readError).toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toContain("FROM adsb_aircraft");
    expect(calls[0].sql).not.toContain("lat >= ?");
    expect(calls[0].sql).toContain("WHERE mode = ? AND ingested_at >= ?");
    // mode · cutoff · limit 세 값만 바인딩된다 (bbox 4값이 끼어들지 않는다)
    expect(calls[0].params).toHaveLength(3);
  });

  it("west=&south=&east=&north= 빈 문자열이어도 전역으로 조회한다", async () => {
    const { db, calls } = recordingDb();
    const res = await worker.fetch(
      new Request("https://worker.test/adsb?mode=mil&west=&south=&east=&north="),
      envWith(db),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.count).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].sql).not.toContain("lat >= ?");
    expect(calls[0].params).toHaveLength(3);
  });

  it("명시적 west=0&south=0&east=0&north=0 은 의도한 bbox 로 그대로 조회한다", async () => {
    const { db, calls } = recordingDb();
    const res = await worker.fetch(
      new Request("https://worker.test/adsb?mode=mil&west=0&south=0&east=0&north=0"),
      envWith(db),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toContain("lat >= ? AND lat <= ? AND lng >= ? AND lng <= ?");
    // [mode, cutoff, south, north, west, east, limit]
    expect(calls[0].params).toHaveLength(7);
    expect(calls[0].params.slice(2)).toEqual([0, 0, 0, 0, 400]);
  });

  it("maxAge 가 빈 값이면 모드 기본값(군용 15분)으로 컷오프를 잡는다", async () => {
    const { db, calls } = recordingDb();
    const before = Date.now();
    const res = await worker.fetch(new Request("https://worker.test/adsb?mode=mil&maxAge="), envWith(db), ctx);
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
    const cutoff = Date.parse(String(calls[0].params[1]));
    const expected = before - 15 * 60 * 1000;
    expect(Math.abs(cutoff - expected)).toBeLessThan(5_000);
  });
});
