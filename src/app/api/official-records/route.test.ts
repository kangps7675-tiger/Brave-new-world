import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const FR_RESPONSE = {
  results: [
    {
      document_number: "2026-25813",
      title: "Notice of OFAC Sanctions Action",
      publication_date: "2026-12-18",
      abstract: "OFAC is publishing the names of persons placed on the SDN List.",
      excerpts: "On December 15, 2026, OFAC determined that the property of persons listed below is blocked.",
      html_url: "https://www.federalregister.gov/documents/2026/12/18/2026-25813/notice-of-ofac-sanctions-action",
      agencies: [{ name: "Treasury Department" }, { name: "Foreign Assets Control Office" }],
    },
    {
      document_number: "2026-25800",
      title: "Joint Statement on the U.S.-Japan Alliance",
      publication_date: "2026-12-17",
      abstract: "State Department publishes a joint statement with Japan.",
      excerpts: "",
      html_url: "https://www.federalregister.gov/documents/2026/12/17/2026-25800/joint-statement",
      agencies: [{ name: "State Department" }],
    },
    {
      document_number: "2026-25816",
      title: "Safety Zone; Fireworks Display, Ohio River",
      publication_date: "2026-12-18",
      abstract: "The Coast Guard is establishing a temporary safety zone.",
      excerpts: "",
      html_url: "https://www.federalregister.gov/documents/2026/12/18/2026-25816/safety-zone",
      agencies: [{ name: "Homeland Security Department" }, { name: "Coast Guard" }],
    },
  ],
};

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("GET /api/official-records", () => {
  it("?tier=1 로 1등급만 거르고 캐시·출처 표기를 싣는다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("federalregister.gov")) return jsonResponse(FR_RESPONSE);
        return new Response("down", { status: 500 });
      }),
    );
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/official-records?tier=1"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=720");
    const body = (await res.json()) as {
      ok: boolean;
      records: Array<Record<string, unknown>>;
      sources: Array<{ id: string; name: string; ok: boolean; count: number }>;
      total: number;
    };
    expect(body.ok).toBe(true);
    expect(body.total).toBe(2); // 3등급 Safety Zone은 빠진다
    expect(body.records).toHaveLength(1);
    const rec = body.records[0]!;
    expect(rec.tier).toBe(1);
    expect(rec.docNumber).toBe("2026-25813");
    expect(rec.source).toBe("Federal Register");
    expect(rec.sourceUrl).toContain("federalregister.gov");
    expect(typeof rec.excerpt).toBe("string");
    expect(Array.isArray(rec.countries)).toBe(true);
    expect(Array.isArray(rec.matchedKeywords)).toBe(true);
    expect(body.sources.find((s) => s.id === "federal-register")!.name).toBe("Federal Register");
    expect(body.sources.find((s) => s.id === "ofac")!.ok).toBe(false);
  });

  it("?q= 검색은 제목·요약·발행 기관을 훑는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(FR_RESPONSE)));
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/official-records?q=japan"));
    const body = (await res.json()) as { records: Array<{ docNumber: string }> };
    expect(body.records.map((r) => r.docNumber)).toEqual(["2026-25800"]);

    const res2 = await GET(new Request("http://localhost/api/official-records?q=ofac"));
    const body2 = (await res2.json()) as { records: Array<{ docNumber: string }> };
    expect(body2.records.map((r) => r.docNumber)).toEqual(["2026-25813"]);
  });

  it("모든 출처가 실패하면 빈 목록과 no-store로 답한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/official-records"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; records: unknown[] };
    expect(body.ok).toBe(false);
    expect(body.records).toEqual([]);
  });
});
