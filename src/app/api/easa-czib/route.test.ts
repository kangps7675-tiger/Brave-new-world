import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CSV =
  'Subject,"CZIB number","Issue date","Valid until","Valid until description",Status,Revision,"Affected Airspace","Affected Country"\n' +
  '"Airspace of Cuba",CZIB-2026-10,28/12/2026,04/01/2099,"x",Active,,"FIR Habana",Cuba\n';

describe("GET /api/easa-czib", () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("EASA CSV를 읽어 공지를 주고 두 번째 요청은 메모리에서 답한다", async () => {
    const fetchMock = vi.fn(async () => new Response(CSV, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("@/app/api/easa-czib/route");
    const first = await (await GET(new Request("http://localhost/api/easa-czib"))).json();
    expect(first.ok).toBe(true);
    expect(first.items[0].countries).toEqual(["CU"]);
    expect(first.cached).toBe(false);
    const second = await GET(new Request("http://localhost/api/easa-czib"));
    expect((await second.json()).cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("원천이 403이면 ok:false와 no-store", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 403 })));
    const { GET } = await import("@/app/api/easa-czib/route");
    const res = await GET(new Request("http://localhost/api/easa-czib"));
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.items).toEqual([]);
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
  });
});
