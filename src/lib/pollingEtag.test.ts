import { describe, expect, it } from "vitest";
import { contentEtag, etagMatches, jsonWithContentEtag } from "@/lib/pollingEtag";

describe("contentEtag", () => {
  it("내용이 같으면 키 순서가 달라도 같은 지문이다", () => {
    const a = contentEtag({ events: [{ id: "1", lat: 1 }], status: "ok" });
    const b = contentEtag({ status: "ok", events: [{ lat: 1, id: "1" }] });
    expect(a).toBe(b);
    expect(a.startsWith('W/"')).toBe(true);
  });

  it("내용이 바뀌면 지문이 바뀐다", () => {
    expect(contentEtag({ status: "ok", n: 1 })).not.toBe(contentEtag({ status: "ok", n: 2 }));
  });

  it("omitKeys는 응답마다 달라지는 껍데기(fetchedAt)를 지문에서 뺀다", () => {
    const a = contentEtag({ fetchedAt: "2026-12-21T01:00:00Z", events: [1, 2] }, ["fetchedAt"]);
    const b = contentEtag({ fetchedAt: "2026-12-21T01:00:15Z", events: [1, 2] }, ["fetchedAt"]);
    expect(a).toBe(b);
    expect(a).not.toBe(contentEtag({ fetchedAt: "2026-12-21T01:00:00Z", events: [1, 2] }));
  });
});

describe("etagMatches", () => {
  it("약한 비교 — W/ 접두를 무시한다", () => {
    expect(etagMatches('W/"abc"', 'W/"abc"')).toBe(true);
    expect(etagMatches('"abc"', 'W/"abc"')).toBe(true);
    expect(etagMatches('W/"abc"', '"abc"')).toBe(true);
  });

  it("여러 값이 쉼표로 이어져도 그중 하나면 맞는다", () => {
    expect(etagMatches('W/"old", W/"abc"', 'W/"abc"')).toBe(true);
    expect(etagMatches('W/"old", W/"zzz"', 'W/"abc"')).toBe(false);
    expect(etagMatches("*", 'W/"abc"')).toBe(true);
    expect(etagMatches(null, 'W/"abc"')).toBe(false);
  });
});

describe("jsonWithContentEtag", () => {
  const payload = { fetchedAt: "2026-12-21T01:00:00Z", events: [{ id: "a" }], status: "ok" };

  it("ETag를 붙여 200 JSON을 돌려준다", async () => {
    const res = jsonWithContentEtag(new Request("https://example.test/api/x"), payload, {
      headers: { "Cache-Control": "public, s-maxage=10" },
      omitKeys: ["fetchedAt"],
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("etag")).toBe(contentEtag(payload, ["fetchedAt"]));
    expect(res.headers.get("cache-control")).toContain("s-maxage=10");
    expect(await res.json()).toEqual(payload);
  });

  it("If-None-Match가 지문과 같으면 본문 없는 304 — 같은 캐시 헤더를 싣는다", async () => {
    const etag = contentEtag(payload, ["fetchedAt"]);
    const req = new Request("https://example.test/api/x", {
      headers: { "If-None-Match": etag },
    });
    const res = jsonWithContentEtag(req, payload, {
      headers: { "Cache-Control": "public, s-maxage=10" },
      omitKeys: ["fetchedAt"],
    });
    expect(res.status).toBe(304);
    expect(res.headers.get("etag")).toBe(etag);
    expect(res.headers.get("cache-control")).toContain("s-maxage=10");
    expect(await res.text()).toBe("");
  });

  it("fetchedAt만 다른 응답은 304가 된다", async () => {
    const etag = contentEtag(payload, ["fetchedAt"]);
    const next = { ...payload, fetchedAt: "2026-12-21T01:00:15Z" };
    const req = new Request("https://example.test/api/x", { headers: { "If-None-Match": etag } });
    const res = jsonWithContentEtag(req, next, { omitKeys: ["fetchedAt"] });
    expect(res.status).toBe(304);
  });

  it("If-None-Match가 다르면 200으로 본문을 준다", async () => {
    const req = new Request("https://example.test/api/x", { headers: { "If-None-Match": 'W/"old"' } });
    const res = jsonWithContentEtag(req, payload, { omitKeys: ["fetchedAt"] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(payload);
  });
});
