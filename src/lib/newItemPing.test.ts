import { describe, expect, it } from "vitest";
import {
  createPingTracker,
  HEAT_PING_LIFE_MS,
  PING_GAP_MS,
  PING_LIFE_MS,
  PING_QUEUE_MAX,
  ringFrame,
  type PingPoint,
} from "./newItemPing";

const pt = (id: string, fresh: 0 | 1 = 1): PingPoint => ({ id, lat: 10, lng: 20, color: "#f00", fresh });

describe("새 속보 고리", () => {
  it("처음 받은 목록은 기준선이라 울리지 않고, 그 뒤 새로 들어온 것만 울린다", () => {
    const t = createPingTracker();
    t.ingest([pt("a"), pt("b")]);
    expect(t.take(1_000)).toBeNull();
    t.ingest([pt("a"), pt("b"), pt("c")]);
    expect(t.take(2_000)?.id).toBe("c");
  });

  it("오래된 점이 뒤늦게 끼어도 울리지 않는다", () => {
    const t = createPingTracker();
    t.ingest([pt("a")]);
    t.ingest([pt("a"), pt("old", 0)]);
    expect(t.take(1_000)).toBeNull();
  });

  it("한 번에 하나씩 간격을 두고, 몰리면 대기 상한까지만 둔다", () => {
    const t = createPingTracker();
    t.ingest([pt("a")]);
    t.ingest([pt("a"), ...Array.from({ length: 10 }, (_, i) => pt(`n${i}`))]);
    expect(t.pending()).toBe(PING_QUEUE_MAX);
    expect(t.take(0)?.id).toBe("n0");
    expect(t.take(PING_GAP_MS - 1)).toBeNull();
    expect(t.take(PING_GAP_MS)?.id).toBe("n1");
  });

  it("같은 점은 다시 울리지 않고, 비우면 쌓인 대기가 사라진다", () => {
    const t = createPingTracker();
    t.ingest([pt("a")]);
    t.ingest([pt("a"), pt("b")]);
    t.ingest([pt("a"), pt("b")]);
    expect(t.pending()).toBe(1);
    t.clear();
    expect(t.take(5_000)).toBeNull();
  });

  it("고리는 커지며 옅어지다 수명이 끝나면 사라진다", () => {
    const start = ringFrame(0)!;
    const mid = ringFrame(PING_LIFE_MS / 2)!;
    expect(mid.radius).toBeGreaterThan(start.radius);
    expect(mid.opacity).toBeLessThan(start.opacity);
    expect(ringFrame(PING_LIFE_MS)).toBeNull();
  });
});

describe("새 위성 열점 고리", () => {
  const heat = (id: string): PingPoint => ({
    id: `heat-${id}`,
    lat: 1,
    lng: 2,
    color: "#f90",
    fresh: 1,
    kind: "heat",
  });

  it("열점 고리는 0.8초만 살고, 같은 시간에 더 작게 퍼진다", () => {
    expect(ringFrame(HEAT_PING_LIFE_MS - 1, "heat")).not.toBeNull();
    expect(ringFrame(HEAT_PING_LIFE_MS, "heat")).toBeNull();
    // 같은 진행률에서 열점 고리가 속보 고리보다 작다 — 지도가 불꽃으로 가득한 층이라서다
    expect(ringFrame(HEAT_PING_LIFE_MS / 2, "heat")!.radius).toBeLessThan(
      ringFrame(PING_LIFE_MS / 2, "alert")!.radius,
    );
    expect(HEAT_PING_LIFE_MS).toBeLessThan(PING_LIFE_MS);
  });

  it("처음 받은 열점 목록은 기준선이라 울리지 않고, 다음 갱신에서 늘어난 것만 울린다", () => {
    const t = createPingTracker({ maxNewPerBatch: 3 });
    t.ingest([heat("a"), heat("b")]);
    expect(t.take(1_000)).toBeNull();
    t.ingest([heat("a"), heat("b"), heat("c")]);
    expect(t.take(2_000)?.id).toBe("heat-c");
  });

  it("한 번에 너무 많이 늘면 화면을 옮겨 새로 받은 것으로 보고 울리지 않는다", () => {
    const t = createPingTracker({ maxNewPerBatch: 3 });
    t.ingest([heat("a")]);
    t.ingest([heat("a"), heat("b"), heat("c"), heat("d"), heat("e")]);
    expect(t.take(1_000)).toBeNull();
    // 그 묶음은 이미 기준선에 들어갔으므로 다시 울리지 않는다
    t.ingest([heat("a"), heat("b"), heat("c"), heat("d"), heat("e"), heat("f")]);
    expect(t.take(2_000)?.id).toBe("heat-f");
  });

  it("좌표가 없는 점은 세지도 울리지도 않는다", () => {
    const t = createPingTracker();
    t.ingest([heat("a")]);
    t.ingest([heat("a"), { ...heat("bad"), lat: Number.NaN }]);
    expect(t.take(1_000)).toBeNull();
  });
});
