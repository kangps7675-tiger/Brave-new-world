import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetUpstreamCooldowns } from "@/lib/upstreamCooldown";
import {
  OFFICIAL_FULLTEXT_MAX_CHARS,
  OFFICIAL_FULLTEXT_MAX_HTML_BYTES,
  __resetOfficialFulltextCacheForTests,
  checkOfficialFulltextUrl,
  clipOfficialFulltext,
  extractOfficialFulltext,
  fetchOfficialFulltext,
  fetchOfficialFulltextCached,
} from "./fulltext";

const PARAGRAPHS = [
  "The Department of State announced a new sanctions package covering 12 entities and $250 million in frozen assets.",
  "The measure takes effect on 2026-12-17 and follows a review of export controls across the region.",
  "Officials said the listing does not change existing licenses and that further designations remain under consideration.",
];

const HTML = `<!doctype html><html><head><title>Page title</title><script>alert("x")</script><style>.x{}</style></head><body><nav>Home Menu</nav><article><h1>Sanctions package</h1>${PARAGRAPHS.map((p) => `<p>${p}</p>`).join("")}</article><footer>Footer text</footer></body></html>`;

function htmlResponse(body: string, url = "https://www.state.gov/x", status = 200): Response {
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "x-test-url": url } });
}

describe("공식 원문 전문 추출 — 호스트 화이트리스트와 안전 가드", () => {
  beforeEach(() => {
    __resetOfficialFulltextCacheForTests();
    resetUpstreamCooldowns();
  });

  it("정부·군·국제기구 도메인과 우리 공식 피드 호스트만 연다", () => {
    for (const url of [
      "https://www.state.gov/sanctions-package/",
      "https://www.war.gov/News/Releases/1",
      "https://www.federalregister.gov/documents/2026/12/17/2026-25813/rule",
      "https://ofac.treasury.gov/recent-actions/20261217",
      "https://www.gov.uk/government/news/item",
      "https://www.whitehouse.gov/briefing-room/1",
      "https://um.fi/current-affairs/-/asset_publisher/1",
      "https://www.dvidshub.net/news/1",
      "https://news.un.org/en/story/2026/12/1",
      "https://www.nato.int/cps/en/natohq/news_1.htm",
    ]) {
      expect(checkOfficialFulltextUrl(url).ok, url).toBe(true);
    }
  });

  it("외부 호스트·IP 리터럴·사설 도메인·비기본 포트·자격 증명·PDF는 거부한다", () => {
    const cases: Array<[string, string]> = [
      ["", "missing"],
      ["not a url", "bad-url"],
      ["javascript:alert(1)", "scheme"],
      ["ftp://www.state.gov/x", "scheme"],
      ["https://user:pass@www.state.gov/x", "credentials"],
      ["https://www.state.gov:8443/x", "port"],
      ["https://www.state.gov/report.pdf", "pdf"],
      ["https://evil.example/x", "host-not-allowed"],
      ["https://www.state.gov.evil.com/x", "host-not-allowed"],
      ["https://127.0.0.1/x", "host-not-allowed"],
      ["https://localhost/x", "host-not-allowed"],
      ["http://169.254.169.254/latest/meta-data/", "host-not-allowed"],
      ["https://www.state.gov@evil.example/x", "credentials"],
      ["https://intranet.local/page", "host-not-allowed"],
    ];
    for (const [url, reason] of cases) {
      const check = checkOfficialFulltextUrl(url);
      expect(check.ok, url).toBe(false);
      if (!check.ok) expect(check.reason, url).toBe(reason);
    }
  });

  it("HTML에서 본문만 뽑고 스크립트·메뉴·바닥글을 버린다", () => {
    const out = extractOfficialFulltext(HTML);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.text).toContain(PARAGRAPHS[0]);
    expect(out.text).toContain("Sanctions package");
    expect(out.text).not.toContain("alert");
    expect(out.text).not.toContain("Footer text");
    expect(out.text).not.toContain(".x{}");
    expect(out.text).not.toContain("Home Menu");
    expect(out.chars).toBe(out.text.length);
    expect(out.truncated).toBe(false);
  });

  it("본문이 너무 짧거나 PDF 바이트면 지어내지 않고 거절한다", () => {
    expect(extractOfficialFulltext("<html><body><main>Hi</main></body></html>")).toEqual({
      ok: false,
      reason: "too-short",
    });
    expect(extractOfficialFulltext("%PDF-1.7 something")).toEqual({ ok: false, reason: "pdf" });
    expect(extractOfficialFulltext("")).toEqual({ ok: false, reason: "empty-html" });
  });

  it("24,000자 상한에서 줄·문장 경계로 자르고 잘렸다고 밝힌다", () => {
    const line = "This sentence describes an official action in detail. ";
    const long = Array.from({ length: 700 }, () => line.repeat(2)).join("\n");
    const clipped = clipOfficialFulltext(long);
    expect(clipped.truncated).toBe(true);
    expect(clipped.text.length).toBeLessThanOrEqual(OFFICIAL_FULLTEXT_MAX_CHARS);
    expect(clipped.text.length).toBeGreaterThan(OFFICIAL_FULLTEXT_MAX_CHARS * 0.6);
    expect(clipOfficialFulltext("short").truncated).toBe(false);
  });
});

describe("공식 원문 전문 가져오기", () => {
  beforeEach(() => {
    __resetOfficialFulltextCacheForTests();
    resetUpstreamCooldowns();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("허용 호스트 HTML을 읽어 본문을 돌려준다", async () => {
    const fetchMock = vi.fn(async () => htmlResponse(HTML));
    const result = await fetchOfficialFulltext("https://www.state.gov/sanctions-package/", {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.text).toContain(PARAGRAPHS[0]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.redirect).toBe("manual");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("허용 호스트로의 리다이렉트는 따라가고, 외부 호스트로의 리다이렉트는 끊는다", async () => {
    const okFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://www.state.gov/final-page" } }))
      .mockResolvedValueOnce(htmlResponse(HTML));
    const moved = await fetchOfficialFulltext("https://www.state.gov/old-page", {
      fetchImpl: okFetch as unknown as typeof fetch,
    });
    expect(moved.ok).toBe(true);
    if (moved.ok) expect(moved.finalUrl).toBe("https://www.state.gov/final-page");
    expect(okFetch).toHaveBeenCalledTimes(2);

    const evilFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://evil.example/steal" } }));
    const blocked = await fetchOfficialFulltext("https://www.state.gov/old-page", {
      fetchImpl: evilFetch as unknown as typeof fetch,
    });
    expect(blocked).toEqual({
      ok: false,
      url: "https://www.state.gov/old-page",
      reason: "redirect-host-not-allowed",
    });
    expect(evilFetch).toHaveBeenCalledTimes(1);
  });

  it("PDF·대용량·차단은 실패로 돌려주고 403은 쿨다운에 기억한다", async () => {
    const pdfFetch = vi.fn(async () => new Response("%PDF-1.7", { status: 200, headers: { "content-type": "application/pdf" } }));
    const pdf = await fetchOfficialFulltext("https://www.state.gov/a", { fetchImpl: pdfFetch as unknown as typeof fetch });
    expect(pdf).toMatchObject({ ok: false, reason: "not-html" });

    const hugeFetch = vi.fn(
      async () =>
        new Response(HTML, {
          status: 200,
          headers: { "content-type": "text/html", "content-length": String(OFFICIAL_FULLTEXT_MAX_HTML_BYTES + 1) },
        }),
    );
    const huge = await fetchOfficialFulltext("https://www.state.gov/b", { fetchImpl: hugeFetch as unknown as typeof fetch });
    expect(huge).toMatchObject({ ok: false, reason: "too-large" });

    const blockedFetch = vi.fn(async () => new Response("blocked", { status: 403 }));
    const blocked = await fetchOfficialFulltext("https://www.war.gov/News/1", {
      fetchImpl: blockedFetch as unknown as typeof fetch,
    });
    expect(blocked).toMatchObject({ ok: false, reason: "http-403" });
    // 같은 인스턴스에서는 쿨다운 중이라 상류를 다시 부르지 않는다
    const again = await fetchOfficialFulltext("https://www.war.gov/News/1", {
      fetchImpl: blockedFetch as unknown as typeof fetch,
    });
    expect(again).toMatchObject({ ok: false, reason: "cooldown" });
    expect(blockedFetch).toHaveBeenCalledTimes(1);
  });

  it("네트워크 오류·타임아웃은 fetch-failed·timeout으로 돌려준다", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(
      await fetchOfficialFulltext("https://www.state.gov/down", { fetchImpl: failing as unknown as typeof fetch }),
    ).toMatchObject({ ok: false, reason: "fetch-failed" });

    const aborting = vi.fn(async () => {
      const error = new Error("timeout");
      error.name = "TimeoutError";
      throw error;
    });
    expect(
      await fetchOfficialFulltext("https://www.state.gov/slow", { fetchImpl: aborting as unknown as typeof fetch }),
    ).toMatchObject({ ok: false, reason: "timeout" });
  });

  it("허용되지 않은 주소는 상류를 부르지 않고 거부한다", async () => {
    const fetchMock = vi.fn();
    const result = await fetchOfficialFulltext("https://evil.example/x", { fetchImpl: fetchMock as unknown as typeof fetch });
    expect(result).toEqual({ ok: false, url: "https://evil.example/x", reason: "host-not-allowed" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("캐시는 같은 주소를 30분 안에 다시 부르지 않는다", async () => {
    const fetchMock = vi.fn(async () => htmlResponse(HTML));
    const first = await fetchOfficialFulltextCached("https://www.state.gov/cache-test", {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const second = await fetchOfficialFulltextCached("https://www.state.gov/cache-test", {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(first.ok).toBe(true);
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("북한 매체 본문은 열지 않는다 (2026-12-23)", () => {
  it("조선중앙통신 주소는 kr-blocked로 거절한다", () => {
    expect(checkOfficialFulltextUrl("http://www.kcna.kp/en/article/detail/abc")).toEqual({ ok: false, reason: "kr-blocked" });
  });
});
