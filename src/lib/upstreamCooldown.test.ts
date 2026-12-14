import { afterEach, describe, expect, it } from "vitest";
import {
  BLOCKED_COOLDOWN_MS,
  NETWORK_COOLDOWN_MS,
  RATE_LIMIT_COOLDOWN_MS,
  cooldownForStatus,
  coolingDown,
  describeCooldown,
  noteUpstreamFailure,
  noteUpstreamSuccess,
  resetUpstreamCooldowns,
  upstreamKey,
} from "./upstreamCooldown";

describe("상류 쿨다운", () => {
  afterEach(() => resetUpstreamCooldowns());

  it("403은 길게, 429는 짧게 쉰다", () => {
    expect(cooldownForStatus(403)).toBe(BLOCKED_COOLDOWN_MS);
    expect(cooldownForStatus(429)).toBe(RATE_LIMIT_COOLDOWN_MS);
    expect(cooldownForStatus(500)).toBeNull();
    expect(cooldownForStatus(null)).toBeNull();
  });

  it("쿨다운이 끝나면 다시 부를 수 있다", () => {
    const now = 1_000_000;
    noteUpstreamFailure("asaninst.org", { status: 403, now });
    expect(coolingDown("asaninst.org", now + 1_000)).not.toBeNull();
    expect(coolingDown("asaninst.org", now + BLOCKED_COOLDOWN_MS + 1)).toBeNull();
  });

  it("성공하면 기억을 지운다", () => {
    noteUpstreamFailure("example.org", { status: 403, now: 0 });
    expect(coolingDown("example.org", 1)).not.toBeNull();
    noteUpstreamSuccess("example.org");
    expect(coolingDown("example.org", 1)).toBeNull();
  });

  it("5xx·연결 실패는 쿨다운을 걸지 않는다 — 다음 요청이 다시 시도해야 한다", () => {
    expect(noteUpstreamFailure("example.org", { status: 502 }).entered).toBe(false);
    expect(noteUpstreamFailure("example.org", { status: null }).entered).toBe(false);
    expect(coolingDown("example.org")).toBeNull();
  });

  it("네트워크 장애(kind: network)는 짧게 쉰다 — 요청마다 25초를 버리지 않게", () => {
    const now = 1_000_000;
    expect(noteUpstreamFailure("opensky-network.org", { status: null, kind: "network", now }).entered).toBe(true);
    expect(coolingDown("opensky-network.org", now + 1_000)).not.toBeNull();
    expect(coolingDown("opensky-network.org", now + NETWORK_COOLDOWN_MS + 1)).toBeNull();
    // 상태 코드가 있으면 상태 기준 쿨다운이 이긴다(403 은 몇 시간)
    expect(
      noteUpstreamFailure("opensky-network.org", { status: 403, kind: "network", now }).entry?.until,
    ).toBe(now + BLOCKED_COOLDOWN_MS);
  });

  it("주소는 호스트로 묶는다", () => {
    expect(upstreamKey("https://en.asaninst.org/contents/x/")).toBe("en.asaninst.org");
    expect(upstreamKey("not a url")).toBe("not a url");
  });

  it("안내 문구에 남은 시간을 적는다", () => {
    const entry = noteUpstreamFailure("example.org", { status: 403, now: 0 }).entry!;
    expect(describeCooldown(entry, 0)).toContain("403");
    expect(describeCooldown(entry, 0)).toContain("360");
  });
});
