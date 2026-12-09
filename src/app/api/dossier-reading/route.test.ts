import { beforeEach, describe, expect, it, vi } from "vitest";

const loadCorpus = vi.fn();
vi.mock("@/lib/deepReport/corpus", () => ({ loadCorpus: () => loadCorpus() }));

import { POST } from "./route";

const req = (body: unknown) => new Request("http://x/api/dossier-reading", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": `9.9.9.${Math.floor(Math.random() * 250)}` } });

describe("POST /api/dossier-reading", () => {
  beforeEach(() => loadCorpus.mockReset());

  it("질의가 너무 짧으면 400", async () => {
    expect((await POST(req({ q: "짧음" }))).status).toBe(400);
  });

  it("연구기관 피드를 하나도 못 받으면 「관련 글 없음」이 아니라 unavailable로 밝힌다", async () => {
    loadCorpus.mockResolvedValue({ items: [], ok: 0, total: 40 });
    const body = (await (await POST(req({ q: "Russian forces claim capture of Orikhiv in Zaporizhia region" }))).json()) as { state: string };
    expect(body.state).toBe("unavailable");
  });

  it("받았지만 맞는 글이 없으면 ok와 빈 목록", async () => {
    loadCorpus.mockResolvedValue({ items: [], ok: 3, total: 40 });
    const body = (await (await POST(req({ q: "Russian forces claim capture of Orikhiv in Zaporizhia region" }))).json()) as { state: string; items: unknown[] };
    expect(body).toMatchObject({ state: "ok", items: [] });
  });
});
