import { describe, expect, it } from "vitest";
import type { NewfeedsAttackPoint } from "@/lib/newfeeds";
import { flamesFromLiveua, flamesFromNewfeeds, mergeStrikeFlames, STRIKE_FLAME_MAX, type StrikeFlame } from "./strikeFlames";

const NOW = Date.parse("2026-10-19T00:00:00Z");

function nf(over: Partial<NewfeedsAttackPoint>): NewfeedsAttackPoint {
  return {
    id: "a1",
    lat: 26.2,
    lng: 50.6,
    title: "Iranian drones struck a refinery in Bahrain, causing a fire",
    summary: "Several drones hit the facility.",
    severity: "high",
    category: "drone strike",
    location: "Bahrain",
    sourceName: "Reuters",
    sourceUrl: "https://example.com/a1",
    publishedAt: "2026-10-18T20:00:00Z",
    region: "gulf",
    iranRelated: true,
    ...over,
  };
}

function flame(over: Partial<StrikeFlame>): StrikeFlame {
  return {
    id: "l1",
    lat: 26.25,
    lng: 50.6,
    title: "x",
    body: "",
    kind: "drone",
    region: "iran",
    publishedAt: "2026-10-18T19:00:00Z",
    origin: "liveuamap",
    source: "Liveuamap",
    ...over,
  };
}

describe("공습 불꽃", () => {
  it("NewFeeds 공격 소식 중 드론·미사일이 실제로 맞은 건만 불꽃으로 바꾼다", () => {
    const flames = flamesFromNewfeeds(
      [
        nf({}),
        nf({ id: "a2", title: "Air defense intercepted a missile over Riyadh", summary: "No damage reported." }),
        nf({ id: "a3", title: "Talks continue in Muscat", summary: "Diplomatic meeting." }),
      ],
      NOW,
    );
    expect(flames.map((f) => f.id)).toEqual(["nf:a1"]);
    expect(flames[0]).toMatchObject({
      kind: "drone",
      origin: "newfeeds",
      source: "NewFeeds · Reuters",
      body: "Several drones hit the facility.",
      url: "https://example.com/a1",
    });
  });

  it("좌표가 없거나 이틀이 지났거나 시각을 모르면 뺀다", () => {
    expect(flamesFromNewfeeds([nf({ lat: Number.NaN })], NOW)).toHaveLength(0);
    expect(flamesFromNewfeeds([nf({ publishedAt: "2026-10-15T00:00:00Z" })], NOW)).toHaveLength(0);
    expect(flamesFromNewfeeds([nf({ publishedAt: null })], NOW)).toHaveLength(0);
  });

  it("같은 사건은 앞 그룹만 남기고, 결과는 최신순·상한을 지킨다", () => {
    const dup = flamesFromNewfeeds([nf({})], NOW);
    const far = flamesFromNewfeeds([nf({ id: "a9", lat: 31.9, lng: 35.9, publishedAt: "2026-10-18T23:00:00Z" })], NOW);
    const merged = mergeStrikeFlames([[flame({})], [...dup, ...far]], 10);
    expect(merged.map((f) => f.id)).toEqual(["nf:a9", "l1"]); // 최신순, 중복(nf:a1) 제거
    expect(mergeStrikeFlames([[flame({})], far], 1)).toHaveLength(1);
  });
});

describe("48시간 창 · 드론 타격 표현", () => {
  const now = Date.parse("2026-10-21T12:00:00Z");
  const ev = (title: string, hoursAgo: number) =>
    ({
      id: `e-${title}`,
      title,
      body: "",
      lat: 50.4,
      lng: 30.5,
      regionId: "ukraine",
      publishedAt: new Date(now - hoursAgo * 3_600_000).toISOString(),
      tags: [],
    }) as never;

  it("'Drone strike in … Kyiv' 같은 짧은 속보도 불꽃이 된다", () => {
    const out = flamesFromLiveua(
      [ev("Drone strike in Svyatoshynskyi District of Kyiv", 20), ev("Russian missile strike reported in Kharkiv", 30)],
      false,
      now,
    );
    expect(out).toHaveLength(2);
  });

  it("47시간은 남기고 49시간은 뺀다", () => {
    const out = flamesFromLiveua(
      [ev("Drone strike reported in Kyiv", 47), ev("Drone strike reported in Kyiv again", 49)],
      false,
      now,
    );
    expect(out).toHaveLength(1);
  });

  it("요격만 한 소식은 여전히 제외", () => {
    expect(flamesFromLiveua([ev("Saudi Arabia announces interception and destruction of drone over Riyadh", 25)], false, now)).toHaveLength(0);
  });

  it("상한은 48시간치가 잘리지 않을 만큼 넉넉하다", () => {
    expect(STRIKE_FLAME_MAX).toBeGreaterThanOrEqual(400);
  });
});

describe("공습·로켓·포격·폭발 불꽃", () => {
  it("공습·포격이 실제로 벌어진 NewFeeds 소식은 종류를 달아 불꽃이 된다", () => {
    const flames = flamesFromNewfeeds(
      [
        nf({ id: "b1", title: "Israeli airstrike kills five in Gaza City", summary: "", category: "airstrike" }),
        nf({ id: "b2", title: "Shelling of Pokrovsk wounds two civilians", summary: "", category: "shelling" }),
      ],
      NOW,
    );
    expect(flames.map((f) => f.kind)).toEqual(["airstrike", "shell"]);
  });

  it("가스 폭발·요격·경고처럼 전투가 아니거나 안 맞은 소식은 불꽃이 아니다", () => {
    const flames = flamesFromNewfeeds(
      [
        nf({ id: "c1", title: "Gas explosion at a restaurant kills three", summary: "Army helps rescue.", category: "explosion" }),
        nf({ id: "c2", title: "Rockets from Gaza intercepted over Ashkelon", summary: "", category: "rocket" }),
        nf({ id: "c3", title: "Israel warns of airstrikes on Lebanon", summary: "", category: "airstrike" }),
      ],
      NOW,
    );
    expect(flames).toEqual([]);
  });

  it("드론이 나온 소식은 그대로 드론이다(공습 판별이 다시 읽지 않는다)", () => {
    const flames = flamesFromNewfeeds(
      [nf({ id: "d1", title: "Airstrike and drones struck a depot in Kharkiv", summary: "", category: "drone strike" })],
      NOW,
    );
    expect(flames.map((f) => f.kind)).toEqual(["drone"]);
  });
});


describe("mergeStrikeFlames — 시간 버킷 색인이 기존 O(N²) 병합과 같은 결과를 낸다", () => {
  const KM_PER_DEG = 111;
  const WINDOW_MS = 12 * 3_600_000;

  function sameEventRef(a: StrikeFlame, b: StrikeFlame): boolean {
    if (Math.abs(Date.parse(a.publishedAt) - Date.parse(b.publishedAt)) > WINDOW_MS) return false;
    const dLat = (a.lat - b.lat) * KM_PER_DEG;
    const dLng = (a.lng - b.lng) * KM_PER_DEG * Math.cos((b.lat * Math.PI) / 180);
    return Math.hypot(dLat, dLng) < 30;
  }

  function mergeRefIds(groups: StrikeFlame[][], max = STRIKE_FLAME_MAX): string[] {
    const kept: StrikeFlame[] = [];
    for (const group of groups) {
      const base = kept.length;
      for (const f of group) {
        if (!kept.slice(0, base).some((k) => sameEventRef(k, f))) kept.push(f);
      }
    }
    return kept
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, max)
      .map((f) => f.id);
  }

  function sampleGroups(seed: number): StrikeFlame[][] {
    let state = seed >>> 0;
    const rand = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 0x1_0000_0000;
    };
    const hotspots = [
      { lat: 50.4, lng: 30.5 },
      { lat: 32.1, lng: 34.8 },
      { lat: 26.2, lng: 50.6 },
    ];
    const baseTime = Date.parse("2026-10-18T00:00:00Z");
    const groups: StrikeFlame[][] = [];
    for (let g = 0; g < 5; g += 1) {
      const group: StrikeFlame[] = [];
      for (let i = 0; i < 70; i += 1) {
        const spot = hotspots[Math.floor(rand() * hotspots.length)]!;
        // 가까운 곳(중복 후보)과 먼 곳을 섞는다
        const near = rand() < 0.7;
        const spread = near ? 0.25 : 8;
        const hours = Math.floor(rand() * 60);
        group.push(
          flame({
            id: `g${g}-${i}`,
            lat: spot.lat + (rand() - 0.5) * spread,
            lng: spot.lng + (rand() - 0.5) * spread,
            publishedAt: new Date(baseTime + hours * 3_600_000).toISOString(),
            title: "x",
            body: "",
          }),
        );
      }
      groups.push(group);
    }
    return groups;
  }

  it("무작위 400여 건에서도 같은 사건 제거·정렬·상한 결과가 같다", () => {
    for (const seed of [1, 7, 42, 20261218]) {
      const groups = sampleGroups(seed);
      const got = mergeStrikeFlames(groups).map((f) => f.id);
      const expected = mergeRefIds(groups);
      expect(got).toEqual(expected);
      expect(got.length).toBeLessThanOrEqual(STRIKE_FLAME_MAX);
    }
  });

  it("정확히 12시간 차이는 같은 사건 후보, 12시간을 넘으면 다른 사건이다", () => {
    const t0 = Date.parse("2026-10-18T00:00:00Z");
    const a = flame({ id: "a", publishedAt: new Date(t0).toISOString() });
    const b = flame({ id: "b", publishedAt: new Date(t0 + WINDOW_MS).toISOString() });
    const c = flame({ id: "c", publishedAt: new Date(t0 + WINDOW_MS + 1).toISOString() });
    expect(mergeStrikeFlames([[a], [b, c]]).map((f) => f.id)).toEqual(["c", "a"]);
  });

  it("시각을 못 읽는 항목이 섞여도 기존 판정과 같다", () => {
    const bad = flame({ id: "bad", publishedAt: "not-a-date" });
    const dup = flame({ id: "dup", publishedAt: "2026-10-18T01:00:00Z" });
    const far = flame({ id: "far", lat: 10, lng: 10, publishedAt: "2026-10-18T01:00:00Z" });
    const groups = [[bad], [dup, far]];
    expect(mergeStrikeFlames(groups).map((f) => f.id)).toEqual(mergeRefIds(groups));
  });
});
