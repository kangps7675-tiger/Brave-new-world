import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __clearTranslationCacheForTests } from "@/lib/koreanTranslate";
import { resetTranslateGuardForTests } from "@/lib/translateGuard";

vi.mock("@/lib/apiRateLimit", () => ({
  enforceIpRateLimit: () => null,
  RATE_PRESETS: { deepReportSources: {} },
}));

const SAVED = { ...process.env };

const ARTICLE_URL = "https://www.csis.org/analysis/taiwan-blockade-scenario";
const PARAGRAPHS = [
  "The study examines how a sustained blockade would disrupt shipping and energy imports across the region.",
  "Analysts argue that allied navies must prepare for extended escort operations in contested waters.",
];
const HTML = `<!doctype html><html><body><article>${PARAGRAPHS.map((p) => `<p>${p}</p>`).join("")}</article></body></html>`;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** 출처 기사 HTML과 DeepL 번역을 한 가짜 fetch로 답한다 */
function fakeFetch(opts: { articleStatus?: number; deeplFails?: boolean } = {}) {
  const { articleStatus = 200, deeplFails = false } = opts;
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("api-free.deepl.com") || url.includes("translate.googleapis.com")) {
      if (deeplFails) return jsonResponse({ error: "upstream" }, 500);
      const body = JSON.parse(String(init?.body ?? "{}")) as { text?: string[] };
      const source = body.text?.[0] ?? "";
      return jsonResponse({ translations: [{ text: `한국어 번역 ${source.length}자` }] });
    }
    if (url === ARTICLE_URL) {
      if (articleStatus !== 200) return new Response("blocked", { status: articleStatus });
      return new Response(HTML, { status: 200, headers: { "content-type": "text/html" } });
    }
    // probe가 여는 피드·목록은 빈 문서로 답한다
    return new Response("<rss version=\"2.0\"><channel></channel></rss>", { status: 200 });
  });
}

async function get(query: string): Promise<{ res: Response; json: Record<string, unknown> }> {
  const { GET } = await import("./route");
  const res = await GET(new Request(`http://localhost/api/deep-report-sources/body?${query}`));
  return { res, json: (await res.json()) as Record<string, unknown> };
}

const deeplCalls = (fetchMock: ReturnType<typeof vi.fn>): string[] =>
  fetchMock.mock.calls
    .map((call) => String(call[0]))
    .filter((url) => url.includes("api-free.deepl.com") || url.includes("translate.googleapis.com"));

describe("싱크탱크 본문 읽기 · 한국어 번역", () => {
  beforeEach(() => {
    vi.resetModules();
    __clearTranslationCacheForTests();
    resetTranslateGuardForTests();
    process.env = { ...SAVED, DEEPL_API_KEY: "k:fx" };
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = { ...SAVED };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("번역을 청하지 않으면 번역기를 부르지 않고 원문 문단만 돌려준다", async () => {
    const fetchMock = fakeFetch();
    vi.stubGlobal("fetch", fetchMock);
    const { res, json } = await get(`url=${encodeURIComponent(ARTICLE_URL)}`);
    expect(res.status).toBe(200);
    expect(json.paragraphs).toEqual(PARAGRAPHS);
    expect(json.translation).toBeUndefined();
    expect(res.headers.get("Cache-Control")).toContain("public, s-maxage=1800");
    expect(deeplCalls(fetchMock)).toHaveLength(0);
  });

  it("translate=1&lang=ko 이면 제목과 문단을 번역해 붙이고 캐시하지 않는다", async () => {
    const fetchMock = fakeFetch();
    vi.stubGlobal("fetch", fetchMock);
    const title = "Taiwan Blockade Scenario: Allied Escort Options";
    const { res, json } = await get(
      `url=${encodeURIComponent(ARTICLE_URL)}&translate=1&lang=ko&title=${encodeURIComponent(title)}`,
    );
    expect(res.status).toBe(200);
    expect(json.paragraphs).toEqual(PARAGRAPHS);
    const translation = json.translation as { status: string; title: string; paragraphs: string[] };
    expect(translation.status).toBe("ok");
    expect(translation.title).toContain("한국어 번역");
    expect(translation.paragraphs).toHaveLength(2);
    expect(translation.paragraphs.every((p) => /[가-힣]/.test(p))).toBe(true);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    // 제목 1 + 문단 2 = DeepL 호출 3번
    expect(deeplCalls(fetchMock)).toHaveLength(3);
  });

  it("lang=en 이면 번역을 붙이지 않는다", async () => {
    const fetchMock = fakeFetch();
    vi.stubGlobal("fetch", fetchMock);
    const { json } = await get(`url=${encodeURIComponent(ARTICLE_URL)}&translate=1&lang=en&title=Title`);
    expect(json.translation).toBeUndefined();
    expect(deeplCalls(fetchMock)).toHaveLength(0);
  });

  it("?probe=1 은 translate=1이 붙어도 번역하지 않는다", async () => {
    const fetchMock = fakeFetch();
    vi.stubGlobal("fetch", fetchMock);
    const { json } = await get(`probe=1&translate=1&lang=ko&title=Title`);
    expect(Array.isArray(json.results)).toBe(true);
    expect(deeplCalls(fetchMock)).toHaveLength(0);
  });

  it("허용되지 않은 호스트는 translate=1이어도 400으로 막고 번역하지 않는다", async () => {
    const fetchMock = fakeFetch();
    vi.stubGlobal("fetch", fetchMock);
    const { res, json } = await get(
      `url=${encodeURIComponent("https://evil.example/report")}&translate=1&lang=ko&title=Title`,
    );
    expect(res.status).toBe(400);
    expect(json.error).toBe("host_not_allowed");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("하루 글자 상한에 걸리면 번역기를 부르지 않고 failed(null)를 돌려준다", async () => {
    process.env.TRANSLATE_DAILY_CHAR_BUDGET = "0";
    const fetchMock = fakeFetch();
    vi.stubGlobal("fetch", fetchMock);
    __clearTranslationCacheForTests();
    resetTranslateGuardForTests();
    const { res, json } = await get(
      `url=${encodeURIComponent(ARTICLE_URL)}&translate=1&lang=ko&title=${encodeURIComponent("Taiwan Blockade Scenario")}`,
    );
    expect(res.status).toBe(200);
    expect(json.paragraphs).toEqual(PARAGRAPHS);
    const translation = json.translation as { status: string; title: unknown; paragraphs: unknown[] };
    expect(translation.status).toBe("failed");
    expect(translation.title).toBeNull();
    expect(translation.paragraphs).toEqual([null, null]);
    expect(deeplCalls(fetchMock)).toHaveLength(0);
  });

  it("번역 공급자가 실패하면 원문 문단은 그대로, 번역은 failed다", async () => {
    const fetchMock = fakeFetch({ deeplFails: true });
    vi.stubGlobal("fetch", fetchMock);
    const { res, json } = await get(
      `url=${encodeURIComponent(ARTICLE_URL)}&translate=1&lang=ko&title=${encodeURIComponent("Taiwan Blockade Scenario")}`,
    );
    expect(res.status).toBe(200);
    expect(json.paragraphs).toEqual(PARAGRAPHS);
    expect((json.translation as { status: string }).status).toBe("failed");
  });

  it("본문 페이지를 못 읽어도 제목은 번역해 502 응답에 붙인다", async () => {
    const fetchMock = fakeFetch({ articleStatus: 403 });
    vi.stubGlobal("fetch", fetchMock);
    const { res, json } = await get(
      `url=${encodeURIComponent(ARTICLE_URL)}&translate=1&lang=ko&title=${encodeURIComponent("Taiwan Blockade Scenario")}`,
    );
    expect(res.status).toBe(502);
    expect(json.error).toBe("http_403");
    const translation = json.translation as { status: string; title: string; paragraphs: unknown[] };
    expect(translation.status).toBe("ok");
    expect(translation.title).toContain("한국어 번역");
    expect(translation.paragraphs).toEqual([]);
  });

  it("같은 글을 다시 열면 번역 캐시를 써서 번역기를 다시 부르지 않는다", async () => {
    const fetchMock = fakeFetch();
    vi.stubGlobal("fetch", fetchMock);
    const query = `url=${encodeURIComponent(ARTICLE_URL)}&translate=1&lang=ko&title=${encodeURIComponent("Taiwan Blockade Scenario")}`;
    const first = await get(query);
    const callsAfterFirst = deeplCalls(fetchMock).length;
    expect(callsAfterFirst).toBeGreaterThan(0);
    const second = await get(query);
    expect(second.json.translation).toEqual(first.json.translation);
    expect(deeplCalls(fetchMock).length).toBe(callsAfterFirst);
  });
});
