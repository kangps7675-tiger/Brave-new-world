import { describe, expect, it } from "vitest";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";
import {
  filterBySea,
  hasStackLocation,
  isShipIncident,
  mergeStackItems,
  seaForPoint,
  splitShipAndFront,
  stackItemFromCase,
  stackItemFromFlashHero,
  stackItemFromLiveua,
  stackItemFromNewsItem,
  stackItemFromUkmto,
  stackTier,
  type StackItem,
  hasSourceLocation,
} from "./build";

function ev(over: Partial<LiveuamapEvent>): LiveuamapEvent {
  return {
    id: "a",
    regionId: "yemen",
    resid: 1,
    theater: "middle-east",
    lat: 26.5,
    lng: 56.3,
    title: "Tanker hit",
    body: "",
    sourceUrl: "https://liveuamap.com/",
    publishedAt: "2026-10-16T10:00:00Z",
    tags: [],
    ...over,
  } as LiveuamapEvent;
}

describe("선박 사건 분류", () => {
  it("해역 안 + 선박 키워드면 선박 사건", () => {
    const it = stackItemFromLiveua(ev({ title: "Tanker hit near Hormuz" }), false)!;
    expect(isShipIncident(it)).toBe(true);
  });

  it("해역 안이어도 선박 내용이 아니면 일반 소식", () => {
    const it = stackItemFromLiveua(ev({ title: "Shelling reported in village" }), false)!;
    expect(isShipIncident(it)).toBe(false);
  });

  it("선박 키워드가 있어도 해역 밖이면 일반 소식", () => {
    const it = stackItemFromLiveua(ev({ title: "Tanker hit", lat: 49, lng: 32 }), false)!;
    expect(it.sea).toBeNull();
    expect(isShipIncident(it)).toBe(false);
  });

  it("한국어 제목도 키워드로 잡는다", () => {
    const it = stackItemFromLiveua(ev({ title: "x", titleKo: "호르무즈 인근 유조선 피격" }), true)!;
    expect(isShipIncident(it)).toBe(true);
  });

  it("UKMTO·내 케이스는 항상 선박 사건", () => {
    const u = stackItemFromUkmto({
      id: "1",
      lat: 12.5,
      lng: 43.4,
      place: "Mocha",
      region: null,
      incidentTypeName: "Attack",
      vesselName: "ABC",
      vesselType: "Tanker",
      detail: null,
      utcDateOfIncident: "2026-10-16T08:00:00Z",
    })!;
    expect(u.source).toBe("ukmto");
    expect(u.title).toBe("Attack · Tanker · ABC");
    expect(u.vesselName).toBe("ABC");
    expect(u.vesselType).toBe("Tanker");
    expect(isShipIncident(u)).toBe(true);
  });

  it("UKMTO는 좌표·시각이 깨지면 버린다", () => {
    const base = {
      id: "1",
      place: null,
      region: null,
      incidentTypeName: "Attack",
      vesselName: null,
      vesselType: null,
      detail: null,
    };
    expect(stackItemFromUkmto({ ...base, lat: Number.NaN, lng: 1, utcDateOfIncident: "2026-10-16T08:00:00Z" })).toBeNull();
    expect(stackItemFromUkmto({ ...base, lat: 1, lng: 1, utcDateOfIncident: null })).toBeNull();
  });

  it("UKMTO 자리표시어 선박명(TKR·-·.)은 이름이 아니다", () => {
    const base = {
      id: "7",
      lat: 12.9,
      lng: 47.9,
      place: "Gulf of Aden",
      region: null,
      incidentTypeName: "Attack",
      vesselType: "Tanker ",
      detail: "A Master of an LNG Tanker reported being approached by a skiff",
      utcDateOfIncident: "2026-10-17T10:30:00Z",
    };
    for (const vesselName of ["TKR", "tkr", "-", ".", "MERCHANT"]) {
      const it = stackItemFromUkmto({ ...base, vesselName })!;
      expect(it.vesselName).toBeNull();
      expect(it.title).toBe("Attack · Tanker");
      expect(it.sea).toBe("gulf_of_aden");
    }
  });

  it("한글 모드면 UKMTO 사건 유형·선종·지명을 한글로", () => {
    const it = stackItemFromUkmto(
      {
        id: "k",
        lat: 12.9,
        lng: 47.9,
        place: "Gulf of Aden",
        region: null,
        incidentTypeName: "Attack",
        vesselName: "TKR",
        vesselType: "Tanker ",
        detail: null,
        utcDateOfIncident: "2026-10-17T10:30:00Z",
      },
      true,
    )!;
    expect(it.title).toBe("공격 · 유조선");
    expect(it.place).toBe("아덴만");
  });

  it("UKMTO 경고(Advisory·Suspicious Activity)는 스택에 넣지 않는다", () => {
    const base = {
      id: "9",
      lat: 12.5,
      lng: 43.4,
      place: "Mocha",
      region: null,
      vesselName: null,
      vesselType: null,
      detail: null,
      utcDateOfIncident: "2026-10-16T08:00:00Z",
    };
    expect(stackItemFromUkmto({ ...base, incidentTypeName: "Advisory" })).toBeNull();
    expect(stackItemFromUkmto({ ...base, incidentTypeName: "Suspicious Activity" })).toBeNull();
    expect(stackItemFromUkmto({ ...base, incidentTypeName: "Hijack" })).not.toBeNull();
  });

  it("liveuamap 속보에서 선박명·선종을 읽는다 (확실할 때만)", () => {
    const named = stackItemFromLiveua(ev({ title: "MV Rubymar hit by missile, bulk carrier on fire" }), false)!;
    expect(named.vesselName).toBe("Rubymar");
    expect(named.vesselType).toBe("bulk");
    const anon = stackItemFromLiveua(ev({ title: "A tanker was hit near Hormuz" }), false)!;
    expect(anon.vesselName).toBeNull();
    expect(anon.vesselType).toBe("tanker");
  });

  it("아덴만을 해역으로 분류한다", () => {
    expect(seaForPoint(12.0, 48.5)).toBe("gulf_of_aden");
    expect(seaForPoint(14, 42.5)).toBe("red_sea");
  });

  it("군함·일반 해운 소식은 선박 사건이 아니다", () => {
    const warship = stackItemFromLiveua(ev({ title: "Destroyer attacked by drone near Hormuz" }), false)!;
    const transit = stackItemFromLiveua(ev({ title: "Tanker transits Hormuz" }), false)!;
    expect(isShipIncident(warship)).toBe(false);
    expect(isShipIncident(transit)).toBe(false);
  });

  it("스택과 전선 소식으로 가른다", () => {
    const a = stackItemFromLiveua(ev({ id: "a", title: "Tanker hit" }), false)!;
    const b = stackItemFromLiveua(ev({ id: "b", title: "Shelling", lat: 49, lng: 32 }), false)!;
    const { ship, front } = splitShipAndFront([a, b]);
    expect(ship.map((i) => i.id)).toEqual(["a"]);
    expect(front.map((i) => i.id)).toEqual(["b"]);
  });
});

describe("incidentStack", () => {
  it("해역을 박스로 분류한다", () => {
    expect(seaForPoint(26.5, 56.3)).toBe("hormuz");
    expect(seaForPoint(14, 42.5)).toBe("red_sea");
    expect(seaForPoint(43, 34)).toBe("black_sea");
    expect(seaForPoint(58, 20)).toBe("baltic");
    expect(seaForPoint(0, 0)).toBeNull();
    expect(seaForPoint(Number.NaN, 1)).toBeNull();
  });

  it("발행 시각이 깨진 속보는 버린다", () => {
    expect(stackItemFromLiveua(ev({ publishedAt: "nope" }), true)).toBeNull();
  });

  it("한국어 제목을 우선하고 없으면 원문을 쓴다", () => {
    expect(stackItemFromLiveua(ev({ titleKo: "유조선 피격" }), true)?.title).toBe("유조선 피격");
    expect(stackItemFromLiveua(ev({ titleKo: "유조선 피격" }), false)?.title).toBe("Tanker hit");
  });

  it("병합은 id 중복 제거, 최신순, 상한 적용", () => {
    const mk = (id: string, at: number): StackItem => ({
      id,
      source: "liveua",
      at,
      title: id,
      place: "",
      lat: 0,
      lng: 0,
      sea: null,
    });
    const out = mergeStackItems([[mk("a", 1), mk("b", 3)], [mk("a", 1), mk("c", 2)]], 2);
    expect(out.map((i) => i.id)).toEqual(["b", "c"]);
  });

  it("해역 필터", () => {
    const a = stackItemFromLiveua(ev({ id: "h" }), true)!;
    const b = stackItemFromLiveua(ev({ id: "r", lat: 14, lng: 42.5 }), true)!;
    expect(filterBySea([a, b], "red_sea").map((i) => i.id)).toEqual(["r"]);
    expect(filterBySea([a, b], null)).toHaveLength(2);
  });

  it("케이스는 좌표가 있어야 스택에 들어간다", () => {
    const base = {
      id: "case_1",
      article: { text: "기사 본문" },
      eventType: "maritime",
      claims: [],
      verdict: "partial",
      rev: 1,
    };
    const withPlace = {
      ...base,
      incident: {
        place: { label: "호르무즈", lat: 26.5, lng: 56.3, precision: "point", source: "editor" },
        occurredAt: "2026-10-16T10:00:00Z",
        occurredAtSource: "editor",
      },
    };
    const it = stackItemFromCase(withPlace as never);
    expect(it?.id).toBe("case:case_1");
    expect(it?.sea).toBe("hormuz");
    expect(it?.verdict).toBe("partial");
    expect(
      stackItemFromCase({
        ...base,
        incident: { place: null, occurredAt: null, occurredAtSource: "none" },
      } as never),
    ).toBeNull();
  });
});

describe("RSS 신속속보 → 속보창 한 건", () => {
  const hero = (over: Record<string, unknown>) =>
    ({
      id: "rss-1",
      title: "Strike reported",
      titleKo: "타격 보도",
      link: "https://example.com/a",
      source: "Reuters",
      pubDate: "2026-11-13T12:00:00Z",
      theater: "middle-east",
      summary: "summary",
      ...over,
    }) as never;

  it("좌표가 없으면 NaN으로 두고 hasStackLocation이 false", () => {
    const it = stackItemFromFlashHero(hero({}), true)!;
    expect(it.source).toBe("rss");
    expect(it.title).toBe("타격 보도");
    expect(hasStackLocation(it)).toBe(false);
    expect(it.sea).toBeNull();
    expect(stackTier(it)).toBe("flash");
  });

  it("좌표가 있으면 해역 분류까지 된다", () => {
    const it = stackItemFromFlashHero(hero({ lat: 26.5, lng: 56.3 }), false)!;
    expect(hasStackLocation(it)).toBe(true);
    expect(it.sea).toBe("hormuz");
    expect(it.title).toBe("Strike reported");
  });

  it("liveuamap 출신이나 시각이 깨진 건은 건너뛴다", () => {
    expect(stackItemFromFlashHero(hero({ flashSource: "liveuamap" }), true)).toBeNull();
    expect(stackItemFromFlashHero(hero({ pubDate: "nope" }), true)).toBeNull();
  });

  it("liveua는 field 층", () => {
    expect(stackTier({ source: "liveua" })).toBe("field");
  });
});

describe("하단 뉴스 기사 → 사건 파일 한 건", () => {
  const news = (over: Record<string, unknown>) =>
    ({
      id: "feed-9",
      title: "Missile strike reported near port",
      titleKo: "항구 인근 미사일 타격 보도",
      link: "https://example.com/news/9",
      source: "Reuters",
      publisher: "Reuters",
      pubDate: "2026-12-07T01:20:00Z",
      theater: "middle-east",
      trustTier: 1,
      summary: "Port area hit, no casualty report yet",
      bodyKo: "항만 일대 피격. 사상자 보고는 아직 없음",
      ...over,
    }) as never;

  it("제목·요약·출처·시각·원문 URL을 그대로 사건 파일의 재료로 옮긴다", () => {
    const it = stackItemFromNewsItem(news({}), true)!;
    expect(it.id).toBe("feed-9");
    expect(it.source).toBe("rss");
    expect(stackTier(it)).toBe("flash");
    expect(it.title).toBe("항구 인근 미사일 타격 보도");
    expect(it.detail).toBe("항만 일대 피격. 사상자 보고는 아직 없음");
    // 화면은 번역문을 보여 주되, 근거 매칭은 원문 영어로 한다
    expect(it.titleEn).toBe("Missile strike reported near port");
    expect(it.detailEn).toBe("Port area hit, no casualty report yet");
    expect(it.sourceLabel).toBe("Reuters");
    expect(it.url).toBe("https://example.com/news/9");
    expect(it.at).toBe(Date.parse("2026-12-07T01:20:00Z"));
  });

  it("좌표를 모르면 NaN — 지도 핀만 빠지고 사건 파일은 열린다", () => {
    const it = stackItemFromNewsItem(news({}), false)!;
    expect(hasStackLocation(it)).toBe(false);
    expect(it.sea).toBeNull();
    expect(it.title).toBe("Missile strike reported near port");
  });

  it("좌표를 알면 해역 분류까지 된다", () => {
    const it = stackItemFromNewsItem(news({}), true, { lat: 26.5, lng: 56.3 })!;
    expect(hasStackLocation(it)).toBe(true);
    expect(it.sea).toBe("hormuz");
  });

  it("시각이 깨졌거나 제목이 빈 건은 건너뛴다", () => {
    expect(stackItemFromNewsItem(news({ pubDate: "nope" }), true)).toBeNull();
    expect(stackItemFromNewsItem(news({ title: "  ", titleKo: "" }), true)).toBeNull();
  });
});

describe("hasSourceLocation — 수신함 카드에 좌표를 적어도 되는 건", () => {
  it("RSS 속보는 제목 지명에서 붙인 좌표라 빼고, 출처가 보낸 좌표만 남긴다", () => {
    expect(hasSourceLocation({ source: "rss", lat: 26.5, lng: 56.2 })).toBe(false);
    expect(hasSourceLocation({ source: "liveua", lat: 48.5, lng: 37.9 })).toBe(true);
    expect(hasSourceLocation({ source: "ukmto", lat: 12.6, lng: 43.4 })).toBe(true);
    expect(hasSourceLocation({ source: "liveua", lat: Number.NaN, lng: Number.NaN })).toBe(false);
  });
});
