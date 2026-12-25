import { describe, expect, it } from "vitest";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import type { VerdictFlip } from "@/lib/news/verdictFlip";
import {
  RING_TOTAL_MS,
  UPGRADE_FRESH_MS,
  UPGRADE_QUEUE_MAX,
  burstRings,
  formatUpgradeSince,
  isVerdictUpgrade,
  pickVerdictUpgrades,
  upgradeKey,
  upgradeTier,
} from "@/lib/verdictUpgradeBurst";

const NOW = 1_800_000_000_000;

function flip(from: FlashVerdict, to: FlashVerdict, ageMs = 1_000): VerdictFlip {
  return { from, to, observedAt: NOW - ageMs };
}
const item = (id: string, over: Partial<{ at: number; lat: number; lng: number }> = {}) => ({
  id,
  title: `제목 ${id}`,
  at: NOW - 200_000,
  lat: 33.2,
  lng: 126.5,
  ...over,
});

describe("판정 승급 판별", () => {
  it("순위가 오른 것만 승급이다", () => {
    expect(isVerdictUpgrade("solo", "likely")).toBe(true);
    expect(isVerdictUpgrade("nodata", "confirmed")).toBe(true);
    expect(isVerdictUpgrade("confirmed", "likely")).toBe(false);
    expect(isVerdictUpgrade("likely", "likely")).toBe(false);
  });

  it("확인까지 오르면 크게, 유력까지면 보통이다", () => {
    expect(upgradeTier("confirmed")).toBe("big");
    expect(upgradeTier("likely")).toBe("up");
  });

  it("내려간 판정과 오래된 감지는 고르지 않는다", () => {
    const flips = new Map<string, VerdictFlip>([
      ["down", flip("confirmed", "likely")],
      ["old", flip("likely", "confirmed", UPGRADE_FRESH_MS + 1)],
      ["ok", flip("likely", "confirmed")],
    ]);
    const picked = pickVerdictUpgrades(flips, [item("down"), item("old"), item("ok")], new Set(), NOW);
    expect(picked.map((p) => p.id)).toEqual(["ok"]);
    expect(picked[0]).toMatchObject({ tier: "big", from: "likely", to: "confirmed", lat: 33.2, lng: 126.5 });
  });

  it("이미 띄운 승급은 다시 고르지 않고, 목록에 없는 사건도 버린다", () => {
    const flips = new Map<string, VerdictFlip>([
      ["a", flip("solo", "likely")],
      ["ghost", flip("solo", "likely")],
    ]);
    const done = new Set([upgradeKey("a", "likely")]);
    expect(pickVerdictUpgrades(flips, [item("a")], done, NOW)).toEqual([]);
  });

  it("높은 판정이 먼저고 상한을 넘기면 자른다", () => {
    const flips = new Map<string, VerdictFlip>();
    const items = [] as ReturnType<typeof item>[];
    ["a", "b", "c", "d"].forEach((id, i) => {
      flips.set(id, flip("solo", i === 3 ? "confirmed" : "likely", 4_000 - i * 500));
      items.push(item(id));
    });
    const picked = pickVerdictUpgrades(flips, items, new Set(), NOW);
    expect(picked).toHaveLength(UPGRADE_QUEUE_MAX);
    expect(picked[0].id).toBe("d");
  });

  it("좌표가 없으면 링용 좌표를 비우고, 올라온 시각 간격은 양수일 때만 말한다", () => {
    const flips = new Map<string, VerdictFlip>([["a", flip("solo", "likely")]]);
    const [p] = pickVerdictUpgrades(flips, [item("a", { lat: Number.NaN, at: NOW + 5_000 })], new Set(), NOW);
    expect(p.lat).toBeNull();
    expect(p.lng).toBeNull();
    expect(p.sinceMs).toBeNull();
    const [q] = pickVerdictUpgrades(flips, [item("a")], new Set(), NOW);
    expect(q.sinceMs).toBe(199_000);
  });
});

describe("승급 연출 계산", () => {
  it("시간을 사람이 읽는 말로 적는다", () => {
    expect(formatUpgradeSince(45_000, false)).toBe("45초");
    expect(formatUpgradeSince(192_000, false)).toBe("3분 12초");
    expect(formatUpgradeSince(7_500_000, false)).toBe("2시간 5분");
    expect(formatUpgradeSince(192_000, true)).toBe("3m 12s");
  });

  it("확인은 링이 더 많고 더 크다", () => {
    const big = burstRings(700, "big");
    const up = burstRings(700, "up");
    expect(big.length).toBeGreaterThan(up.length);
    expect(Math.max(...big.map((r) => r.r))).toBeGreaterThan(Math.max(...up.map((r) => r.r)));
  });

  it("시작 전과 끝난 뒤에는 링이 없고 퍼질수록 흐려진다", () => {
    expect(burstRings(-1, "big")).toEqual([]);
    expect(burstRings(RING_TOTAL_MS.big + 1, "big")).toEqual([]);
    const early = burstRings(100, "big")[0];
    const late = burstRings(1_000, "big")[0];
    expect(late.r).toBeGreaterThan(early.r);
    expect(late.a).toBeLessThan(early.a);
    expect(early.f).toBeGreaterThan(0);
    expect(late.f).toBe(0);
  });
});
