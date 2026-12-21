import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetUpstreamCooldowns } from "@/lib/upstreamCooldown";
import { __resetOfficialFulltextCacheForTests } from "@/lib/officialDocs/fulltext";

const SAVED = { ...process.env };
const TARGET = "https://www.state.gov/sanctions-package/";
const PARAGRAPHS = [
  "The Department of State announced a new sanctions package covering 12 entities and $250 million in frozen assets.",
  "The measure takes effect on 2026-12-17 and follows a review of export controls across the region.",
  "Officials said the listing does not change existing licenses and that further designations remain under consideration.",
];
const HTML = `<!doctype html><html><body><article><h1>Sanctions package</h1>${PARAGRAPHS.map((p) => `<p>${p}</p>`).join("")}</article></body></html>`;

async function get(query: string): Promise<{ res: Response; json: Record<string, unknown> }> {
  const { GET } = await import("./route");
  const res = await GET(new Request(`http://localhost/api/official-docs/fulltext?${query}`));
  return { res, json: (await res.json()) as Record<string, unknown> };
}

describe("GET /api/official-docs/fulltext", () => {
  beforeEach(() => {
    process.env = { ...SAVED, API_STUB_MODE: "false" };
    __resetOfficialFulltextCacheForTests();
    resetUpstreamCooldowns();
  });

  afterEach(() => {
    process.env = { ...SAVED };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("허용된 공식 호스트 페이지를 읽어 전문과 캐시 헤더를 돌려준다", async () => {
    const fetchMock = vi.fn(async () => new Response(HTML, { status: 200, headers: { "content-type": "text/html" } }));
    vi.stubGlobal("fetch", fetchMock);
    const { res, json } = await get(`url=${encodeURIComponent(TARGET)}`);
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.text).toContain(PARAGRAPHS[0]);
    expect(json.truncated).toBe(false);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=1800, stale-while-revalidate=3600");
  });

  it("허용되지 않은 호스트는 상류를 부르지 않고 400으로 막는다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { res, json } = await get(`url=${encodeURIComponent("https://evil.example/page")}`);
    expect(res.status).toBe(400);
    expect(json).toMatchObject({ ok: false, reason: "host-not-allowed" });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("상류가 막거나 PDF면 200 ok:false로 답하고 화면이 기존 발췌로 폴백하게 한다", async () => {
    const fetchMock = vi.fn(async () => new Response("blocked", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const { res, json } = await get(`url=${encodeURIComponent(TARGET)}`);
    expect(res.status).toBe(200);
    expect(json).toMatchObject({ ok: false, reason: "http-403" });
    expect(res.headers.get("Cache-Control")).toBe("no-store");

    __resetOfficialFulltextCacheForTests();
    resetUpstreamCooldowns();
    const pdfFetch = vi.fn(async () => new Response("%PDF-1.7", { status: 200, headers: { "content-type": "application/pdf" } }));
    vi.stubGlobal("fetch", pdfFetch);
    const pdf = await get(`url=${encodeURIComponent("https://www.state.gov/report")}`);
    expect(pdf.res.status).toBe(200);
    expect(pdf.json).toMatchObject({ ok: false, reason: "not-html" });
  });

  it("스텁 모드에서는 상류를 부르지 않는다", async () => {
    process.env = { ...SAVED, API_STUB_MODE: "true" };
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { res, json } = await get(`url=${encodeURIComponent(TARGET)}`);
    expect(res.status).toBe(200);
    expect(json).toMatchObject({ ok: false, reason: "stub" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
