import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CONDITIONAL_DELIVERY_STORAGE_KEY,
  baseConditionalDeliveryState,
  clearConditionalDeliveryState,
  connectConditionalDelivery,
  disconnectConditionalDelivery,
  fetchDeliveryStatus,
  loadConditionalDeliveryState,
  maskEmail,
  newClientKey,
  parseConditionalDelivery,
  reconcileConditionalDelivery,
  refreshConditionalDelivery,
  saveConditionalDeliveryState,
  type ConditionalDeliveryState,
  type ConditionalDeliveryStorage,
} from "@/lib/conditionalAlertDelivery";
import { createConditionalRule, type ConditionalRule } from "@/lib/conditionalAlertRules";

const NOW = 1_800_000_000_000;

function memoryStorage(): ConditionalDeliveryStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

function rule(id: string, enabled = true): ConditionalRule {
  return {
    ...createConditionalRule({
      label: `규칙 ${id}`,
      legs: [{ kind: "strait", straitId: "hormuz", op: "<=", thresholdPct: -20 }],
      now: NOW,
    }),
    id,
    enabled,
  };
}

type Call = { url: string; method: string; body: Record<string, unknown> | null };

function stubApi(handler: (call: Call) => { status?: number; body: Record<string, unknown> }) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call: Call = {
        url: String(input),
        method: init?.method ?? "GET",
        body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
      };
      calls.push(call);
      const res = handler(call);
      return Response.json(res.body, { status: res.status ?? 200 });
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("교차 조건 경보 연결 상태", () => {
  it("저장·불러오기 — 깨진 값은 버리고, 모르는 clientKey는 받지 않는다", () => {
    const storage = memoryStorage();
    expect(loadConditionalDeliveryState(storage)).toBeNull();
    storage.setItem(CONDITIONAL_DELIVERY_STORAGE_KEY, "{broken");
    expect(loadConditionalDeliveryState(storage)).toBeNull();
    expect(parseConditionalDelivery(JSON.stringify({ clientKey: "too-short" }))).toBeNull();

    const state: ConditionalDeliveryState = {
      ...baseConditionalDeliveryState(newClientKey()),
      channel: "email",
      email: "trader@example.com",
      syncedRuleIds: ["r1", "r1", "r2"],
      notice: null,
    };
    expect(state.clientKey).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    saveConditionalDeliveryState(state, storage);
    const loaded = loadConditionalDeliveryState(storage);
    expect(loaded).toEqual({ ...state, syncedRuleIds: ["r1", "r2"] });
    clearConditionalDeliveryState(storage);
    expect(loadConditionalDeliveryState(storage)).toBeNull();
  });

  it("이메일은 가운데를 가린다", () => {
    expect(maskEmail("trader@example.com")).toBe("tr***@example.com");
    expect(maskEmail("a@b.co")).toBe("a***@b.co");
    expect(maskEmail("nope")).toBe("***");
  });

  it("연결하면 켜 둔 규칙만 올리고, 꺼 둔 규칙은 올리지 않는다", async () => {
    const calls = stubApi(() => ({ body: { ok: true } }));
    const state = baseConditionalDeliveryState("client-key-1234567890");
    const res = await connectConditionalDelivery({
      state,
      rules: [rule("r1"), rule("r2", false), rule("r3")],
      channel: "push",
      pushEndpoint: "https://fcm.googleapis.com/fcm/send/abc",
      lang: "ko",
    });
    expect(res.ok).toBe(true);
    expect(res.syncedCount).toBe(2);
    expect(res.state.channel).toBe("push");
    expect(res.state.syncedRuleIds).toEqual(["r1", "r3"]);
    expect(calls.map((call) => call.method)).toEqual(["POST", "POST"]);
    expect(calls[0]!.url).toBe("/api/conditional-alerts");
    expect(calls[0]!.body).toMatchObject({
      clientKey: "client-key-1234567890",
      channel: "push",
      pushEndpoint: "https://fcm.googleapis.com/fcm/send/abc",
      email: null,
      lang: "ko",
    });
    expect((calls[0]!.body!.rule as Record<string, unknown>).id).toBe("r1");
    expect((calls[0]!.body!.rule as Record<string, unknown>).enabled).toBe(true);
  });

  it("규칙이 없으면 연결하지 않는다", async () => {
    const calls = stubApi(() => ({ body: { ok: true } }));
    const res = await connectConditionalDelivery({
      state: baseConditionalDeliveryState("client-key-1234567890"),
      rules: [rule("r1", false)],
      channel: "email",
      email: "a@b.co",
      lang: "ko",
    });
    expect(res.ok).toBe(false);
    expect(res.error).toBe("no_rules");
    expect(calls).toHaveLength(0);
  });

  it("한도(limit_reached)에 걸리면 일부만 올라간 상태를 정직하게 돌려준다", async () => {
    let n = 0;
    stubApi(() => {
      n += 1;
      return n === 1 ? { body: { ok: true } } : { status: 409, body: { ok: false, error: "limit_reached" } };
    });
    const res = await connectConditionalDelivery({
      state: baseConditionalDeliveryState("client-key-1234567890"),
      rules: [rule("r1"), rule("r2")],
      channel: "email",
      email: "a@b.co",
      lang: "en",
    });
    expect(res.ok).toBe(false);
    expect(res.error).toBe("limit_reached");
    expect(res.state.syncedRuleIds).toEqual(["r1"]);
  });

  it("채널을 바꾸면 이전 채널 구독을 먼저 내린다", async () => {
    const calls = stubApi(() => ({ body: { ok: true } }));
    const prev: ConditionalDeliveryState = {
      ...baseConditionalDeliveryState("client-key-1234567890"),
      channel: "push",
      pushEndpoint: "https://fcm.googleapis.com/fcm/send/abc",
      syncedRuleIds: ["r1"],
    };
    const res = await connectConditionalDelivery({
      state: prev,
      rules: [rule("r1")],
      channel: "email",
      email: "trader@example.com",
      lang: "ko",
    });
    expect(res.ok).toBe(true);
    expect(calls[0]).toMatchObject({ url: "/api/conditional-alerts", method: "DELETE" });
    expect(calls[0]!.body).toMatchObject({ clientKey: "client-key-1234567890" });
    expect(calls[1]).toMatchObject({ method: "POST" });
    expect(calls[1]!.body).toMatchObject({ channel: "email", email: "trader@example.com" });
    expect(res.state.email).toBe("trader@example.com");
    expect(res.state.pushEndpoint).toBeNull();
  });

  it("규칙을 새로 켜면 올리고, 끄면 내린다", async () => {
    const calls = stubApi(() => ({ body: { ok: true } }));
    const state: ConditionalDeliveryState = {
      ...baseConditionalDeliveryState("client-key-1234567890"),
      channel: "email",
      email: "trader@example.com",
      syncedRuleIds: ["r1"],
    };
    const next = await reconcileConditionalDelivery(state, [rule("r1", false), rule("r2", true)], "ko");
    expect(next.syncedRuleIds).toEqual(["r2"]);
    const added = calls.find((call) => call.method === "POST")!;
    expect(added.body).toMatchObject({ email: "trader@example.com" });
    expect((added.body!.rule as Record<string, unknown>).id).toBe("r2");
    const removed = calls.find((call) => call.method === "DELETE")!;
    expect(removed.body).toMatchObject({ ruleId: "r1", channel: "email" });
  });

  it("서버에서 해지됐으면 끊김을 알리고 스스로 다시 올리지 않는다", async () => {
    stubApi(() => ({ body: { ok: true, subscriptions: [] } }));
    const state: ConditionalDeliveryState = {
      ...baseConditionalDeliveryState("client-key-1234567890"),
      channel: "email",
      email: "trader@example.com",
      syncedRuleIds: ["r1"],
    };
    const next = await refreshConditionalDelivery(state);
    expect(next).toMatchObject({ channel: null, pushEndpoint: null, syncedRuleIds: [], notice: "unsubscribed" });
    expect(next.email).toBe("trader@example.com");
  });

  it("서버 목록과 동기화한다 — 목록에 있는 규칙 id만 남긴다", async () => {
    const calls = stubApi(() => ({
      body: {
        ok: true,
        subscriptions: [
          { ruleId: "r1", channel: "push" },
          { ruleId: "r3", channel: "push" },
        ],
      },
    }));
    const state: ConditionalDeliveryState = {
      ...baseConditionalDeliveryState("client-key-1234567890"),
      channel: "push",
      pushEndpoint: "https://fcm.googleapis.com/fcm/send/abc",
      syncedRuleIds: ["r1", "r2"],
    };
    const next = await refreshConditionalDelivery(state);
    expect(next.syncedRuleIds).toEqual(["r1", "r3"]);
    expect(next.channel).toBe("push");
    expect(calls[0]!.url).toBe("/api/conditional-alerts?clientKey=client-key-1234567890");
    expect(await fetchDeliveryStatus("client-key-1234567890")).toEqual({ ok: true, ruleIds: ["r1", "r3"] });
  });

  it("연결을 끊으면 서버 구독을 모두 내리고 채널을 비운다", async () => {
    const calls = stubApi(() => ({ body: { ok: true } }));
    const state: ConditionalDeliveryState = {
      ...baseConditionalDeliveryState("client-key-1234567890"),
      channel: "push",
      pushEndpoint: "https://fcm.googleapis.com/fcm/send/abc",
      syncedRuleIds: ["r1"],
    };
    const next = await disconnectConditionalDelivery(state);
    expect(calls).toEqual([
      { url: "/api/conditional-alerts", method: "DELETE", body: { clientKey: "client-key-1234567890", ruleId: undefined, channel: undefined } },
    ]);
    expect(next).toMatchObject({ channel: null, pushEndpoint: null, syncedRuleIds: [], notice: null });
  });
});
