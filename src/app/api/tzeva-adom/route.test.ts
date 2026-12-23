import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/tzeva-adom/route";

describe("GET /api/tzeva-adom — 시드 응답도 ETag로 변경 없음을 알린다", () => {
  it("첫 요청은 ETag를 싣고, 같은 ETag면 304", async () => {
    const first = await GET(new Request("https://example.test/api/tzeva-adom"));
    expect(first.status).toBe(200);
    const etag = first.headers.get("etag");
    expect(etag).toBeTruthy();

    const second = await GET(
      new Request("https://example.test/api/tzeva-adom", {
        headers: { "If-None-Match": etag! },
      }),
    );
    expect(second.status).toBe(304);
    expect(await second.text()).toBe("");
  });
});
