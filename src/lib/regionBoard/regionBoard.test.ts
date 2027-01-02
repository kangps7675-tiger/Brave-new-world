import { describe, expect, it } from "vitest";
import {
  aircraftCards,
  buildRegionBoard,
  flashCards,
  groundAlertCards,
  inRegion,
  regionById,
  REGION_CARD_MAX,
  REGION_PRESETS,
  ukmtoCards,
  type RegionCard,
} from "./regionBoard";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { StackItem } from "@/lib/incidentStack/build";

const NOW = Date.parse("2027-01-02T12:00:00Z");
const gulf = regionById("gulf");

function ukmto(over: Partial<UkmtoIncidentPoint> = {}): UkmtoIncidentPoint {
  return {
    id: "u1",
    incidentNumber: 290,
    incidentTypeName: "Suspicious approach",
    pinColour: null,
    lat: 26.5,
    lng: 56.2,
    region: "Strait of Hormuz",
    place: "Off Khasab",
    vesselName: "MV TEST",
    vesselType: null,
    detail: null,
    utcDateOfIncident: "2027-01-02T09:00:00Z",
    ...over,
  };
}

function card(over: Partial<RegionCard> = {}): RegionCard {
  return {
    id: "c1",
    lane: "flash",
    at: NOW - 60_000,
    title: "t",
    place: null,
    lat: 30,
    lng: 50,
    sourceLabel: "x",
    primary: false,
    ref: { kind: "none" },
    ...over,
  };
}

describe("권역 상자", () => {
  it("상자 안팎을 좌표로만 가른다", () => {
    expect(inRegion({ lat: 26.5, lng: 56.2 }, gulf)).toBe(true);
    expect(inRegion({ lat: 50, lng: 30 }, gulf)).toBe(false);
    expect(inRegion({ lat: NaN, lng: 56 }, gulf)).toBe(false);
  });

  it("저장 권역은 id가 겹치지 않고 모르는 id는 첫 권역으로 돌아간다", () => {
    const ids = REGION_PRESETS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(regionById("nope").id).toBe(REGION_PRESETS[0].id);
  });
});

describe("줄 상태", () => {
  it("받지 않은 줄은 이상 없음이 아니라 자료 미수신이다", () => {
    const b = buildRegionBoard({ box: gulf, now: NOW, inputs: {} });
    expect(b.lanes.every((l) => l.state === "unknown")).toBe(true);
  });

  it("받았는데 상자 안이 비면 이상 없음, 카드가 있으면 경보 중", () => {
    const b = buildRegionBoard({
      box: gulf,
      now: NOW,
      inputs: {
        sea: { received: true, lastReceivedAt: NOW - 1000, cards: [] },
        flash: { received: true, lastReceivedAt: NOW - 1000, cards: [card()] },
      },
    });
    expect(b.lanes.find((l) => l.lane === "sea")?.state).toBe("clear");
    const flash = b.lanes.find((l) => l.lane === "flash");
    expect(flash?.state).toBe("alert");
    expect(flash?.count).toBe(1);
  });

  it("마지막 수신이 30분을 넘으면 묵음이고 이상 없음으로 쓰지 않는다", () => {
    const b = buildRegionBoard({
      box: gulf,
      now: NOW,
      inputs: { sea: { received: true, lastReceivedAt: NOW - 31 * 60_000, cards: [] } },
    });
    expect(b.lanes.find((l) => l.lane === "sea")?.state).toBe("stale");
  });

  it("받았지만 수신 시각을 모르는 줄은 묵음으로 보지 않는다", () => {
    const b = buildRegionBoard({
      box: gulf,
      now: NOW,
      inputs: { sea: { received: true, lastReceivedAt: null, cards: [] } },
    });
    expect(b.lanes.find((l) => l.lane === "sea")?.state).toBe("clear");
  });

  it("24시간 밖 사건과 권역 밖 사건은 세지 않는다", () => {
    const b = buildRegionBoard({
      box: gulf,
      now: NOW,
      inputs: {
        flash: {
          received: true,
          lastReceivedAt: NOW,
          cards: [
            card({ id: "old", at: NOW - 25 * 3600_000 }),
            card({ id: "far", lat: 50, lng: 30 }),
            card({ id: "future", at: NOW + 60_000 }),
          ],
        },
      },
    });
    expect(b.lanes.find((l) => l.lane === "flash")?.count).toBe(0);
    expect(b.cards).toHaveLength(0);
  });

  it("군용기 줄은 창 없이 스냅샷을 세고 total을 우선한다", () => {
    const b = buildRegionBoard({
      box: gulf,
      now: NOW,
      inputs: {
        aircraft: {
          received: true,
          lastReceivedAt: NOW,
          total: 9,
          cards: [card({ lane: "aircraft", at: NOW - 3 * 3600_000 })],
        },
      },
    });
    expect(b.lanes.find((l) => l.lane === "aircraft")?.count).toBe(9);
    expect(b.cards).toHaveLength(1);
  });
});

describe("카드 한 줄기", () => {
  it("줄을 가리지 않고 최신순으로 섞고 상한을 지킨다", () => {
    const many = Array.from({ length: REGION_CARD_MAX + 20 }, (_, i) =>
      card({ id: `c${i}`, at: NOW - i * 1000 }),
    );
    const b = buildRegionBoard({
      box: gulf,
      now: NOW,
      inputs: {
        flash: { received: true, lastReceivedAt: NOW, cards: many },
        sea: { received: true, lastReceivedAt: NOW, cards: [card({ id: "s", lane: "sea", at: NOW - 500 })] },
      },
    });
    expect(b.cards).toHaveLength(REGION_CARD_MAX);
    expect(b.cards[0].id).toBe("c0");
    expect(b.cards[1].id).toBe("s");
  });

  it("못 받은 줄(NOTAM·대사관)은 카드도 상태도 지어내지 않는다", () => {
    const b = buildRegionBoard({ box: gulf, now: NOW, inputs: {} });
    expect(b.lanes.find((l) => l.lane === "airspace")?.state).toBe("unknown");
    expect(b.lanes.find((l) => l.lane === "diplomacy")?.state).toBe("unknown");
    expect(b.cards).toHaveLength(0);
  });
});

describe("자료 변환", () => {
  it("UKMTO는 핀이 숨겨졌거나 시각이 없으면 싣지 않고 공식 1차로 표시한다", () => {
    const cards = ukmtoCards([
      ukmto(),
      ukmto({ id: "hidden", pinHidden: true }),
      ukmto({ id: "notime", utcDateOfIncident: null, utcDateCreated: null }),
    ]);
    expect(cards).toHaveLength(1);
    expect(cards[0].primary).toBe(true);
    expect(cards[0].title).toContain("#290");
    expect(cards[0].ref).toEqual({ kind: "ukmto", id: "u1" });
  });

  it("속보 카드는 UKMTO·NGA를 빼고 좌표 없는 것도 뺀다", () => {
    const base = { at: NOW, title: "t", place: "p", lat: 30, lng: 50, sea: null } as const;
    const items = [
      { ...base, id: "a", source: "rss" },
      { ...base, id: "b", source: "ukmto" },
      { ...base, id: "c", source: "nga" },
      { ...base, id: "d", source: "liveua", lat: NaN },
    ] as unknown as StackItem[];
    expect(flashCards(items).map((c) => c.id)).toEqual(["stack:a"]);
  });

  it("공습경보는 좌표를 못 찾은 경보를 싣지 않는다", () => {
    const mk = (id: string, lat: number | null, lng: number | null) => ({
      id,
      region: "r",
      title: "경보",
      alertDate: "2027-01-02T11:00:00Z",
      active: false,
      lat,
      lng,
    });
    const cards = groundAlertCards({
      fetchedAt: "",
      live: true,
      active: [mk("1", 32, 34.8)],
      history: [mk("2", null, null)],
    });
    expect(cards.map((c) => c.id)).toEqual(["tzeva:1"]);
  });

  it("군용기는 권역 안 전체 수를 세고 정찰·급유·전투만 카드로 싣는다", () => {
    const mk = (id: string, role: string, lat = 27, lng = 52) => ({
      id,
      callsign: id,
      registration: null,
      type: "X",
      lat,
      lng,
      role,
    });
    const r = aircraftCards(
      [mk("a", "recon"), mk("b", "transport"), mk("c", "tanker"), mk("d", "recon", 50, 30)],
      gulf,
      NOW,
    );
    expect(r.total).toBe(3);
    expect(r.cards.map((c) => c.id)).toEqual(["adsb:a", "adsb:c"]);
  });
});
