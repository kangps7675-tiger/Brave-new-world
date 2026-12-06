import { describe, expect, it } from "vitest";
import { createRippleService, RIPPLE_MAX_PER_HOUR } from "./koreaRippleService";
import type { RippleEvent } from "./koreaRipple";

const ev = (id: string): RippleEvent => ({ id, title: "t", source: "s", link: "https://x.test/", theater: "middle-east", pubDate: "2026-12-07T00:00:00Z" });
const good = JSON.stringify({ lenses: [{ kind: "economic", premise: "가정", facts: [{ text: "비중은 61.8%다.", refs: ["energy.crude.me_share.2026_ytd"] }], gain: null, risk: null, watch: "신호" }] });

describe("파장 초안 서비스", () => {
  it("같은 사건은 캐시에서 주고, 동시에 와도 한 번만 만든다", async () => {
    let calls = 0;
    const svc = createRippleService(async () => (calls++, { ok: true, text: good, model: "m" }));
    const [a, b] = await Promise.all([svc(ev("a")), svc(ev("a"))]);
    expect(calls).toBe(1);
    expect(a.status).toBe("ok");
    expect(b.status).toBe("ok");
    const c = await svc(ev("a"));
    expect(c.status === "ok" && c.cached).toBe(true);
    expect(calls).toBe(1);
  });
  it("LLM 실패·쓸 수 없는 응답·시간당 상한은 unavailable", async () => {
    expect((await createRippleService(async () => ({ ok: false, error: "x" }))(ev("a")))).toEqual({ status: "unavailable", reason: "llm-failed" });
    expect((await createRippleService(async () => ({ ok: true, text: "몰라요", model: "m" }))(ev("a")))).toEqual({ status: "unavailable", reason: "no-draft" });
    const svc = createRippleService(async () => ({ ok: false, error: "x" }));
    for (let i = 0; i < RIPPLE_MAX_PER_HOUR; i++) await svc(ev(`e${i}`));
    expect(await svc(ev("over"))).toEqual({ status: "unavailable", reason: "capped" });
  });
});
