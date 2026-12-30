import { describe, expect, it } from "vitest";
import {
  FLASH_STARS_MAX,
  emptyFlashStarState,
  parseFlashStarState,
  syncStarOn,
  toggleFlashStar,
} from "./flashStars";

const KEY = "a1b2c3d4e5f6a7b8c9d0e1f2";

describe("toggleFlashStar", () => {
  it("켜고 끈다", () => {
    const s0 = emptyFlashStarState(KEY);
    const on = toggleFlashStar(s0, { id: "a", title: "제목", url: "https://x.test/a" }, 10);
    expect(on.changed).toBe("added");
    expect(on.state.items[0]).toMatchObject({ id: "a", url: "https://x.test/a", at: 10 });
    const off = toggleFlashStar(on.state, { id: "a", title: "제목" }, 20);
    expect(off.changed).toBe("removed");
    expect(off.state.items).toHaveLength(0);
  });
  it("열 개가 차면 새 별표를 달지 않는다", () => {
    let s = emptyFlashStarState(KEY);
    for (let i = 0; i < FLASH_STARS_MAX; i += 1) s = toggleFlashStar(s, { id: `n${i}`, title: "t" }, i).state;
    const over = toggleFlashStar(s, { id: "extra", title: "t" }, 99);
    expect(over.changed).toBe("limit");
    expect(over.state.items).toHaveLength(FLASH_STARS_MAX);
  });
  it("http가 아닌 주소는 버린다", () => {
    const r = toggleFlashStar(emptyFlashStarState(KEY), { id: "a", title: "t", url: "javascript:alert(1)" }, 1);
    expect(r.state.items[0]!.url).toBeNull();
  });
});

describe("parseFlashStarState", () => {
  it("깨진 값은 null", () => {
    expect(parseFlashStarState("{")).toBeNull();
    expect(parseFlashStarState(JSON.stringify({ version: 9, clientKey: KEY, items: [] }))).toBeNull();
    expect(parseFlashStarState(JSON.stringify({ version: 1, clientKey: "x", items: [] }))).toBeNull();
  });
  it("중복과 깨진 줄을 거른다", () => {
    const raw = JSON.stringify({
      version: 1,
      clientKey: KEY,
      items: [{ id: "a", title: "t", at: 1 }, { id: "a", title: "t", at: 2 }, { id: "", title: "t" }, 7],
    });
    expect(parseFlashStarState(raw)!.items).toHaveLength(1);
  });
});

describe("syncStarOn", () => {
  const star = { id: "a", title: "t", url: null, at: 1 };
  it("푸시 권한이 없으면 서버를 부르지 않고 local", async () => {
    let called = 0;
    const out = await syncStarOn(
      emptyFlashStarState(KEY),
      star,
      "ko",
      async () => ({ ok: false, reason: "denied" }),
      (async () => {
        called += 1;
        return new Response("{}");
      }) as unknown as typeof fetch,
    );
    expect(out).toBe("local");
    expect(called).toBe(0);
  });
  it("권한이 있으면 올리고 synced, 409는 limit", async () => {
    const ok = await syncStarOn(emptyFlashStarState(KEY), star, "ko", async () => ({ ok: true, endpoint: "https://fcm.googleapis.com/x" }), (async () => new Response("{}", { status: 200 })) as unknown as typeof fetch);
    expect(ok).toBe("synced");
    const lim = await syncStarOn(emptyFlashStarState(KEY), star, "ko", async () => ({ ok: true, endpoint: "https://fcm.googleapis.com/x" }), (async () => new Response("{}", { status: 409 })) as unknown as typeof fetch);
    expect(lim).toBe("limit");
  });
});
