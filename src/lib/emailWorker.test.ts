// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emailWorkerAction, emailWorkerUnsubscribe } from "./emailWorker";

/**
 * 사이트 → ingest 워커 호출. 진짜 토큰 무효(invalid)와 서버 오류(error)를 갈라 두는지 본다.
 * 워커 5xx, state:"error", JSON 이 아닌 응답, 네트워크 예외·타임아웃은 모두 error다.
 */

const TOKEN = "a".repeat(64);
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

describe("emailWorkerAction — 워커 오류를 invalid와 가른다", () => {
  it("확인 응답을 상태로 옮기고 토큰·cats·format=json을 워커에 넘긴다", async () => {
    const fetchMock = stubFetch(() => Response.json({ ok: true, state: "confirmed" }));
    const state = await emailWorkerAction("/email/confirm", TOKEN, { cats: "nuclear,diplomacy" });
    expect(state).toBe("confirmed");
    const url = new URL(String(fetchMock.mock.calls[0]![0]));
    expect(url.origin).toBe("https://worker.test");
    expect(url.pathname).toBe("/email/confirm");
    expect(url.searchParams.get("token")).toBe(TOKEN);
    expect(url.searchParams.get("format")).toBe("json");
    expect(url.searchParams.get("cats")).toBe("nuclear,diplomacy");
  });

  it("워커가 kind=deep을 주면 confirmed-deep으로 돌려준다", async () => {
    stubFetch(() => Response.json({ ok: true, state: "confirmed", kind: "deep" }));
    expect(await emailWorkerAction("/email/confirm", TOKEN)).toBe("confirmed-deep");
  });

  it("워커가 state:invalid를 200으로 주면 invalid다 (토큰 형식 검사도 invalid)", async () => {
    stubFetch(() => Response.json({ ok: false, state: "invalid" }));
    expect(await emailWorkerAction("/email/confirm", TOKEN)).toBe("invalid");

    const fetchMock = stubFetch(() => Response.json({ ok: true, state: "confirmed" }));
    expect(await emailWorkerAction("/email/confirm", "not-a-token")).toBe("invalid");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("워커 500({state:error})은 invalid가 아니라 error다", async () => {
    stubFetch(() => Response.json({ ok: false, state: "error" }, { status: 500 }));
    expect(await emailWorkerAction("/email/confirm", TOKEN)).toBe("error");
  });

  it("워커 500에 JSON이 아닌 본문이 와도 error다", async () => {
    stubFetch(() => new Response("upstream down", { status: 500 }));
    expect(await emailWorkerAction("/email/confirm", TOKEN)).toBe("error");
  });

  it("워커 200에 state:error가 오면 error다", async () => {
    stubFetch(() => Response.json({ ok: false, state: "error" }));
    expect(await emailWorkerAction("/email/confirm", TOKEN)).toBe("error");
  });

  it("워커 200에 JSON이 아닌 응답(HTML 등)이 오면 error다", async () => {
    stubFetch(() => new Response("<html>gateway</html>", { status: 200, headers: { "content-type": "text/html" } }));
    expect(await emailWorkerAction("/email/confirm", TOKEN)).toBe("error");
  });

  it("네트워크 예외·타임아웃은 error다", async () => {
    stubFetch(() => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    });
    expect(await emailWorkerAction("/email/confirm", TOKEN)).toBe("error");
  });

  it("해지는 deep 해지일 때 kind=deep을 돌려주고, 워커 오류는 error로 남는다", async () => {
    stubFetch(() => Response.json({ ok: true, state: "unsubscribed", kind: "deep" }));
    expect(await emailWorkerUnsubscribe(TOKEN)).toEqual({ state: "unsubscribed", kind: "deep" });

    stubFetch(() => Response.json({ ok: false, state: "error" }, { status: 500 }));
    expect(await emailWorkerUnsubscribe(TOKEN)).toEqual({ state: "error" });
  });
});
