import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";
import {
  findBodyDate,
  findTimeCue,
  nearestMention,
  verifyIncidentGeo,
} from "@/lib/geoVerify/geoVerify";
import {
  geoPlaceLabel,
  geoPlaceLines,
  geoTimeLabel,
  geoTimeLines,
  geoUncheckedLines,
} from "@/lib/geoVerify/geoVerifyText";

const PUBLISHED = Date.parse("2026-12-20T06:00:00Z");

function liveua(over: Partial<LiveuamapEvent> = {}): StackItem {
  const ev: LiveuamapEvent = {
    id: "lu-1",
    regionId: "ukraine",
    resid: 1,
    theater: "russia-ukraine",
    lat: 49.99,
    lng: 36.23,
    title: "Russian missile strike on Kharkiv, explosions reported",
    body: "",
    sourceUrl: "https://example.org/post",
    publishedAt: new Date(PUBLISHED).toISOString(),
    tags: [],
    ...over,
  };
  return {
    id: ev.id,
    source: "liveua",
    at: Date.parse(ev.publishedAt),
    title: ev.title,
    titleEn: ev.title,
    place: ev.placeLabel ?? ev.regionId,
    lat: ev.lat,
    lng: ev.lng,
    sea: null,
    liveua: ev,
    times: { publishedAt: Date.parse(ev.publishedAt) },
  };
}

describe("verifyIncidentGeo — 위치", () => {
  it("출처 좌표가 본문 지명 자리면 「지명 일치」", () => {
    const v = verifyIncidentGeo({ item: liveua(), sensorApplicable: true, physical: { checkedAt: "x", evidence: [], unavailable: [] } });
    expect(v.place.basis).toBe("source-coords");
    expect(v.place.level).toBe("agree");
    expect(v.place.nearest?.distanceKm).toBeLessThanOrEqual(5);
  });

  it("UKMTO 좌표가 본문 해역에서 수천 km 떨어지면 「위치 어긋남」 (알제리에 찍힌 아덴만 사건)", () => {
    const item: StackItem = {
      id: "ukmto:248",
      source: "ukmto",
      at: PUBLISHED,
      title: "Attack · Tanker",
      place: "Gulf of Aden",
      lat: 28.25,
      lng: 5.04,
      sea: null,
      detail: "Vessel reported an explosion in the Gulf of Aden.",
      times: { occurredAt: PUBLISHED - 3_600_000, publishedAt: PUBLISHED },
    };
    const v = verifyIncidentGeo({ item, sensorApplicable: true, physical: null });
    expect(v.place.level).toBe("conflict");
    expect(v.place.nearest!.distanceKm).toBeGreaterThan(1000);
    const lines = geoPlaceLines(v, "UKMTO", "ko").join(" ");
    expect(lines).toContain("좌표가 틀렸을 수 있습니다");
    expect(geoPlaceLabel(v.place.level, "ko").tone).toBe("bad");
    // 시각은 출처가 밝힌 사건 시각
    expect(v.time.basis).toBe("source-occurred");
    expect(v.time.level).toBe("source");
  });

  it("센서가 같은 자리·시각을 잡으면 위치·시각 모두 「센서 일치」", () => {
    const v = verifyIncidentGeo({
      item: liveua(),
      sensorApplicable: true,
      physical: {
        checkedAt: "2026-12-20T06:10:00Z",
        evidence: [{ kind: "firms", strength: "medium", distanceKm: 3.2, timeDeltaMinutes: 40 }],
        unavailable: [],
      },
    });
    expect(v.place.level).toBe("sensor");
    expect(v.time.level).toBe("sensor");
    expect(geoPlaceLines(v, "Liveuamap", "ko").join(" ")).toContain("위성 열점(FIRMS) 3.2km·+40분");
  });

  it("약한 센서 근거만 있으면 올리지 않고, 센서 기록이 없다고 적는다", () => {
    const v = verifyIncidentGeo({
      item: liveua(),
      sensorApplicable: true,
      physical: { checkedAt: "x", evidence: [{ kind: "firms", strength: "weak", distanceKm: 7, timeDeltaMinutes: 600 }], unavailable: ["neptun"] },
    });
    expect(v.place.level).toBe("agree");
    expect(v.unchecked).toContain("sensor-unavailable");
    expect(geoPlaceLines(v, "Liveuamap", "ko").join(" ")).toContain("일이 없었다는 뜻은 아닙니다");
    expect(geoUncheckedLines(v, "ko").join(" ")).toContain("공습 위협 항적(NEPTUN)");
  });

  it("어긋난 좌표는 센서가 잡아도 「위치 어긋남」으로 남는다", () => {
    const v = verifyIncidentGeo({
      item: liveua({ lat: 46.48, lng: 30.73 }), // 오데사 좌표에 하르키우 글
      sensorApplicable: true,
      physical: { checkedAt: "x", evidence: [{ kind: "firms", strength: "medium", distanceKm: 2, timeDeltaMinutes: 5 }], unavailable: [] },
    });
    expect(v.place.level).toBe("conflict");
  });

  it("RSS 기사 좌표는 본문 지명으로 찾은 추정이고 센서 대조 대상이 아니다", () => {
    const item: StackItem = {
      id: "rss-1",
      source: "rss",
      at: PUBLISHED,
      title: "Drone attack reported near Kharkiv",
      titleEn: "Drone attack reported near Kharkiv",
      place: "russia-ukraine",
      lat: 49.9935,
      lng: 36.2304,
      sea: null,
      sourceLabel: "Reuters",
      times: { publishedAt: PUBLISHED },
    };
    const v = verifyIncidentGeo({ item, sensorApplicable: false });
    expect(v.place.basis).toBe("text");
    expect(v.place.level).toBe("inferred");
    expect(v.place.resolvedLabel).toBeTruthy();
    expect(v.unchecked).toContain("sensor-not-applicable");
    expect(v.time.level).toBe("published");
    expect(v.unchecked).toContain("occurred-unknown");
    expect(geoTimeLines(v, "Reuters", "ko").join(" ")).toContain("언제 일어났는지는 글에 없습니다");
  });

  it("텔레그램 대체 속보 좌표는 사전 중심점(추정)으로 적는다", () => {
    const v = verifyIncidentGeo({ item: liveua({ origin: "telegram", placeLabel: "Kharkiv" }), sensorApplicable: false });
    expect(v.place.basis).toBe("dictionary");
    expect(v.place.level).toBe("inferred");
    expect(geoPlaceLines(v, "Telegram", "ko")[0]).toContain("정확한 타격 지점이 아닙니다");
  });

  it("좌표가 없으면 「위치 자료 없음」", () => {
    const item: StackItem = { id: "x", source: "rss", at: PUBLISHED, title: "t", place: "", lat: Number.NaN, lng: Number.NaN, sea: null };
    const v = verifyIncidentGeo({ item });
    expect(v.place.level).toBe("none");
    expect(v.unchecked).not.toContain("no-mention");
  });

  it("사건 파일은 편집자가 찍은 좌표와 시각을 그대로 밝힌다", () => {
    const item: StackItem = {
      id: "case:c1",
      source: "case",
      at: PUBLISHED,
      title: "케이스",
      place: "편집 지점",
      lat: 10,
      lng: 10,
      sea: null,
      caseId: "c1",
    };
    const v = verifyIncidentGeo({
      item,
      caseIncident: {
        place: { label: "편집 지점", lat: 10, lng: 10, precision: "point", source: "editor" },
        occurredAt: "2026-12-19T22:00:00Z",
        occurredAtSource: "editor",
      },
    });
    expect(v.place.basis).toBe("editor");
    expect(v.place.level).toBe("editor");
    expect(v.time.level).toBe("editor");
    expect(v.unchecked).toContain("no-mention");
  });
});

describe("verifyIncidentGeo — 시각·사진", () => {
  it("본문 날짜가 발표보다 이틀 넘게 앞서면 「날짜 확인 필요」", () => {
    const v = verifyIncidentGeo({ item: liveua({ body: "Footage from the strike on December 10 circulated today." }) });
    expect(v.time.bodyDate).toBe("2026-12-10");
    expect(v.time.level).toBe("conflict");
    expect(geoTimeLines(v, "Liveuamap", "ko").join(" ")).toContain("옛 사진·영상을 다시 올린 것일 수 있습니다");
    expect(geoTimeLabel(v.time.level, "ko").tone).toBe("bad");
  });

  it("발표 당일 날짜는 본문 날짜로 쓰고, 뒤 날짜(예정일)는 쓰지 않는다", () => {
    expect(verifyIncidentGeo({ item: liveua({ body: "Strike on 20 December at dawn." }) }).time.level).toBe("body");
    const future = verifyIncidentGeo({ item: liveua({ body: "Talks are set for December 28." }) });
    expect(future.time.level).toBe("published");
  });

  it("사진·영상이 붙으면 사람이 대조해야 한다고 적는다", () => {
    const v = verifyIncidentGeo({
      item: liveua({ imageUrls: ["https://a/1.jpg", "https://a/2.jpg"], imageUrl: "https://a/1.jpg", videoUrl: "https://a/v.mp4" }),
    });
    expect(v.media).toEqual({ photos: 2, videos: 1 });
    expect(geoUncheckedLines(v, "ko").join(" ")).toContain("사진 2장·영상 1개의 촬영 장소·시각은 아직 대조하지 않았습니다");
    expect(geoUncheckedLines(v, "en").join(" ")).toContain("2 photos and 1 video");
  });
});

describe("본문 날짜·단서", () => {
  it("여러 표기를 읽는다", () => {
    expect(findBodyDate("on 2026-12-18 at night", PUBLISHED)).toBe("2026-12-18");
    expect(findBodyDate("12월 19일 새벽 공습", PUBLISHED)).toBe("2026-12-19");
    expect(findBodyDate("Dec. 19, explosions", PUBLISHED)).toBe("2026-12-19");
    expect(findBodyDate("19th December", PUBLISHED)).toBe("2026-12-19");
    expect(findBodyDate("no date here", PUBLISHED)).toBeNull();
  });

  it("발표보다 뒤인 해 없는 날짜는 지난해로 본다", () => {
    const jan = Date.parse("2026-01-02T00:00:00Z");
    expect(findBodyDate("December 30", jan)).toBe("2025-12-30");
  });

  it("상대 시각 단서", () => {
    expect(findTimeCue("Explosions overnight in the city")).toBe("overnight");
    expect(findTimeCue("간밤에 공습")).toBe("간밤");
    expect(findTimeCue("nothing")).toBeNull();
  });

  it("가장 가까운 지명은 해역을 넓게 본다", () => {
    const n = nearestMention(26.0, 56.5, [
      { label: "도시", lat: 27.0, lng: 56.5, precision: "city" },
      { label: "해협", lat: 26.6, lng: 56.25, precision: "region" },
    ]);
    expect(n?.label).toBe("해협");
  });
});
