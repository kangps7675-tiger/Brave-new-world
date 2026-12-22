import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import {
  REPLAY_DAYS,
  REPLAY_EMPTY_LABEL,
  REPLAY_FORBIDDEN_PHRASES,
  REPLAY_KIND_LABEL,
  buildEventReplay,
  hasForbiddenReplayPhrase,
  parseReplayTimestamp,
  replayArticleCandidates,
  replayDayLabel,
  replayDisclaimer,
  replayDroppedNote,
  replayEmptyLabel,
  replayEnergyCandidates,
  replayItemClock,
  replayKindLabel,
  replayNewsCandidates,
  replayOfficialDocCandidates,
  replayOutageCandidates,
  replayPolymarketCandidates,
  replayPolledDocCandidates,
  replayUkmtoCandidates,
  type ReplayInputItem,
} from "@/lib/eventReplay";

const ANCHOR = Date.parse("2026-12-20T15:00:00Z");

function input(partial: Partial<ReplayInputItem> & { id: string; at: ReplayInputItem["at"] }): ReplayInputItem {
  return { kind: "news", source: "Wire", title: partial.id, ...partial };
}

const doc = (id: string, at: string, title = id): OfficialDocMeta => ({
  id,
  issuerIds: ["us"],
  kind: "factsheet",
  weight: "unilateral",
  title,
  publishedAt: at,
  sourceUrl: `https://x.gov/${id}`,
  fetchedAt: "2026-12-20",
  sha256: "a".repeat(64),
  language: "en",
  relatedTags: ["hormuz"],
  terms: "t",
});

const newsRow = (over: Partial<NewsStreamItem>): NewsStreamItem =>
  ({
    id: "n",
    title: "t",
    link: "https://a.com/1",
    source: "S",
    publisher: "Outlet",
    pubDate: new Date(ANCHOR).toISOString(),
    theater: "middle-east",
    trustTier: 1,
    ...over,
  }) as NewsStreamItem;

describe("7일 버킷 정확도 — D-7 … D-day 여덟 칸", () => {
  it("여덟 칸의 이름·UTC 날짜가 기준일 2026-12-20에서 역산된다", () => {
    const replay = buildEventReplay({ anchorAt: ANCHOR, items: [] })!;
    expect(replay.anchorDay).toBe("2026-12-20");
    expect(replay.buckets).toHaveLength(REPLAY_DAYS);
    expect(replay.buckets.map((b) => b.label)).toEqual([
      "D-7",
      "D-6",
      "D-5",
      "D-4",
      "D-3",
      "D-2",
      "D-1",
      "D-day",
    ]);
    expect(replay.buckets.map((b) => b.date)).toEqual([
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(replay.buckets.map((b) => b.offset)).toEqual([-7, -6, -5, -4, -3, -2, -1, 0]);
    expect(replay.total).toBe(0);
    expect(replay.buckets.every((b) => b.empty && b.items.length === 0)).toBe(true);
  });

  it("경계 시각(00:00:00Z·23:59:59Z)과 창 밖 시각을 정확히 가른다", () => {
    const items: ReplayInputItem[] = [
      input({ id: "d7-start", at: "2026-12-13T00:00:00Z" }),
      input({ id: "d7-end", at: "2026-12-13T23:59:59Z" }),
      input({ id: "d6-start", at: "2026-12-14T00:00:00Z" }),
      input({ id: "d3-noon", at: "2026-12-17T12:30:00Z" }),
      input({ id: "day-start", at: "2026-12-20T00:00:00Z" }),
      input({ id: "day-end", at: "2026-12-20T23:59:59Z" }),
      input({ id: "too-old", at: "2026-12-12T23:59:59Z" }),
      input({ id: "too-new", at: "2026-12-21T00:00:00Z" }),
      // 숫자 epoch ms도 시각으로 읽는다
      input({ id: "epoch", at: Date.UTC(2026, 11, 16, 6, 0) }),
    ];
    const replay = buildEventReplay({ anchorAt: ANCHOR, items })!;
    expect(replay.buckets.map((b) => b.items.map((i) => i.id))).toEqual([
      ["d7-start", "d7-end"],
      ["d6-start"],
      [],
      ["epoch"],
      ["d3-noon"],
      [],
      [],
      ["day-start", "day-end"],
    ]);
    expect(replay.total).toBe(7);
    expect(replay.droppedOutOfWindow).toBe(2);
    expect(replay.droppedNoTimestamp).toBe(0);
  });

  it("시간대 표기가 없는 ISO 시각은 UTC로 읽는다(브라우저 로컬 시간을 타지 않는다)", () => {
    expect(parseReplayTimestamp("2026-12-18 09:00")).toBe(Date.UTC(2026, 11, 18, 9, 0));
    expect(parseReplayTimestamp("2026-12-18T09:00")).toBe(Date.UTC(2026, 11, 18, 9, 0));
    expect(parseReplayTimestamp("2026-12-18T09:00:00+09:00")).toBe(Date.UTC(2026, 11, 18, 0, 0));
    const replay = buildEventReplay({ anchorAt: ANCHOR, items: [input({ id: "kst", at: "2026-12-18T09:00:00+09:00" })] })!;
    expect(replay.buckets[5]!.label).toBe("D-2");
    expect(replay.buckets[5]!.items[0]!.at).toBe(Date.UTC(2026, 11, 18, 0, 0));
  });

  it("날짜만 확인된 공식 문서는 하루 정밀도로 세우고, 같은 시각이면 분 정밀도 뒤에 둔다", () => {
    const replay = buildEventReplay({
      anchorAt: ANCHOR,
      items: [
        input({ id: "doc-day", kind: "official", at: "2026-12-18", precision: "day" }),
        input({ id: "news-noon", kind: "news", at: "2026-12-18T12:00:00Z" }),
        input({ id: "news-midnight", kind: "news", at: "2026-12-18T00:00:00Z" }),
      ],
    })!;
    const d2 = replay.buckets[5]!;
    expect(d2.label).toBe("D-2");
    expect(d2.items.map((i) => i.id)).toEqual(["news-midnight", "doc-day", "news-noon"]);
    expect(d2.items[1]!.precision).toBe("day");
    expect(replayItemClock(d2.items[1]!, false)).toBe("12-18 · 날짜만");
    expect(replayItemClock(d2.items[1]!, true)).toBe("12-18 · date only");
    expect(replayItemClock(d2.items[2]!, false)).toBe("12-18 12:00 UTC");
  });

  it("기준 시각이 숫자가 아니면 리플레이를 만들지 않는다", () => {
    expect(buildEventReplay({ anchorAt: Number.NaN, items: [input({ id: "a", at: ANCHOR })] })).toBeNull();
    expect(buildEventReplay({ anchorAt: Number.POSITIVE_INFINITY, items: [] })).toBeNull();
  });

  it("같은 주소는 한 번만 싣고 겹친 수를 센다", () => {
    const replay = buildEventReplay({
      anchorAt: ANCHOR,
      items: [
        input({ id: "a", at: "2026-12-19T01:00:00Z", url: "https://ex.com/story/" }),
        input({ id: "b", at: "2026-12-19T02:00:00Z", url: "https://ex.com/story" }),
      ],
    })!;
    expect(replay.total).toBe(1);
    expect(replay.droppedDuplicate).toBe(1);
    expect(replay.buckets[6]!.items[0]!.id).toBe("a");
  });
});

describe("타임스탬프 누락 항목 제외", () => {
  it("시각이 없거나 해석할 수 없으면 어느 칸에도 넣지 않고 수만 센다", () => {
    const items: ReplayInputItem[] = [
      input({ id: "null", at: null }),
      input({ id: "undefined", at: undefined }),
      input({ id: "empty", at: "" }),
      input({ id: "spaces", at: "   " }),
      input({ id: "garbage", at: "not-a-date" }),
      input({ id: "bad-month", at: "2026-13-40" }),
      input({ id: "bare-year", at: "2026" }),
      input({ id: "nan", at: Number.NaN }),
      input({ id: "inf", at: Number.POSITIVE_INFINITY }),
      input({ id: "zero", at: 0 }),
      input({ id: "ok", at: "2026-12-19T08:00:00Z" }),
    ];
    const replay = buildEventReplay({ anchorAt: ANCHOR, items })!;
    expect(replay.droppedNoTimestamp).toBe(10);
    expect(replay.total).toBe(1);
    expect(replay.buckets.flatMap((b) => b.items).map((i) => i.id)).toEqual(["ok"]);
    expect(replay.buckets.slice(0, 6).every((b) => b.empty)).toBe(true);
  });

  it("parseReplayTimestamp는 숫자·ISO만 받는다", () => {
    expect(parseReplayTimestamp(Date.UTC(2026, 11, 19))).toBe(Date.UTC(2026, 11, 19));
    expect(parseReplayTimestamp("2026-12-19")).toBe(Date.UTC(2026, 11, 19));
    expect(parseReplayTimestamp("2026-12-19T08:30:00Z")).toBe(Date.UTC(2026, 11, 19, 8, 30));
    expect(parseReplayTimestamp(null)).toBeNull();
    expect(parseReplayTimestamp(undefined)).toBeNull();
    expect(parseReplayTimestamp("")).toBeNull();
    expect(parseReplayTimestamp("not-a-date")).toBeNull();
    expect(parseReplayTimestamp(Number.NaN)).toBeNull();
    expect(parseReplayTimestamp(Number.NEGATIVE_INFINITY)).toBeNull();
  });

  it("발행 날짜가 비어 있는 자동 수집 문서도 시각 미확인으로 빠진다", () => {
    const matches: PolledDocMatch[] = [
      {
        doc: {
          id: "p-null",
          issuerId: "us",
          kind: "statement",
          weight: "unilateral",
          title: "No date statement",
          url: "https://x.gov/p-null",
          publishedAt: null,
          summary: "",
          tags: "",
          feed: "f",
          agency: "a",
        } as unknown as PolledDocMatch["doc"],
        score: 1,
        reasons: { places: [], topics: [], terms: [], families: [], actor: false },
      },
    ];
    const items = replayPolledDocCandidates(matches, false);
    expect(items).toHaveLength(1);
    expect(items[0]!.at).toBeNull();
    const replay = buildEventReplay({ anchorAt: ANCHOR, items })!;
    expect(replay.droppedNoTimestamp).toBe(1);
    expect(replay.total).toBe(0);
  });
});

describe("빈 날짜 정직 표기 — 「기록 없음 (미수신 포함)」", () => {
  it("기록이 없는 날은 억지로 채우지 않고 비워 둔다", () => {
    const replay = buildEventReplay({
      anchorAt: ANCHOR,
      items: [input({ id: "event", kind: "event", at: ANCHOR, title: "Strike on port" })],
    })!;
    expect(replay.total).toBe(1);
    for (let i = 0; i < 7; i += 1) {
      expect(replay.buckets[i]!.empty).toBe(true);
      expect(replay.buckets[i]!.items).toEqual([]);
    }
    expect(replay.buckets[7]!.empty).toBe(false);
    expect(replay.buckets[7]!.items.map((i) => i.id)).toEqual(["event"]);
  });

  it("빈 날 문구는 한국어·영어 모두 정해진 문장이다", () => {
    expect(replayEmptyLabel(false)).toBe("기록 없음 (미수신 포함)");
    expect(replayEmptyLabel(true)).toBe("No record (includes not received)");
    expect(REPLAY_EMPTY_LABEL.ko).toBe("기록 없음 (미수신 포함)");
    expect(REPLAY_EMPTY_LABEL.en).toBe("No record (includes not received)");
  });

  it("제외 수는 있을 때만 정직하게 한 줄로 밝힌다", () => {
    expect(replayDroppedNote({ droppedNoTimestamp: 0, droppedOutOfWindow: 0, en: false })).toBeNull();
    expect(replayDroppedNote({ droppedNoTimestamp: 2, droppedOutOfWindow: 0, en: false })).toBe("제외: 시각 미확인 2건");
    expect(replayDroppedNote({ droppedNoTimestamp: 0, droppedOutOfWindow: 1, en: true })).toBe(
      "Excluded: 1 outside D-7 to D-day",
    );
    expect(replayDroppedNote({ droppedNoTimestamp: 1, droppedOutOfWindow: 3, en: false })).toBe(
      "제외: 시각 미확인 1건 · 7일 창 밖 3건",
    );
  });
});

describe("금지 문구 검증 — 과장 문구를 쓰지 않는다", () => {
  it("안내 문구는 정해진 문장 그대로다", () => {
    expect(replayDisclaimer(false)).toBe("공개 타임스탬프 기준 시간순 나열 · 인과관계 단정 아님");
    expect(replayDisclaimer(true)).toContain("public timestamps");
  });

  it("금지 문구 탐지기가 과장 표현을 잡는다", () => {
    for (const phrase of REPLAY_FORBIDDEN_PHRASES) {
      expect(hasForbiddenReplayPhrase(`이 리플레이는 ${phrase}했다`)).toBe(true);
    }
    expect(hasForbiddenReplayPhrase("공개 타임스탬프 기준 시간순 나열")).toBe(false);
  });

  it("리플레이가 만드는 모든 화면 문구에 금지 문구가 없다", () => {
    const copy: string[] = [
      replayDisclaimer(false),
      replayDisclaimer(true),
      replayEmptyLabel(false),
      replayEmptyLabel(true),
      replayDroppedNote({ droppedNoTimestamp: 2, droppedOutOfWindow: 1, en: false }) ?? "",
      replayDroppedNote({ droppedNoTimestamp: 2, droppedOutOfWindow: 1, en: true }) ?? "",
    ];
    for (const kind of Object.keys(REPLAY_KIND_LABEL) as Array<keyof typeof REPLAY_KIND_LABEL>) {
      copy.push(replayKindLabel(kind, false), replayKindLabel(kind, true));
    }
    for (const offset of [-7, -6, -5, -4, -3, -2, -1, 0]) copy.push(replayDayLabel(offset));
    copy.push(replayItemClock({ at: ANCHOR, precision: "minute" }, false));
    copy.push(replayItemClock({ at: ANCHOR, precision: "day" }, true));

    // 각 입력 묶음이 만드는 제목·설명까지 모두 검사한다
    const ukmto = replayUkmtoCandidates({
      incidents: [
        {
          id: "u1",
          incidentTypeName: "Attack",
          lat: 24.6,
          lng: 119.6,
          place: "Taiwan Strait",
          vesselName: "MV Test",
          utcDateOfIncident: "2026-12-18T04:00:00Z",
          utcDateCreated: "2026-12-18T05:00:00Z",
        },
      ],
      anchorLat: 24.5,
      anchorLng: 119.5,
      en: false,
    });
    const outages = replayOutageCandidates({
      alerts: [{ id: "o1", countryCode: "IR", countryName: "Iran", severity: "critical", startTime: "2026-12-19T01:00:00Z", condition: "< 0.25", url: "https://ioda.inetintel.cc.gatech.edu/x" }],
      iso2: "ir",
      en: false,
    });
    const energy = replayEnergyCandidates({
      anomalies: [
        {
          id: "e1",
          kind: "seismic",
          facilityName: "Bandar Abbas refinery",
          facilityNameKo: "반다르아바스 정유",
          lat: 27.1,
          lng: 56.2,
          eventLat: 27.2,
          eventLng: 56.3,
          magnitudeOrFrp: 3.4,
          distanceKm: 12,
          occurredAt: "2026-12-19T03:00:00Z",
          sourceUrl: "https://earthquake.usgs.gov/x",
        },
      ],
      anchorLat: 26.5,
      anchorLng: 56.2,
      en: false,
    });
    const poly = replayPolymarketCandidates({
      marketQuestion: "Iran strike on Israel before 2027?",
      marketUrl: "https://polymarket.com/event/x",
      inflections: [{ t: 1766200000, from: 0.32, to: 0.41, delta: 0.09, direction: "up" }],
      en: false,
    });
    const docs = replayOfficialDocCandidates([doc("d1", "2026-12-18", "Statement on Hormuz")], false);
    for (const group of [ukmto, outages, energy, poly, docs]) {
      for (const it of group) {
        copy.push(it.title, it.detail ?? "", it.source);
      }
    }

    for (const text of copy) {
      expect(hasForbiddenReplayPhrase(text), `금지 문구 발견: ${text}`).toBe(false);
    }
  });

  it("리플레이 컴포넌트 소스에도 금지 문구가 없다", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(path.resolve(here, "../components/globe/EventReplayScrubber.tsx"), "utf8");
    for (const phrase of REPLAY_FORBIDDEN_PHRASES) {
      expect(src, `컴포넌트에 금지 문구: ${phrase}`).not.toContain(phrase);
    }
    expect(src).toContain("replayDisclaimer");
    expect(src).toContain("replayEmptyLabel");
  });
});

describe("입력 묶음 → 리플레이 항목", () => {
  it("보도 풀에서 같은 사건 보도를 7일 창 기준으로 거른다", () => {
    const pool: NewsStreamItem[] = [
      newsRow({ id: "n-2h", title: "Iran says it seized a ship in the Strait of Hormuz", link: "https://a.com/1", pubDate: "2026-12-20T12:00:00Z" }),
      newsRow({ id: "n-4d", title: "Hormuz tanker traffic halts after seizure", link: "https://b.com/2", pubDate: "2026-12-16T09:00:00Z" }),
      newsRow({ id: "n-30d", title: "Hormuz tanker story from last month", link: "https://c.com/3", pubDate: "2026-11-20T09:00:00Z" }),
      newsRow({ id: "n-unrelated", title: "Unrelated football news", link: "https://d.com/4", pubDate: "2026-12-19T09:00:00Z" }),
    ];
    const candidates = replayNewsCandidates({ text: "Tanker seized in Hormuz", pool });
    expect(candidates.map((c) => c.id)).toEqual(["news:n-2h", "news:n-4d", "news:n-30d"]);

    const replay = buildEventReplay({ anchorAt: ANCHOR, items: candidates })!;
    expect(replay.buckets[7]!.items.map((i) => i.id)).toEqual(["news:n-2h"]);
    // 2026-12-16 = D-4 (index 3)
    expect(replay.buckets[3]!.label).toBe("D-4");
    expect(replay.buckets[3]!.items.map((i) => i.id)).toEqual(["news:n-4d"]);
    expect(replay.droppedOutOfWindow).toBe(1); // 한 달 전 보도는 창 밖
  });

  it("매칭 기사는 발행 시각이 그대로, 공식 문서는 날짜만 확인으로 들어간다", () => {
    const articles = replayArticleCandidates([
      { title: "Hormuz seizure report", url: "https://wire.com/1", source: "Wire", at: Date.parse("2026-12-18T06:00:00Z"), tier: 1, label: null },
    ]);
    expect(articles[0]).toMatchObject({ kind: "news", at: Date.parse("2026-12-18T06:00:00Z") });

    const docs = replayOfficialDocCandidates([doc("us-hormuz", "2026-12-18", "Statement on Hormuz")], false);
    expect(docs[0]).toMatchObject({ kind: "official", precision: "day", source: "미국", url: "https://x.gov/us-hormuz" });
    const replay = buildEventReplay({ anchorAt: ANCHOR, items: [...articles, ...docs] })!;
    expect(replay.buckets[5]!.items.map((i) => i.precision)).toEqual(["day", "minute"]);
    expect(replay.buckets[5]!.items.map((i) => i.kind)).toEqual(["official", "news"]);
  });

  it("UKMTO — 사건 좌표 500km 안의 해상 경보만, 사건 시각이 없으면 발표 시각을 쓴다", () => {
    const incidents = [
      { id: "near", incidentTypeName: "Attack", lat: 24.6, lng: 119.6, place: "Taiwan Strait", vesselName: "MV A", utcDateOfIncident: "2026-12-18T04:00:00Z", utcDateCreated: "2026-12-18T05:00:00Z" },
      { id: "near-created-only", incidentTypeName: "Advisory", lat: 24.4, lng: 119.4, place: null, vesselName: null, utcDateOfIncident: null, utcDateCreated: "2026-12-19T01:00:00Z" },
      { id: "near-no-date", incidentTypeName: "Suspicious Activity", lat: 24.8, lng: 119.8, place: null, vesselName: null, utcDateOfIncident: null, utcDateCreated: null },
      { id: "far", incidentTypeName: "Attack", lat: 14, lng: 42.5, place: "Red Sea", vesselName: "MV B", utcDateOfIncident: "2026-12-18T04:00:00Z", utcDateCreated: "2026-12-18T05:00:00Z" },
    ];
    const items = replayUkmtoCandidates({ incidents, anchorLat: 24.5, anchorLng: 119.5, en: false });
    expect(items.map((i) => i.id)).toEqual(["ukmto:near", "ukmto:near-created-only", "ukmto:near-no-date"]);
    expect(items[0]!.at).toBe(Date.parse("2026-12-18T04:00:00Z"));
    expect(items[1]!.at).toBe(Date.parse("2026-12-19T01:00:00Z"));
    expect(items[1]!.detail).toBe("발표 시각");
    expect(items[2]!.at).toBeNull();

    const replay = buildEventReplay({ anchorAt: ANCHOR, items })!;
    expect(replay.droppedNoTimestamp).toBe(1);
    expect(replay.total).toBe(2);

    // 사건 좌표가 없으면 해역을 가를 수 없으므로 하나도 붙이지 않는다
    expect(replayUkmtoCandidates({ incidents, anchorLat: null, anchorLng: null, en: false })).toEqual([]);
  });

  it("IODA 인터넷 장애 — 사건 나라(ISO2)의 신호만, 나라를 모르면 붙이지 않는다", () => {
    const alerts = [
      { id: "o-ir", countryCode: "IR", countryName: "Iran", severity: "critical", startTime: "2026-12-19T01:00:00Z", condition: "< 0.25", url: "https://ioda.inetintel.cc.gatech.edu/x" },
      { id: "o-ua", countryCode: "UA", countryName: "Ukraine", severity: "warning", startTime: "2026-12-18T01:00:00Z", condition: null, url: null },
    ];
    const items = replayOutageCandidates({ alerts, iso2: "ir", en: false });
    expect(items.map((i) => i.id)).toEqual(["outage:o-ir"]);
    expect(items[0]!.title).toBe("인터넷 장애 신호 — Iran");
    expect(items[0]!.detail).toBe("심각 · < 0.25");
    expect(replayOutageCandidates({ alerts, iso2: null, en: false })).toEqual([]);
  });

  it("에너지 이상 — 사건 좌표 300km 안의 것만", () => {
    const anomalies = [
      { id: "e-near", kind: "seismic" as const, facilityName: "Bandar Abbas refinery", facilityNameKo: "반다르아바스 정유", lat: 27.1, lng: 56.2, eventLat: 27.2, eventLng: 56.3, magnitudeOrFrp: 3.4, distanceKm: 12, occurredAt: "2026-12-19T03:00:00Z", sourceUrl: "https://earthquake.usgs.gov/x" },
      { id: "e-far", kind: "thermal" as const, facilityName: "Far facility", facilityNameKo: "먼 시설", lat: 50, lng: 30, eventLat: 50, eventLng: 30, magnitudeOrFrp: 120, distanceKm: 5, occurredAt: "2026-12-19T03:00:00Z", sourceUrl: "https://firms.modaps.eosdis.nasa.gov/x" },
    ];
    const items = replayEnergyCandidates({ anomalies, anchorLat: 26.5, anchorLng: 56.2, en: false });
    expect(items.map((i) => i.id)).toEqual(["energy:e-near"]);
    expect(items[0]!.detail).toBe("M3.4 · 12km");
    expect(replayEnergyCandidates({ anomalies, anchorLat: null, anchorLng: null, en: false })).toEqual([]);
    const replay = buildEventReplay({ anchorAt: ANCHOR, items })!;
    expect(replay.buckets[6]!.items.map((i) => i.id)).toEqual(["energy:e-near"]);
  });

  it("Polymarket 확률 급변 — 유닉스 초를 ms로 옮기고 질문이 없으면 만들지 않는다", () => {
    const items = replayPolymarketCandidates({
      marketQuestion: "Iran strike on Israel before 2027?",
      marketUrl: "https://polymarket.com/event/x",
      inflections: [{ t: 1766200000, from: 0.32, to: 0.41, delta: 0.09, direction: "up" }],
      en: false,
    });
    expect(items).toHaveLength(1);
    expect(items[0]!.at).toBe(1766200000 * 1000);
    expect(items[0]!.kind).toBe("polymarket");
    expect(items[0]!.title).toContain("확률 급변 · 32% → 41%");
    expect(items[0]!.detail).toBe("상승 9%p");
    expect(replayPolymarketCandidates({ marketQuestion: "", inflections: [{ t: 1, from: 0, to: 1, delta: 1, direction: "up" }], en: false })).toEqual([]);
  });
});
