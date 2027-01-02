import { describe, expect, it } from "vitest";
import { DEFAULT_R2_BUCKET, r2ObjectPath, r2ObjectUrl, r2RestConfig, readR2Object } from "./r2Object";

const config = {
  accountId: "023e105f4ecef8ad9ca31a8372d0c353",
  bucketName: "conflict-view-data",
  apiToken: "test-token",
  tokenEnv: "CLOUDFLARE_R2_API_TOKEN",
};

describe("r2RestConfig", () => {
  it("계정 id와 토큰이 없으면 켜지 않는다", () => {
    expect(r2RestConfig({})).toBeNull();
    expect(r2RestConfig({ CLOUDFLARE_ACCOUNT_ID: "acc" })).toBeNull();
    expect(r2RestConfig({ CLOUDFLARE_D1_API_TOKEN: "tok" })).toBeNull();
  });

  it("전용 토큰이 있으면 그것을, 없으면 D1·전역 토큰 순으로 쓴다", () => {
    expect(
      r2RestConfig({
        CLOUDFLARE_ACCOUNT_ID: "acc",
        CLOUDFLARE_R2_API_TOKEN: "r2",
        CLOUDFLARE_D1_API_TOKEN: "d1",
      })?.tokenEnv,
    ).toBe("CLOUDFLARE_R2_API_TOKEN");
    expect(r2RestConfig({ CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_D1_API_TOKEN: "d1" })?.tokenEnv).toBe(
      "CLOUDFLARE_D1_API_TOKEN",
    );
    expect(r2RestConfig({ CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_API_TOKEN: "api" })?.tokenEnv).toBe(
      "CLOUDFLARE_API_TOKEN",
    );
  });

  it("버킷 이름은 환경변수로 바꿀 수 있고, 없으면 wrangler.jsonc의 기본값", () => {
    expect(r2RestConfig({ CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_API_TOKEN: "t" })?.bucketName).toBe(
      DEFAULT_R2_BUCKET,
    );
    expect(
      r2RestConfig({ CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_API_TOKEN: "t", R2_DATA_BUCKET: "other" })
        ?.bucketName,
    ).toBe("other");
  });
});

describe("R2 객체 주소", () => {
  it("키의 슬래시는 경로 구분자로 남기고 나머지 예약 문자만 인코딩한다(%2F 금지)", () => {
    const key = "official-docs/abc123/0123456789abcdef.pdf";
    expect(r2ObjectPath(key)).toBe(key);
    expect(r2ObjectUrl(config, key)).toBe(
      `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/r2/buckets/conflict-view-data/objects/${key}`,
    );
    expect(r2ObjectPath("a b/한글#1?.pdf")).toBe("a%20b/%ED%95%9C%EA%B8%80%231%3F.pdf");
  });
});

describe("readR2Object", () => {
  const key = "official-docs/abc123/0123456789abcdef.pdf";

  it("200이면 본문 스트림과 길이를 준다", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("%PDF-1.7"));
        controller.close();
      },
    });
    let seenUrl = "";
    let seenAuth = "";
    const read = await readR2Object(config, key, {
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        seenUrl = String(url);
        seenAuth = new Headers(init?.headers).get("authorization") ?? "";
        return new Response(body, {
          status: 200,
          headers: { "content-length": "8", "content-type": "application/pdf" },
        });
      }) as typeof fetch,
    });
    expect(seenUrl).toBe(r2ObjectUrl(config, key));
    expect(seenAuth).toBe("Bearer test-token");
    expect(read.kind).toBe("object");
    if (read.kind !== "object") return;
    expect(read.status).toBe(200);
    expect(read.contentLength).toBe("8");
    expect(read.body).not.toBeNull();
  });

  it("브라우저의 Range를 그대로 넘기고 206·Content-Range를 살린다", async () => {
    let seenRange = "";
    const read = await readR2Object(config, key, {
      range: "bytes=0-1023",
      fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
        seenRange = new Headers(init?.headers).get("range") ?? "";
        return new Response(new Uint8Array(4), {
          status: 206,
          headers: { "content-range": "bytes 0-3/100", "content-length": "4" },
        });
      }) as typeof fetch,
    });
    expect(seenRange).toBe("bytes=0-1023");
    expect(read).toMatchObject({ kind: "object", status: 206, contentRange: "bytes 0-3/100" });
  });

  it("404면 missing(파일이 없다), 그 밖의 실패는 error로 갈라 준다", async () => {
    const missing = await readR2Object(config, key, {
      fetchImpl: (async () =>
        new Response(JSON.stringify({ success: false, errors: [{ code: 10006, message: "not found" }] }), {
          status: 404,
        })) as typeof fetch,
    });
    expect(missing.kind).toBe("missing");

    const denied = await readR2Object(config, key, {
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            success: false,
            errors: [{ code: 10000, message: "Authentication error" }],
          }),
          { status: 403 },
        )) as typeof fetch,
    });
    expect(denied.kind).toBe("error");
    if (denied.kind !== "error") return;
    expect(denied.status).toBe(403);
    expect(denied.message).toContain("Authentication error");
  });

  it("네트워크가 끊기면 status 0 오류로 돌려준다(던지지 않는다)", async () => {
    const read = await readR2Object(config, key, {
      fetchImpl: (async () => {
        throw new Error("ECONNRESET");
      }) as typeof fetch,
    });
    expect(read).toMatchObject({ kind: "error", status: 0 });
  });

  it("timeoutMs가 지나도 응답이 없으면 끊고 status 0 오류로 돌려준다", async () => {
    const started = Date.now();
    const read = await readR2Object(config, key, {
      timeoutMs: 50,
      fetchImpl: ((_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        })) as unknown as typeof fetch,
    });
    expect(read).toMatchObject({ kind: "error", status: 0 });
    if (read.kind !== "error") return;
    expect(read.message).toContain("timeout");
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("timeoutMs가 없으면 fetch에 신호를 걸지 않는다(PDF 스트림은 시한 없이 읽는다)", async () => {
    let signal: AbortSignal | null | undefined = null;
    await readR2Object(config, key, {
      fetchImpl: (async (_url: string, init?: RequestInit) => {
        signal = init?.signal;
        return new Response(null, { status: 404 });
      }) as unknown as typeof fetch,
    });
    expect(signal).toBeUndefined();
  });

  it("metadataOnly면 본문을 받지 않는다", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(4));
      },
      cancel() {
        cancelled = true;
      },
    });
    const read = await readR2Object(config, key, {
      metadataOnly: true,
      fetchImpl: (async () =>
        new Response(body, { status: 200, headers: { "content-length": "4" } })) as typeof fetch,
    });
    expect(read).toMatchObject({ kind: "object", body: null, contentLength: "4" });
    expect(cancelled).toBe(true);
  });
});
