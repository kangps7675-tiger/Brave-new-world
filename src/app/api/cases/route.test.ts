import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "@/db/schema";
import type { AppDb } from "@/db/client";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return { ...actual, getDb: mocks.getDb };
});

type SeedCase = {
  id: string;
  title: string | null;
  eventType?: string;
  verdict?: string;
  rev?: number;
  isPublic?: number;
  createdAt?: string;
  updatedAt?: string;
  snapshotJson?: string;
};

/** 케이스 테이블만 만든 메모리 SQLite를 drizzle(sqlite-proxy)로 감싼다. */
function makeDb(seeds: SeedCase[] = []) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE cases (
      id text PRIMARY KEY NOT NULL,
      title text,
      event_type text NOT NULL,
      verdict text NOT NULL,
      rev integer DEFAULT 1 NOT NULL,
      snapshot_json text NOT NULL,
      is_public integer DEFAULT 0 NOT NULL,
      created_at text NOT NULL,
      updated_at text NOT NULL
    )
  `);
  const insert = sqlite.prepare(
    `INSERT INTO cases (id, title, event_type, verdict, rev, snapshot_json, is_public, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const s of seeds) {
    insert.run(
      s.id,
      s.title,
      s.eventType ?? "strike",
      s.verdict ?? "unconfirmed",
      s.rev ?? 1,
      s.snapshotJson ?? JSON.stringify({ id: s.id, secretBody: "본문" }),
      s.isPublic ?? 0,
      s.createdAt ?? "2026-12-01T00:00:00.000Z",
      s.updatedAt ?? "2026-12-18T00:00:00.000Z",
    );
  }
  const db = drizzle(
    async (sql, params, method) => {
      const stmt = sqlite.prepare(sql);
      if (method === "run") {
        stmt.run(...(params as (string | number | null)[]));
        return { rows: [] };
      }
      const rows = stmt.all(...(params as (string | number | null)[])) as Record<string, unknown>[];
      const arrays = rows.map((row) => Object.values(row));
      if (method === "get") return { rows: arrays[0] ?? [] };
      return { rows: arrays };
    },
    { schema },
  );
  return db as unknown as AppDb;
}

const SECRET = "editor-secret-for-test";

function getRequest(path = "/api/cases", headers: Record<string, string> = {}) {
  return new Request(`http://localhost${path}`, { headers });
}

function authHeaders(token = SECRET) {
  return { authorization: `Bearer ${token}` };
}

beforeEach(() => {
  mocks.getDb.mockReset();
  process.env.CASE_EDITOR_SECRET = SECRET;
});

afterEach(() => {
  delete process.env.CASE_EDITOR_SECRET;
  vi.restoreAllMocks();
});

describe("GET /api/cases 편집자 인증", () => {
  it("토큰이 없으면 401이고 DB를 읽지 않는다", async () => {
    mocks.getDb.mockResolvedValue(makeDb());
    const { GET } = await import("./route");
    const res = await GET(getRequest());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("틀린 토큰이면 401", async () => {
    mocks.getDb.mockResolvedValue(makeDb());
    const { GET } = await import("./route");
    const res = await GET(getRequest("/api/cases", authHeaders("wrong")));
    expect(res.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("쿼리 파라미터의 비밀 키는 받지 않는다", async () => {
    mocks.getDb.mockResolvedValue(makeDb());
    const { GET } = await import("./route");
    const res = await GET(getRequest(`/api/cases?secret=${SECRET}`));
    expect(res.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("비밀 키가 설정돼 있지 않으면 401 (개발·테스트 환경에서도 fail-closed)", async () => {
    delete process.env.CASE_EDITOR_SECRET;
    mocks.getDb.mockResolvedValue(makeDb());
    const { GET } = await import("./route");
    const res = await GET(getRequest("/api/cases", authHeaders("anything")));
    expect(res.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("비밀 키가 공백뿐이어도 401", async () => {
    process.env.CASE_EDITOR_SECRET = "   ";
    mocks.getDb.mockResolvedValue(makeDb());
    const { GET } = await import("./route");
    const res = await GET(getRequest("/api/cases", authHeaders("   ")));
    expect(res.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("인증 전에는 DB 오류가 나도 401을 먼저 돌려준다", async () => {
    const { GET } = await import("./route");
    const res = await GET(getRequest());
    expect(res.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});

describe("GET /api/cases 편집자 목록", () => {
  const seeds: SeedCase[] = [
    {
      id: "case_public01",
      title: "공개된 사건",
      verdict: "confirmed",
      isPublic: 1,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-18T01:00:00.000Z",
    },
    {
      id: "case_private1",
      title: "비공개 사건",
      verdict: "partial",
      rev: 3,
      isPublic: 0,
      createdAt: "2026-12-02T00:00:00.000Z",
      updatedAt: "2026-12-18T03:00:00.000Z",
    },
    {
      id: "case_public02",
      title: null,
      verdict: "unconfirmed",
      isPublic: 1,
      createdAt: "2026-12-03T00:00:00.000Z",
      updatedAt: "2026-12-18T02:00:00.000Z",
    },
  ];

  it("공개·비공개 사건을 모두 최신순으로 돌려주고 isPublic을 불리언으로 적는다", async () => {
    mocks.getDb.mockResolvedValue(makeDb(seeds));
    const { GET } = await import("./route");
    const res = await GET(getRequest("/api/cases", authHeaders()));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = (await res.json()) as {
      items: Array<Record<string, unknown>>;
      total: number;
      fetchedAt: string;
    };
    expect(body.total).toBe(3);
    expect(body.items.map((i) => i.id)).toEqual([
      "case_private1",
      "case_public02",
      "case_public01",
    ]);
    expect(body.items[0]).toMatchObject({
      id: "case_private1",
      title: "비공개 사건",
      verdict: "partial",
      isPublic: false,
      rev: 3,
      createdAt: "2026-12-02T00:00:00.000Z",
      updatedAt: "2026-12-18T03:00:00.000Z",
    });
    expect(body.items[1].title).toBeNull();
    expect(body.items[2].isPublic).toBe(true);
    expect(body.items[2].verdict).toBe("confirmed");
    expect(Number.isNaN(Date.parse(body.fetchedAt))).toBe(false);
    for (const item of body.items) {
      expect(item).not.toHaveProperty("snapshotJson");
      expect(item).not.toHaveProperty("secretBody");
    }
  });

  it("limit과 offset으로 나눠 읽되 total은 전체 건수를 유지한다", async () => {
    mocks.getDb.mockResolvedValue(makeDb(seeds));
    const { GET } = await import("./route");
    const res = await GET(getRequest("/api/cases?limit=1&offset=1", authHeaders()));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: Array<{ id: string }>; total: number };
    expect(body.total).toBe(3);
    expect(body.items.map((i) => i.id)).toEqual(["case_public02"]);
  });

  it("limit이 상한(200)을 넘으면 200건까지만 준다", async () => {
    const many: SeedCase[] = Array.from({ length: 205 }, (_, i) => ({
      id: `case_bulk${String(i).padStart(3, "0")}`,
      title: `사건 ${i}`,
      isPublic: i % 2,
      updatedAt: `2026-12-18T00:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}.000Z`,
    }));
    mocks.getDb.mockResolvedValue(makeDb(many));
    const { GET } = await import("./route");
    const res = await GET(getRequest("/api/cases?limit=999", authHeaders()));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: unknown[]; total: number };
    expect(body.total).toBe(205);
    expect(body.items).toHaveLength(200);
  });

  it("limit을 안 주면 기본 100건까지만 준다", async () => {
    const many: SeedCase[] = Array.from({ length: 105 }, (_, i) => ({
      id: `case_def${String(i).padStart(3, "0")}`,
      title: `기본 ${i}`,
      updatedAt: `2026-12-18T00:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}.000Z`,
    }));
    mocks.getDb.mockResolvedValue(makeDb(many));
    const { GET } = await import("./route");
    const res = await GET(getRequest("/api/cases", authHeaders()));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: unknown[]; total: number };
    expect(body.total).toBe(105);
    expect(body.items).toHaveLength(100);
  });

  it("limit·offset이 숫자가 아니면 기본값으로 돌아간다", async () => {
    mocks.getDb.mockResolvedValue(makeDb(seeds));
    const { GET } = await import("./route");
    const res = await GET(getRequest("/api/cases?limit=abc&offset=-5", authHeaders()));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: unknown[]; total: number };
    expect(body.items).toHaveLength(3);
    expect(body.total).toBe(3);
  });

  it("DB 조회가 실패하면 500을 돌려주고 no-store를 붙인다", async () => {
    mocks.getDb.mockRejectedValue(new Error("D1 down"));
    const { GET } = await import("./route");
    const res = await GET(getRequest("/api/cases", authHeaders()));
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toEqual({ error: "D1 down" });
  });
});

describe("기존 사건 API 회귀", () => {
  it("POST /api/cases는 토큰이 없으면 여전히 401이다", async () => {
    mocks.getDb.mockResolvedValue(makeDb());
    const { POST } = await import("./route");
    const res = await POST(
      new Request("http://localhost/api/cases", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(res.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("GET /api/cases/public은 공개 사건만 그대로 돌려준다", async () => {
    mocks.getDb.mockResolvedValue(makeDb(seedPublicMix()));
    const { GET } = await import("./public/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: Array<{ id: string }> };
    expect(body.items.map((i) => i.id)).toEqual(["case_public01"]);
  });
});

function seedPublicMix(): SeedCase[] {
  return [
    {
      id: "case_public01",
      title: "공개된 사건",
      verdict: "confirmed",
      isPublic: 1,
      updatedAt: "2026-12-18T01:00:00.000Z",
    },
    {
      id: "case_private1",
      title: "비공개 사건",
      verdict: "partial",
      isPublic: 0,
      updatedAt: "2026-12-18T03:00:00.000Z",
    },
  ];
}
