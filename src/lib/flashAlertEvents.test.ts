import { beforeEach, describe, expect, it } from "vitest";
import {
  EVENT_MEMORY_BREAKING_MS,
  EVENT_MEMORY_MARKET_MS,
  hasRecentEventAlert,
  rememberEventAlert,
  resetEventMemory,
} from "./flashAlertEvents";
import { pushFlashAlert, resetFlashAlert } from "./flashAlert";

const T0 = 1_800_000_000_000;

describe("같은 사건은 알림 한 번", () => {
  beforeEach(() => {
    resetEventMemory();
    resetFlashAlert();
  });

  it("제목이 같으면 6시간 안에는 다시 막고 지나면 푼다", () => {
    const a = { kind: "breaking" as const, title: "Iran strikes tanker near Hormuz" };
    rememberEventAlert(a, T0);
    expect(hasRecentEventAlert(a, T0 + 60_000)).toBe(true);
    expect(hasRecentEventAlert(a, T0 + EVENT_MEMORY_BREAKING_MS + 1)).toBe(false);
  });

  it("다른 매체가 제목을 달리해 낸 같은 사건을 막는다", () => {
    rememberEventAlert({ kind: "breaking", title: "Iranian missile hits tanker near Strait of Hormuz" }, T0);
    expect(
      hasRecentEventAlert({ kind: "breaking", title: "Tanker struck by Iranian missile in Hormuz strait, crew evacuated" }, T0 + 5 * 60_000),
    ).toBe(true);
  });

  it("한국어 제목의 조사만 다른 같은 사건을 막는다", () => {
    rememberEventAlert({ kind: "breaking", title: "이란, 호르무즈 해협서 유조선 미사일 공격" }, T0);
    expect(
      hasRecentEventAlert({ kind: "breaking", title: "호르무즈 해협에서 유조선이 이란 미사일 공격 받아" }, T0 + 60_000),
    ).toBe(true);
  });

  it("가까운 좌표에서 낱말이 어느 정도 겹치면 같은 사건이다", () => {
    rememberEventAlert({ kind: "breaking", title: "Explosion rocks Kharkiv overnight", lat: 49.99, lng: 36.23 }, T0);
    expect(
      hasRecentEventAlert({ kind: "breaking", title: "Kharkiv explosion: drones blamed", lat: 50.0, lng: 36.2 }, T0 + 1000),
    ).toBe(true);
  });

  it("다른 사건은 막지 않는다", () => {
    rememberEventAlert({ kind: "breaking", title: "Iranian missile hits tanker near Strait of Hormuz" }, T0);
    expect(hasRecentEventAlert({ kind: "breaking", title: "Russia launches drone barrage on Odesa port" }, T0 + 1000)).toBe(false);
    expect(
      hasRecentEventAlert({ kind: "breaking", title: "Explosion rocks Kharkiv", lat: 49.99, lng: 36.23 }, T0 + 1000),
    ).toBe(false);
  });

  it("시장 알림은 질문이 같을 때만 같고 1시간 뒤에는 다시 울린다", () => {
    const m = { kind: "surge" as const, title: "Will Iran close the Strait of Hormuz in 2026?" };
    rememberEventAlert(m, T0);
    expect(hasRecentEventAlert({ ...m, kind: "drop" }, T0 + 1000)).toBe(true);
    expect(hasRecentEventAlert({ kind: "surge", title: "Will Iran close the Strait of Hormuz by June?" }, T0 + 1000)).toBe(false);
    expect(hasRecentEventAlert(m, T0 + EVENT_MEMORY_MARKET_MS + 1)).toBe(false);
  });

  it("pushFlashAlert는 같은 사건의 두 번째 속보를 돌려주지 않는다", () => {
    const first = pushFlashAlert({ kind: "breaking", title: "Iranian missile hits tanker near Strait of Hormuz", source: "A" }, T0);
    const second = pushFlashAlert(
      { kind: "breaking", title: "Tanker struck by Iranian missile in Hormuz strait, crew evacuated", source: "B" },
      T0 + 10 * 60_000,
    );
    const third = pushFlashAlert({ kind: "breaking", title: "Russia launches drone barrage on Odesa port", source: "C" }, T0 + 11 * 60_000);
    expect(first).not.toBeNull();
    expect(second).toBeNull();
    expect(third).not.toBeNull();
  });
});
