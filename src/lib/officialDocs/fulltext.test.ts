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
  stripPageChrome,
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

describe("본문만 가져온다 — 페이지 틀은 버린다 (2026-12-23 DVIDS 영상 페이지)", () => {
  const BODY =
    "On Dec. 22, at the direction of U.S. Southern Command, Joint Task Force Southern Spear conducted a lethal kinetic strike on a go-fast vessel operating along established narco-trafficking routes in the Caribbean. Intelligence confirmed the vessel was engaged in narco-trafficking operations. Two narco-terrorists were killed during this action.";
  const menu = (items: string[]) => `<ul>${items.map((i) => `<li><a href="#">${i}</a></li>`).join("")}</ul>`;
  const NAV = [
    "Features", "Content", "Images", "Video", "News", "Audio", "Graphics", "Publications", "Podcasts", "Webcasts", "Documents",
    "Stories", "Storytellers", "Media Awards", "Hometown Press Release", "Hometown Heroes", "Holiday Greetings", "Map", "Units",
    "Newswire", "Media Request", "Create Media Request",
  ];
  const DVIDS_HTML = `<!doctype html><html><body>
<div class="header"><form><label>Email</label><input placeholder="(ex: yourname@email.com)"><label>Remember me</label><a>Forgot your password?</a></form>
<div>SECRETARY OF WAR PETE HEGSETH</div>${menu(NAV)}<div>Login</div><div>DVIDS Direct</div><div>Admin Options</div><div>My Albums</div><div>Logout</div></div>
<div class="content">
<h1>Lethal Kinetic Strike, December 22, 2026</h1>
<div>Video Size: x</div><div>High-Res</div><div>Embed example</div>
<p>Add the following CSS to the header block of your HTML document. Then add the mark-up below to the body block of the same document.</p>
<div>(UNDISCLOSED LOCATION) 12.22.2026 Video by U.S. Southern Command</div><div>Subscribe</div><div>30</div><div>✗</div>
<p>${BODY}</p>
<div>Video Info</div><div>Date Taken: 12.22.2026</div><div>Date Posted: 12.22.2026 22:05</div><div>Category: B-Roll</div>
<div>Video ID: 1034189</div><div>VIRIN: 261223-D-D0465-2741</div><div>Filename: DOD_112236272</div><div>Length: 00:00:07</div>
<div>Location: (UNDISCLOSED LOCATION)</div><div>Video Analytics</div><div>Downloads: 2</div><div>High-Res. Downloads: 2</div>
<div>PUBLIC DOMAIN</div>
<p>This work, Lethal Kinetic Strike, December 22, 2026, must comply with the restrictions shown on https://www.dvidshub.net/about/copyright.</p>
<div>Tags</div><div>JTFWHEM</div><div>Options</div><div>Register/Login to Download</div><div>Add to My Albums</div><div>Generate TinyURL</div>
<p>The appearance of U.S. Department of Defense (DoD) visual information does not imply or constitute DoD endorsement.</p>
<p>Public Domain Video by U.S. Southern Command, from DVIDS(https://www.dvidshub.net/video/1034189/lethal-kinetic-strike-december-22-2026).</p>
</div>
<div class="footer"><div>DVIDS Control Center</div><div>Customer Service 1-888-743-4662 404-282-1450</div>
<div>Web Support dvidsservicedesk@dvidshub.net</div><div>dma.enterprise-customer-services@mail.mil</div>${menu(["Features", "Newswire", "About DVIDS", "Privacy & Security", "FAQ", "Copyright Information", "Accessibility Information", "No FEAR Act", "FOIA", "USA Gov", "Inspector General"])}
<div>Version: 20a9887f38cc4f900a50951822ee4e7f37adab1f_2026-12-21T14:46:16</div></div>
</body></html>`;

  it("DVIDS 영상 페이지에서 본문 세 문장과 제목만 남긴다", () => {
    const out = extractOfficialFulltext(DVIDS_HTML);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.text).toContain(BODY);
    expect(out.text).toContain("Lethal Kinetic Strike, December 22, 2026");
    for (const junk of [
      "yourname@",
      "Forgot your password",
      "PETE HEGSETH",
      "Publications Podcasts",
      "header block",
      "VIRIN",
      "Downloads",
      "PUBLIC DOMAIN",
      "must comply",
      "TinyURL",
      "does not imply",
      "from DVIDS",
      "1-888-743-4662",
      "dvidsservicedesk",
      "No FEAR Act",
      "Version:",
      "Subscribe",
    ]) {
      expect(out.text, junk).not.toContain(junk);
    }
    expect(out.chars).toBeLessThan(BODY.length + 80);
    // 실서버(12-23 #1209 뒤): 구독자 수 「30」이 본문 첫 줄로 남았다
    expect(out.text.split("\n")).not.toContain("30");
    // 18차 점검: 닫기 단추 글리프 「✗」 한 글자가 첫 줄로 남았다
    expect(out.text).not.toContain("✗");
  });

  it("틀을 걷어 내고 남은 본문이 너무 짧으면 지어내지 않고 실패로 돌려준다(화면은 요약만)", () => {
    const html = DVIDS_HTML.replace(`<p>${BODY}</p>`, "<p>Strike conducted.</p>");
    expect(extractOfficialFulltext(html)).toEqual({ ok: false, reason: "too-short" });
  });
});

describe("본문 앞 자료 줄과 연락처 찌꺼기 (2026-12-23 대만 국방부 일일 발표)", () => {
  const MND = [
    "PLA activities in the waters and airspace around Taiwan",
    "PLA Activities",
    "2026.12.23",
    "Issuing Authority：Political Warfare Bureau",
    "PLA activities in the waters and airspace around Taiwan",
    "1.Date：",
    "6 a.m. Dec. 22 (Tue.) to 6 a.m. Dec. 23 (Wed.) (UTC+8)",
    "2.PLA activities：",
    "17 sorties of PLA aircraft and 6 PLAN ships operating around Taiwan were detected as of 6 a.m. (UTC+8) today. 14 out of 17 sorties crossed the median line of the Taiwan Strait and entered Taiwan’s northern, central, southwestern and eastern ADIZ.",
    "Keywords：",
    "Regional dynamics",
    "Taiwan Strait",
    "Download area",
    "1151223_PLA activities in the waters and airspace around Taiwan",
    "Number of downloads: 19",
    "(Opens in a new window)",
  ].join("\n");

  it("날짜·항목 머리는 남기고 키워드·내려받기 칸은 버린다", () => {
    const out = stripPageChrome(MND);
    expect(out).toContain("1.Date：");
    expect(out).toContain("6 a.m. Dec. 22 (Tue.)");
    expect(out).toContain("17 sorties of PLA aircraft");
    expect(out).not.toContain("Keywords");
    expect(out).not.toContain("Number of downloads");
    expect(out).not.toContain("Opens in a new window");
  });

  it("긴 본문 문장 속 이메일·전화·주소는 지우고 문장은 살린다", () => {
    const line =
      "The ministry said the sanctions would take effect immediately and that affected firms may write to press@example.gov or call 202-555-0143 for guidance, with details posted at https://example.gov/sanctions for the public.";
    const out = stripPageChrome(line);
    expect(out).toContain("The ministry said the sanctions would take effect immediately");
    expect(out).not.toContain("press@example.gov");
    expect(out).not.toContain("202-555-0143");
    expect(out).not.toContain("https://");
  });
});

describe("본문 끝 표시에서 자른다 (2026-12-23 국회 보도자료 — 개인정보 처리방침·이용약관이 통째로 붙던 문제)", () => {
  const ASSEMBLY = [
    "본문내용 바로가기",
    "통합검색",
    "국회활동",
    "목록",
    "주요일정",
    "주요동정",
    "정보명, 주요속성, 주제영역, 세부영역, 관리기관, 서비스 유형, 출처시스템, 바로가기 URL",
    "목록",
    "열람하신 페이지에서 제공하는 정보에 만족하십니까?",
    "의견을 주시면 빠른 시일 내에 반영하겠습니다.",
    "보도자료",
    "인간 개입 없는 자율살상무기체계 국제 규제 논의 본격화…한국, 국제규범 형성에 주도적으로 참여해야",
    "기획관리관 기획협력담당관실",
    "작성일 2026-12-23",
    "조회수 80",
    "인간 개입 없는 자율살상무기체계 국제 규제 논의 본격화…",
    "한국, 국제규범 형성에 주도적으로 참여해야",
    "- 자율살상무기체계 규제 관련 국제문서 논의 2028년까지 지속하기로",
    "□ 국회입법조사처(처장 이관후)는 「AI 기반 자율살상무기체계에 대한 국제법적 규제 논의」 보고서를 발간했다.",
    "○ 이번 제7차 검토회의는 자율살상무기체계 규제에 대한 법적 구속력 있는 국제문서 마련 여부로 기대를 모았으나, 최종 문서의 법적 성격과 형식에 관한 결정은 2028년으로 미뤄졌다.",
    "※ 자세한 내용은 보고서를 참고하여 주시고, 담당자에게 문의 바랍니다.",
    "담당자: 정치행정조사실 외교안보팀 조유미 입법조사관(02-6788-4552)",
    "첨부파일 :",
    "[보도자료]자율살상무기체계 국제 규제 논의 이어져.pdf",
    "이전글",
    "다음글",
    "개인정보 처리방침",
    "ㆍ국회사무처는 「개인정보 보호법」에 따라 정보주체의 개인정보 및 권익을 보호하고, 개인정보와 관련한 정보주체의 고충을 원활하게 처리할 수 있도록 다음과 같은 개인정보 처리방침을 두고 있습니다.",
    "제1조(목적) 대한민국국회 홈페이지 이용약관은 국회와 이용자의 권리·의무·책임사항과 기타 필요한 사항을 규정함을 목적으로 합니다.",
  ].join("\n");

  it("표 머리(「주요속성」의 「요」)를 문장으로 잘못 짚어 본문 앞 「목록」에서 잘리지 않는다 — 17차 점검: 본문도 요약도 비던 문제", () => {
    const out = stripPageChrome(ASSEMBLY);
    expect(out.length).toBeGreaterThanOrEqual(200);
    expect(out).not.toContain("정보명, 주요속성");
  });

  it("제목·요지는 남기고 담당자 전화·첨부파일·처리방침·약관은 버린다", () => {
    const out = stripPageChrome(ASSEMBLY);
    expect(out).toContain("국회입법조사처(처장 이관후)는");
    expect(out).toContain("2028년으로 미뤄졌다");
    expect(out).toContain("한국, 국제규범 형성에 주도적으로 참여해야");
    for (const junk of ["02-6788", "첨부파일", ".pdf", "이전글", "개인정보 처리방침", "이용약관", "만족하십니까", "조회수"]) {
      expect(out, junk).not.toContain(junk);
    }
  });
});

describe("국무부 보도문 — 이미 깔끔한 글은 그대로 (2026-12-23)", () => {
  it("본문·날짜는 남기고 끝의 태그 칸만 버린다", () => {
    const text = [
      "hide",
      "Secretary Rubio’s Call with Brazilian Foreign Minister Vieira",
      "Readout",
      "Office of the Spokesman",
      "December 22, 2026",
      "Today, Secretary of State Marco Rubio and Brazilian Foreign Minister Mauro Vieira spoke. They agreed that Brazil will grant agrément and issue a visa for the U.S. ambassador-designate.",
      "Tags",
      "Bilateral Relations and Engagement",
      "Brazil",
    ].join("\n");
    const out = stripPageChrome(text);
    expect(out).toContain("December 22, 2026");
    expect(out).toContain("Today, Secretary of State Marco Rubio");
    expect(out).not.toContain("Bilateral Relations");
    expect(out).not.toContain("hide");
  });
});
