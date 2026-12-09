import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DOC_ID = "1713a2b110cbed8980b0";
const FILE_KEY = `official-docs/${DOC_ID}/0123456789abcdef.pdf`;
const WORKER_PDF = "https://confilct-view.kangps7675.workers.dev/api/official-docs/file/" + DOC_ID;

const rows: Array<Record<string, unknown>> = [];
const readR2Object = vi.fn();
let workerReply: (url: URL) => Response | null = () => null;

vi.mock("@/lib/apiStubMode", () => ({ isApiStubMode: () => false }));

vi.mock("@/db", () => ({
  getDb: async () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => rows,
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/officialDocs/r2Object", () => ({
  r2RestConfig: () => ({
    accountId: "acc",
    bucketName: "conflict-view-data",
    apiToken: "tok",
    tokenEnv: "CLOUDFLARE_R2_API_TOKEN",
  }),
  readR2Object: (...args: unknown[]) => readR2Object(...args),
}));

/** 워커 폴백은 실제 네트워크로 나가지 않게 막는다(테스트는 로컬에서만 돈다). */
const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
  const reply = workerReply(url);
  return reply ?? new Response("Not found", { status: 404 });
});

function setRow(over: Record<string, unknown> = {}) {
  rows.length = 0;
  rows.push({
    issuerId: "us",
    fileKey: FILE_KEY,
    fileSha256: "a".repeat(64),
    url: "https://www.federalregister.gov/d/2026-12345",
    ...over,
  });
}

async function call(method: "GET" | "HEAD", opts: { range?: string } = {}) {
  const route = await import("./route");
  const req = new Request(`http://localhost/api/official-docs/file/${DOC_ID}`, {
    method,
    headers: opts.range ? { Range: opts.range } : undefined,
  });
  return (method === "GET" ? route.GET : route.HEAD)(req, { params: { id: DOC_ID } });
}

function pdfStream(text = "%PDF-1.7 test"): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  workerReply = () => null;
});

afterEach(() => {
  readR2Object.mockReset();
  rows.length = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/official-docs/file/:id", () => {
  it("바인딩이 없으면(Vercel) R2 REST로 읽어 PDF를 그대로 준다", async () => {
    setRow();
    readR2Object.mockResolvedValue({
      kind: "object",
      status: 200,
      body: pdfStream(),
      contentLength: "14",
      contentRange: null,
    });

    const res = await call("GET");

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    // 같은 사이트의 <iframe>에서 열리도록 — DENY면 브라우저가 프레임을 거부한다
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res.headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
    expect(res.headers.get("content-length")).toBe("14");
    expect(new TextDecoder().decode(await res.arrayBuffer())).toBe("%PDF-1.7 test");
    expect(readR2Object).toHaveBeenCalledWith(
      expect.objectContaining({ bucketName: "conflict-view-data" }),
      FILE_KEY,
      expect.objectContaining({ metadataOnly: false }),
    );
    // REST로 받았으면 워커까지 가지 않는다
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("브라우저의 Range를 R2로 넘기고 206과 Content-Range를 그대로 돌려준다", async () => {
    setRow();
    readR2Object.mockResolvedValue({
      kind: "object",
      status: 206,
      body: pdfStream("part"),
      contentLength: "4",
      contentRange: "bytes 0-3/1000",
    });

    const res = await call("GET", { range: "bytes=0-3" });

    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 0-3/1000");
    expect(readR2Object).toHaveBeenCalledWith(expect.anything(), FILE_KEY, expect.objectContaining({ range: "bytes=0-3" }));
  });

  it("REST가 막히면(토큰에 R2 권한 없음) 같은 앱의 워커에서 받아 온다", async () => {
    setRow();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    readR2Object.mockResolvedValue({ kind: "error", status: 403, message: "Authentication error" });
    workerReply = (url) =>
      url.toString() === WORKER_PDF
        ? new Response(pdfStream("%PDF-1.7 from worker"), {
            status: 200,
            headers: { "content-type": "application/pdf", "content-length": "20" },
          })
        : null;

    const res = await call("GET");

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(new TextDecoder().decode(await res.arrayBuffer())).toBe("%PDF-1.7 from worker");
  });

  it("이용 조건을 확인하지 않은 나라 문서는 404(우리 서버에서 띄우지 않는다)", async () => {
    setRow({ issuerId: "cn" });
    readR2Object.mockResolvedValue({ kind: "object", status: 200, body: pdfStream(), contentLength: null, contentRange: null });

    const res = await call("GET");

    expect(res.status).toBe(404);
    expect(readR2Object).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("어느 길로도 못 받으면 'Not found' 404 — iframe에 원문이 뜨지 않는다", async () => {
    setRow();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    readR2Object.mockResolvedValue({ kind: "error", status: 403, message: "Authentication error" });

    const res = await call("GET");

    expect(res.status).toBe(404);
    expect(await res.text()).toBe("Not found");
  });

  it("파일 키가 없거나 문서 id가 형식 밖이면 조회조차 하지 않는다", async () => {
    setRow({ fileKey: null });
    expect((await call("GET")).status).toBe(404);

    const route = await import("./route");
    const bad = await route.GET(new Request("http://localhost/api/official-docs/file/nope"), { params: { id: "nope" } });
    expect(bad.status).toBe(404);
    expect(readR2Object).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("HEAD /api/official-docs/file/:id", () => {
  it("파일이 있는지만 확인하고 본문은 받지 않는다(리더가 iframe 전에 부른다)", async () => {
    setRow();
    readR2Object.mockResolvedValue({ kind: "object", status: 200, body: null, contentLength: "14", contentRange: null });

    const res = await call("HEAD");

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(await res.text()).toBe("");
    expect(readR2Object).toHaveBeenCalledWith(expect.anything(), FILE_KEY, expect.objectContaining({ metadataOnly: true }));
  });

  it("파일이 없으면 404", async () => {
    setRow();
    readR2Object.mockResolvedValue({ kind: "missing" });
    expect((await call("HEAD")).status).toBe(404);
  });
});
