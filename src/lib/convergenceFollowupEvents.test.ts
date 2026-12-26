import { describe, expect, it } from "vitest";
import {
  eventsFromNewsSnapshots,
  eventsFromUkmtoRows,
  type NewsSnapshotDbRow,
  type UkmtoIncidentDbRow,
} from "./convergenceFollowupEvents";

/**
 * 채점에 쓰는 「실제 후속 사건」 추출 — UKMTO 공식 사건과 좌표가 붙은 확인 뉴스만.
 */

const NOW = Date.parse("2026-12-26T12:00:00Z");
const HOUR = 3_600_000;
const window = { sinceMs: NOW - 100 * HOUR, untilMs: NOW };

describe("UKMTO 공식 사건 → 채점 사건", () => {
  const row = (over: Partial<UkmtoIncidentDbRow> = {}): UkmtoIncidentDbRow => ({
    id: "ukmto-1",
    lat: 12.6,
    lng: 43.4,
    incident_type_name: "Attack",
    place: "Southern Red Sea",
    detail: "A merchant vessel was attacked.",
    utc_date_of_incident: "2026-12-25T09:30:00Z",
    utc_date_created: "2026-12-25T09:55:00Z",
    ...over,
  });

  it("1차 공식(verified) 사건으로 바꾸고 발생 시각을 쓴다", () => {
    const events = eventsFromUkmtoRows([row()], window);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      id: "ukmto:ukmto-1",
      timestamp: Date.parse("2026-12-25T09:30:00Z"),
      lat: 12.6,
      lng: 43.4,
      sourceTier: 1,
      verified: true,
      confirmed: true,
      source: "UKMTO",
    });
    expect(events[0]!.title).toBe("Attack · Southern Red Sea");
  });

  it("좌표·시각이 없거나 창 밖이면 뺀다", () => {
    expect(eventsFromUkmtoRows([row({ lat: null })], window)).toEqual([]);
    expect(eventsFromUkmtoRows([row({ lat: 999 })], window)).toEqual([]);
    expect(eventsFromUkmtoRows([row({ utc_date_of_incident: null, utc_date_created: null })], window)).toEqual([]);
    expect(eventsFromUkmtoRows([row({ utc_date_of_incident: "2026-12-01T00:00:00Z" })], window)).toEqual([]);
  });

  it("발생 시각이 없으면 게시 시각을 쓴다", () => {
    const events = eventsFromUkmtoRows([row({ utc_date_of_incident: null })], window);
    expect(events[0]!.timestamp).toBe(Date.parse("2026-12-25T09:55:00Z"));
  });
});

describe("뉴스 스냅샷 hero·flashHeroes → 채점 사건", () => {
  const payload = {
    hero: {
      id: "hero-1",
      title: "PLA conducts large drills near Taiwan Strait",
      titleKo: "대만해협 인근 대규모 훈련",
      link: "https://example.com/news/1",
      source: "Liveuamap",
      pubDate: "2026-12-25T06:00:00Z",
      trustTier: 3,
      lat: 24.6,
      lng: 119.7,
      verdict: { verdict: "confirmed", tier1Confirmed: true },
    },
    flashHeroes: [
      {
        id: "hero-2",
        title: "Missile alert in northern region",
        link: "https://example.com/news/2",
        pubDate: "2026-12-25T07:00:00Z",
        trustTier: 2,
        lat: 25.0,
        lng: 121.0,
        verdict: { verdict: "solo" },
      },
      {
        id: "hero-3",
        title: "No coordinates — skipped",
        link: "https://example.com/news/3",
        pubDate: "2026-12-25T07:00:00Z",
        trustTier: 1,
      },
      {
        id: "hero-4",
        title: "Tier 1 wire report with pin",
        link: "https://example.com/news/4",
        pubDate: "2026-12-25T08:00:00Z",
        trustTier: 1,
        lat: 24.1,
        lng: 118.2,
      },
    ],
  };

  const snap = (over: Partial<NewsSnapshotDbRow> = {}): NewsSnapshotDbRow => ({
    cache_key: "news:default:ko",
    payload_json: JSON.stringify(payload),
    fetched_at: "2026-12-25T08:30:00Z",
    ...over,
  });

  it("확인(confirmed·tier1Confirmed) 또는 Tier 1 매체만 verified 로 세운다", () => {
    const events = eventsFromNewsSnapshots([snap()], window);
    expect(events.map((e) => e.id)).toEqual(["news:hero-1", "news:hero-2", "news:hero-4"]);
    const byId = new Map(events.map((e) => [e.id, e]));
    expect(byId.get("news:hero-1")).toMatchObject({ verified: true, sourceTier: 3, title: "대만해협 인근 대규모 훈련" });
    expect(byId.get("news:hero-2")!.verified).toBe(false);
    expect(byId.get("news:hero-4")!.verified).toBe(true);
  });

  it("같은 기사는 가장 먼저 만난(가장 새) 스냅샷 것만, 깨진 JSON 은 건너뛴다", () => {
    const older = snap({
      fetched_at: "2026-12-25T09:00:00Z",
      payload_json: JSON.stringify({
        hero: { ...payload.hero, trustTier: 1, verdict: undefined },
        flashHeroes: [],
      }),
    });
    const events = eventsFromNewsSnapshots([snap(), older, { payload_json: "{broken" }], window);
    expect(events.filter((e) => e.id === "news:hero-1")).toHaveLength(1);
    expect(events.find((e) => e.id === "news:hero-1")!.verified).toBe(true);
  });

  it("창 밖 pubDate 는 뺀다", () => {
    const out = eventsFromNewsSnapshots(
      [snap()],
      { sinceMs: NOW - 24 * HOUR, untilMs: NOW },
    );
    expect(out).toEqual([]);
  });
});
