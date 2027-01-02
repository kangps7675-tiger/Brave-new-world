import { describe, expect, it } from "vitest";
import {
  classifyNewsEventKind,
  eventsFromNewsPayloads,
  eventsFromNewsSnapshots,
  eventsFromUkmtoRows,
  isLoggableFollowup,
  isQualifyingNewsTitle,
  isStoredHitStillValid,
  type NewsSnapshotDbRow,
  type UkmtoIncidentDbRow,
} from "./convergenceFollowupEvents";

/**
 * 채점에 쓰는 「실제 후속 사건」 추출 — UKMTO 공식 사건과 좌표가 붙은 확인 뉴스만.
 * 규칙 v2: UKMTO는 피습·나포 유형만, 뉴스는 제목이 경보급 실제 사건일 때만 후보가 된다.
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

  it("경고·의심 활동 유형은 사건이 아니다 — 후보로 만들지 않는다", () => {
    const rows = [
      row({ id: "adv", incident_type_name: "Advisory" }),
      row({ id: "sus", incident_type_name: "Suspicious Activity" }),
      row({ id: "att", incident_type_name: "Attack" }),
      row({ id: "hij", incident_type_name: "Hijack" }),
    ];
    expect(eventsFromUkmtoRows(rows, window).map((e) => e.id)).toEqual(["ukmto:att", "ukmto:hij"]);
  });
});

describe("뉴스 스냅샷 hero·flashHeroes → 채점 사건", () => {
  const payload = {
    hero: {
      id: "hero-1",
      title: "Chinese warship fires on Taiwan coast guard vessel in Taiwan Strait, two killed",
      titleKo: "중국군, 대만 해안경비함 공격 — 대만해협서 2명 사망",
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
        title: "Chinese drone strike hits Taiwan island base, soldiers killed",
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
        title: "Taiwan Strait: PLA missile strike hits Kinmen, casualties reported",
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
    expect(byId.get("news:hero-1")).toMatchObject({ verified: true, sourceTier: 3, title: "중국군, 대만 해안경비함 공격 — 대만해협서 2명 사망" });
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

  it("원문·번역 제목을 모두 topicText 로 달아 둔다(키워드 주제 조건용)", () => {
    const events = eventsFromNewsSnapshots([snap()], window);
    const hero1 = events.find((e) => e.id === "news:hero-1")!;
    expect(hero1.topicText).toContain("Taiwan Strait");
    expect(hero1.topicText).toContain("대만해협");
  });

  it("회담·방문·시황·계획 같은 비사건 제목은 좌표가 있어도 후보가 아니다", () => {
    const quiet = snap({
      payload_json: JSON.stringify({
        hero: {
          id: "talk-1",
          title: "Taiwan president meets US delegation in Taipei",
          link: "https://example.com/talk",
          pubDate: "2026-12-25T06:00:00Z",
          trustTier: 1,
          lat: 25.0,
          lng: 121.5,
        },
        flashHeroes: [
          {
            id: "plan-1",
            title: "China plans large drills near Taiwan next month",
            link: "https://example.com/plan",
            pubDate: "2026-12-25T07:00:00Z",
            trustTier: 1,
            lat: 24.6,
            lng: 119.7,
          },
          {
            id: "market-1",
            title: "Taiwan stocks rally as chip exports surge",
            link: "https://example.com/market",
            pubDate: "2026-12-25T07:30:00Z",
            trustTier: 1,
            lat: 25.0,
            lng: 121.5,
          },
        ],
      }),
    });
    expect(eventsFromNewsSnapshots([quiet], window)).toEqual([]);
  });

  it("훈련·미사일 발사는 무력 시위(show-of-force)로, 실제 타격은 kinetic 으로 종류를 단다", () => {
    const mixed = snap({
      payload_json: JSON.stringify({
        hero: {
          id: "drill-1",
          title: "PLA conducts large drills near Taiwan Strait",
          link: "https://example.com/drill",
          pubDate: "2026-12-25T06:00:00Z",
          trustTier: 1,
          lat: 24.6,
          lng: 119.7,
        },
        flashHeroes: [
          {
            id: "hit-1",
            title: "Chinese drone strike hits Taiwan island base, soldiers killed",
            link: "https://example.com/hit",
            pubDate: "2026-12-25T07:00:00Z",
            trustTier: 1,
            lat: 25.0,
            lng: 121.0,
          },
        ],
      }),
    });
    const events = eventsFromNewsSnapshots([mixed], window);
    const kindById = Object.fromEntries(events.map((e) => [e.id, e.kind]));
    expect(kindById).toEqual({ "news:drill-1": "show-of-force", "news:hit-1": "kinetic" });
  });

  it("창 밖 pubDate 는 뺀다", () => {
    const out = eventsFromNewsSnapshots(
      [snap()],
      { sinceMs: NOW - 24 * HOUR, untilMs: NOW },
    );
    expect(out).toEqual([]);
  });
});

describe("실제 사건 제목 판별", () => {
  it("경보급 실제 타격은 통과하고 회담·훈련·시황·국책 투자는 막는다", () => {
    expect(isQualifyingNewsTitle("Houthi missile strikes tanker in Red Sea")).toBe(true);
    expect(isQualifyingNewsTitle("중국군, 대만 해안경비함 공격 — 대만해협서 2명 사망")).toBe(true);
    expect(isQualifyingNewsTitle("Taiwan president meets US delegation in Taipei")).toBe(false);
    expect(isQualifyingNewsTitle("Kazakhstan president visits Aktau port")).toBe(false);
    expect(isQualifyingNewsTitle("")).toBe(false);
  });
});

describe("규칙 v1로 굳은 적중의 재검증", () => {
  const taiwan = ["taiwan strait", "taiwan", "대만해협"];

  it("권역 상자 밖(거리 > 0)으로 적힌 적중은 탈락한다", () => {
    expect(
      isStoredHitStillValid({ eventId: "news:x", title: "Chinese drone strike hits Taiwan island base, soldiers killed", distanceKm: 372.5 }, taiwan),
    ).toBe(false);
    expect(
      isStoredHitStillValid({ eventId: "ukmto:1", title: "Attack · Red Sea", distanceKm: 479 }, taiwan),
    ).toBe(false);
  });

  it("거리가 없거나 출처를 알 수 없으면 탈락한다", () => {
    expect(isStoredHitStillValid({ eventId: "news:x", title: "Chinese drone strike hits Taiwan island base, soldiers killed", distanceKm: null }, taiwan)).toBe(false);
    expect(isStoredHitStillValid({ eventId: "stored-1", title: "Attack · Red Sea", distanceKm: 0 }, taiwan)).toBe(false);
    expect(isStoredHitStillValid({ eventId: null, title: "Attack · Red Sea", distanceKm: 0 }, taiwan)).toBe(false);
  });

  it("상자 안(거리 0)이어도 UKMTO는 피습 유형, 뉴스는 키워드·실제 사건 제목이어야 통과한다", () => {
    expect(isStoredHitStillValid({ eventId: "ukmto:1", title: "Attack · Southern Red Sea", distanceKm: 0 }, taiwan)).toBe(true);
    expect(isStoredHitStillValid({ eventId: "ukmto:2", title: "Advisory · Southern Red Sea", distanceKm: 0 }, taiwan)).toBe(false);
    expect(
      isStoredHitStillValid({ eventId: "news:a", title: "Chinese drone strike hits Taiwan island base, soldiers killed", distanceKm: 0 }, taiwan),
    ).toBe(true);
    // 상자 안이어도 다른 주제(키워드 없음)거나 실제 사건이 아니면 탈락
    expect(
      isStoredHitStillValid({ eventId: "news:b", title: "Israel strikes Natanz nuclear site in Iran", distanceKm: 0 }, taiwan),
    ).toBe(false);
    expect(
      isStoredHitStillValid({ eventId: "news:c", title: "Taiwan president meets US delegation in Taipei", distanceKm: 0 }, taiwan),
    ).toBe(false);
    expect(
      isStoredHitStillValid({ eventId: "news:d", title: "Chinese drone strike hits Taiwan island base, soldiers killed", distanceKm: 0 }, []),
    ).toBe(false);
    // 훈련·발사 같은 무력 시위도 상자 안·키워드가 맞으면 유효하다
    expect(
      isStoredHitStillValid({ eventId: "news:e", title: "PLA conducts large drills near Taiwan Strait", distanceKm: 0 }, taiwan),
    ).toBe(true);
  });
});

describe("후속 사건 종류 분류", () => {
  it("훈련·미사일 발사는 show-of-force, 실제 타격은 kinetic, 계획·회담·시황은 null", () => {
    expect(classifyNewsEventKind("PLA conducts large drills near Taiwan Strait")).toBe("show-of-force");
    expect(classifyNewsEventKind("PLA fires missiles into waters near Taiwan Strait")).toBe("show-of-force");
    expect(classifyNewsEventKind("중국군, 대만 주변 대규모 군사훈련 실시")).toBe("show-of-force");
    expect(classifyNewsEventKind("Chinese warship fires on Taiwan coast guard vessel in Taiwan Strait, two killed")).toBe("kinetic");
    expect(classifyNewsEventKind("China plans large drills near Taiwan next month")).toBeNull();
    expect(classifyNewsEventKind("Taiwan president meets US delegation in Taipei")).toBeNull();
    expect(classifyNewsEventKind("Football club holds training drills in Taipei")).toBeNull();
    expect(classifyNewsEventKind("")).toBeNull();
  });
});

describe("뉴스 payload 추출 (기록기용)", () => {
  const payload = {
    hero: null,
    flashHeroes: [],
    verified: [
      {
        id: "v-1",
        title: "PLA conducts large drills near Taiwan Strait",
        link: "https://example.com/v1",
        pubDate: "2026-12-25T06:00:00Z",
        trustTier: 1,
        lat: 24.6,
        lng: 119.7,
      },
    ],
  };

  it("includeVerified 를 켜야 확인 매체 목록도 훑는다", () => {
    expect(eventsFromNewsPayloads([payload], window)).toEqual([]);
    const events = eventsFromNewsPayloads([payload], window, { includeVerified: true });
    expect(events.map((e) => e.id)).toEqual(["news:v-1"]);
    expect(events[0]).toMatchObject({ kind: "show-of-force", verified: true, sourceTier: 1 });
  });

  it("같은 기사는 payload 가 여럿이어도 한 번만, 기록장 후보는 자격·종류가 있어야 한다", () => {
    const events = eventsFromNewsPayloads([payload, payload], window, { includeVerified: true });
    expect(events).toHaveLength(1);
    expect(isLoggableFollowup(events[0]!)).toBe(true);
    expect(isLoggableFollowup({ ...events[0]!, sourceTier: 3, verified: false, confirmed: false })).toBe(false);
    expect(isLoggableFollowup({ ...events[0]!, kind: null })).toBe(false);
  });
});
