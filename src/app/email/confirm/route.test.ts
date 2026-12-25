// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

/**
 * /email/confirm — 프리페치 방어와 오류 분리.
 *  - GET은 토큰을 쓰지 않고 확인 버튼(form POST)이 있는 화면만 그린다.
 *  - POST가 왔을 때만 워커에 넘겨 토큰을 소비하고 /email/done?result=…로 303 보낸다.
 *  - 워커 오류는 invalid가 아니라 error로 결과 쪽지에 넘긴다.
 */

const TOKEN = "0123456789abcdef".repeat(4);
let savedWorkerUrl: string | undefined;

beforeEach(() => {
  savedWorkerUrl = process.env.INGEST_WORKER_URL;
  process.env.INGEST_WORKER_URL = "https://worker.test";
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (savedWorkerUrl === undefined) delete process.env.INGEST_WORKER_URL;
  else process.env.INGEST_WORKER_URL = savedWorkerUrl;
});

function stubFetch(impl: (url: URL, init?: RequestInit) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: string | URL, init?: RequestInit) => impl(new URL(String(input)), init));
  vi.stubGlobal("fetch", fn);
  return fn;
}

function get(url: string, headers: Record<string, string> = {}) {
  return GET(new Request(url, { method: "GET", headers }));
}

function post(fields: Record<string, string>, url = "https://www.crosscheckglobe.com/email/confirm") {
  return POST(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString(),
    }),
  );
}

const resultOf = (res: Response) => new URL(res.headers.get("location")!).searchParams.get("result");

describe("GET /email/confirm — 링크를 열어도 토큰을 쓰지 않는다", () => {
  it("확인 버튼이 있는 HTML 화면을 그리고 워커를 부르지 않는다", async () => {
    const fetchMock = stubFetch(() => Response.json({ ok: true, state: "confirmed" }));
    const res = await get(`https://www.crosscheckglobe.com/email/confirm?token=${TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(fetchMock).not.toHaveBeenCalled();

    const html = await res.text();
    // 순수 <form method="post"> — JS 없이 동작한다
    expect(html).toContain('<form method="post" action="/email/confirm">');
    expect(html).toContain(`<input type="hidden" name="token" value="${TOKEN}">`);
    expect(html).toContain('<button type="submit">');
    expect(html).not.toContain("<script");
    // 사이트 결과 쪽지(/email/done)와 같은 다크 머리띠 + 라이트 카드
    expect(html).toContain("CROSSCHECKGLOBE");
    expect(html).toContain("MORNING BRIEF");
    expect(html).toContain("#02040A");
    expect(html).toContain("#FFFFFF");
    // 확인을 마친 화면 문구가 아니다
    expect(html).not.toContain("구독이 확인되었습니다");
  });

  it("심층 분야(cats)는 숨은 칸으로 넘기고 HTML 문자는 이스케이프한다", async () => {
    stubFetch(() => Response.json({ ok: true, state: "confirmed" }));
    const res = await get(`https://www.crosscheckglobe.com/email/confirm?token=${TOKEN}&cats=nuclear,diplomacy`);
    const html = await res.text();
    expect(html).toContain('<input type="hidden" name="cats" value="nuclear,diplomacy">');

    const evil = await get(
      `https://www.crosscheckglobe.com/email/confirm?token=${TOKEN}&cats=${encodeURIComponent('"><script>alert(1)</script>')}`,
    );
    const evilHtml = await evil.text();
    expect(evilHtml).not.toContain("<script>alert(1)</script>");
    expect(evilHtml).toContain("&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("토큰 형식이 틀리면 워커를 부르지 않고 결과 쪽지로 303 보낸다", async () => {
    const fetchMock = stubFetch(() => Response.json({ ok: true, state: "confirmed" }));
    const res = await get("https://www.crosscheckglobe.com/email/confirm?token=short");
    expect(res.status).toBe(303);
    expect(resultOf(res)).toBe("invalid");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("브라우저 언어가 한국어면 한국어, 아니면 영어 화면이다", async () => {
    const ko = await get(`https://www.crosscheckglobe.com/email/confirm?token=${TOKEN}`, {
      "accept-language": "ko-KR,ko;q=0.9,en;q=0.8",
    });
    expect(await ko.text()).toContain("구독을 확인해 주세요");

    const en = await get(`https://www.crosscheckglobe.com/email/confirm?token=${TOKEN}`, {
      "accept-language": "en-US,en;q=0.9",
    });
    expect(await en.text()).toContain("Confirm your subscription");

    const none = await get(`https://www.crosscheckglobe.com/email/confirm?token=${TOKEN}`);
    expect(await none.text()).toContain("구독을 확인해 주세요");
  });
});

describe("POST /email/confirm — 버튼을 눌렀을 때만 확인한다", () => {
  it("확인되면 /email/done?result=confirmed로 303 보낸다", async () => {
    const fetchMock = stubFetch(() => Response.json({ ok: true, state: "confirmed" }));
    const res = await post({ token: TOKEN });
    expect(res.status).toBe(303);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/email/done");
    expect(resultOf(res)).toBe("confirmed");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("cache-control")).toBe("no-store");

    const workerUrl = new URL(String(fetchMock.mock.calls[0]![0]));
    expect(workerUrl.pathname).toBe("/email/confirm");
    expect(workerUrl.searchParams.get("token")).toBe(TOKEN);
    expect(workerUrl.searchParams.get("format")).toBe("json");
    expect(workerUrl.searchParams.get("cats")).toBeNull();
  });

  it("심층 보고서만 신청한 확인이면 result=confirmed-deep, cats를 워커에 함께 넘긴다", async () => {
    const fetchMock = stubFetch(() => Response.json({ ok: true, state: "confirmed", kind: "deep" }));
    const res = await post({ token: TOKEN, cats: "politics,military" });
    expect(resultOf(res)).toBe("confirmed-deep");
    expect(new URL(String(fetchMock.mock.calls[0]![0])).searchParams.get("cats")).toBe("politics,military");
  });

  it("이미 쓴 토큰이면 result=invalid", async () => {
    stubFetch(() => Response.json({ ok: false, state: "invalid" }));
    const res = await post({ token: TOKEN });
    expect(res.status).toBe(303);
    expect(resultOf(res)).toBe("invalid");
  });

  it("워커 500은 invalid가 아니라 result=error로 보낸다", async () => {
    stubFetch(() => Response.json({ ok: false, state: "error" }, { status: 500 }));
    const res = await post({ token: TOKEN });
    expect(res.status).toBe(303);
    expect(resultOf(res)).toBe("error");
  });

  it("워커에 닿지 못해도 result=error다", async () => {
    stubFetch(() => {
      throw new Error("connect ECONNREFUSED");
    });
    const res = await post({ token: TOKEN });
    expect(resultOf(res)).toBe("error");
  });

  it("토큰 형식이 틀리면 워커를 부르지 않고 result=invalid", async () => {
    const fetchMock = stubFetch(() => Response.json({ ok: true, state: "confirmed" }));
    const res = await post({ token: "short" });
    expect(resultOf(res)).toBe("invalid");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
