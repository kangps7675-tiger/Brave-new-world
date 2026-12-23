import { afterEach, describe, expect, it } from "vitest";
import {
  AUTO_ALERT_TOGGLE_QUIET_MS,
  EMPTY_AUTO_ALERT_BASELINE,
  isUserLayerToggleQuiet,
  markUserLayerToggle,
  resetUserLayerToggleClock,
  resolveAutoAlertKeys,
  userLayerToggleCount,
} from "@/lib/autoAlertBaseline";

afterEach(() => resetUserLayerToggleClock());

describe("자동 경보 기준선", () => {
  it("첫 스냅샷은 경보가 아니라 기준선이다", () => {
    const r = resolveAutoAlertKeys(EMPTY_AUTO_ALERT_BASELINE, ["ex-1", "ex-2"], { now: 1 });
    expect(r.seeded).toBe(true);
    expect(r.fresh).toEqual([]);
    expect([...r.seen].sort()).toEqual(["ex-1", "ex-2"]);
  });

  it("이후에 진짜로 새로 들어온 키만 경보다", () => {
    const first = resolveAutoAlertKeys(EMPTY_AUTO_ALERT_BASELINE, ["a"], { now: 1 });
    const second = resolveAutoAlertKeys(
      { seen: first.seen, count: first.count },
      ["a", "b"],
      { now: 2, quiet: false },
    );
    expect(second.seeded).toBe(false);
    expect(second.fresh).toEqual(["b"]);
  });

  it("레이어를 켜서 0건 → N건으로 채워진 첫 스냅샷은 기준선만 — 체크 한 번에 양피지가 뜨지 않는다", () => {
    // 레이어 OFF: 피드를 안 불러 0건
    const off = resolveAutoAlertKeys(EMPTY_AUTO_ALERT_BASELINE, [], { now: 1, quiet: false });
    expect(off.count).toBe(0);
    // 체크박스 ON → 첫 페이로드
    const on = resolveAutoAlertKeys({ seen: off.seen, count: off.count }, ["ex-9"], {
      now: 2,
      quiet: false,
    });
    expect(on.seeded).toBe(true);
    expect(on.fresh).toEqual([]);
    // 그 다음에 새로 생긴 것은 정상 경보
    const later = resolveAutoAlertKeys({ seen: on.seen, count: on.count }, ["ex-9", "ex-10"], {
      now: 3,
      quiet: false,
    });
    expect(later.fresh).toEqual(["ex-10"]);
  });

  it("방금 체크박스를 만졌으면 새 키도 조용히 기준선에 넣는다", () => {
    markUserLayerToggle(1_000);
    const r = resolveAutoAlertKeys({ seen: new Set(["a"]), count: 1 }, ["a", "b"], {
      now: 1_000 + AUTO_ALERT_TOGGLE_QUIET_MS - 1,
    });
    expect(r.seeded).toBe(true);
    expect(r.fresh).toEqual([]);
    expect(r.seen.has("b")).toBe(true);
  });

  it("조용한 구간이 지나면 다시 새 키를 경보로 읽는다", () => {
    markUserLayerToggle(1_000);
    const r = resolveAutoAlertKeys({ seen: new Set(["a"]), count: 1 }, ["a", "b"], {
      now: 1_000 + AUTO_ALERT_TOGGLE_QUIET_MS + 1,
    });
    expect(r.seeded).toBe(false);
    expect(r.fresh).toEqual(["b"]);
  });

  it("띄울 수 없는 상태(commit=false)에서는 새 키를 '봤다'로 확정하지 않는다", () => {
    const r = resolveAutoAlertKeys({ seen: new Set(["a"]), count: 1 }, ["a", "b"], {
      now: 5,
      quiet: false,
      commit: false,
    });
    expect(r.fresh).toEqual(["b"]);
    expect(r.seen.has("b")).toBe(false);
  });

  it("조작 횟수는 사용자 조작마다 늘어난다 — 패널 체크 여부 판정에 쓴다", () => {
    expect(userLayerToggleCount()).toBe(0);
    markUserLayerToggle(10);
    markUserLayerToggle(20);
    expect(userLayerToggleCount()).toBe(2);
    expect(isUserLayerToggleQuiet(20 + 10)).toBe(true);
  });

  it("조작한 적이 없으면 조용한 구간도 없다", () => {
    expect(isUserLayerToggleQuiet(1)).toBe(false);
  });
});
