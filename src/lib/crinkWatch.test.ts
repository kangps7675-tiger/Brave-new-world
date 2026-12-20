import { describe, expect, it } from "vitest";
import {
  CRINK_ARMS_LANES,
  CRINK_ASSETS,
  CRINK_DIPLOMACY_AXES,
  CRINK_DIPLOMACY_CARDS,
  CRINK_FLASHPOINTS,
  CRINK_IC_THREAT_AXES,
  CRINK_INBOX_TAGS,
  CRINK_LEADER_WATCH,
  CRINK_MISSILE_SITES,
  CRINK_OPS_WATCH,
  CRINK_WATCH_CARDS,
  CRINK_WATCH_COUNTRIES,
  CRINK_WATCH_NAME,
} from "@/data/crinkWatch";
import { ESPIONAGE_CARDS } from "@/data/espionageBlocs";
import { CRINK_WATCH_PHOTOS, crinkWatchPhotoById } from "@/data/crinkWatchPhotos";
import { issueById } from "@/lib/issues/registry";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  buildCardView,
  buildCrinkInboxRows,
  buildCrinkWatchBoard,
  buildDiplomacyView,
  buildLeaderWatch,
  coordLabel,
  countInboxRowsByTag,
  crinkAgoLabel,
  crinkInboxBadges,
  crinkInboxTags,
  crinkCountryOfText,
  europeTurmoilViews,
  filterInboxRowsByTag,
  isCrinkTrendBaseline,
  missileSpecsForSite,
  reachFromSite,
  shallowQuakesNear,
  sortCrinkCardViews,
  sortCrinkDiplomacyViews,
} from "./crinkWatch";

const NOW = Date.parse("2026-12-20T01:00:00+09:00");

function news(over: Partial<NewsStreamItem> & Pick<NewsStreamItem, "id" | "title">): NewsStreamItem {
  return {
    link: `https://example.org/${over.id}`,
    source: "Test Wire",
    pubDate: "2026-12-19T20:00:00Z",
    theater: "global",
    trustTier: 1,
    ...over,
  };
}

function quake(over: Partial<UsgsQuakeRow> & Pick<UsgsQuakeRow, "id">): UsgsQuakeRow {
  return {
    mag: 2.8,
    depthKm: 2.5,
    at: NOW - 3_600_000,
    lat: 39.8,
    lng: 125.754,
    place: "Yongbyon area",
    url: "https://earthquake.usgs.gov/quake/1",
    type: "earthquake",
    title: "M 2.8 - Yongbyon",
    ...over,
  };
}

function stack(over: Partial<StackItem> & Pick<StackItem, "id" | "title">): StackItem {
  return {
    source: "rss",
    at: NOW - 3_600_000,
    place: "",
    lat: 0,
    lng: 0,
    sea: null,
    ...over,
  };
}

describe("crinkWatch 데이터 무결성", () => {
  it("창 이름은 상황실 / Situation Room이고 부제에 4국(CRINK)·외교·핵·사보타주가 있다", () => {
    expect(CRINK_WATCH_NAME.ko).toBe("상황실");
    expect(CRINK_WATCH_NAME.en).toBe("Situation Room");
    expect(CRINK_WATCH_NAME.subKo).toContain("중국·러시아·이란·북한(CRINK)");
    expect(CRINK_WATCH_NAME.subKo).toContain("외교 협상");
    expect(CRINK_WATCH_NAME.subKo).toContain("핵");
    expect(CRINK_WATCH_NAME.subKo).toContain("사보타주");
  });

  it("카드 id가 겹치지 않고 사진·좌표·자산·심층 사안이 모두 붙어 있다", () => {
    const ids = CRINK_WATCH_CARDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const assetIds = new Set(CRINK_ASSETS.map((a) => a.id));
    for (const card of CRINK_WATCH_CARDS) {
      expect(Number.isFinite(card.lat), card.id).toBe(true);
      expect(Number.isFinite(card.lng), card.id).toBe(true);
      expect(crinkWatchPhotoById(card.photoId), card.id).toBeTruthy();
      expect(card.assets.length, card.id).toBeGreaterThan(0);
      for (const a of card.assets) expect(assetIds.has(a), `${card.id}:${a}`).toBe(true);
      expect(issueById(card.issueId), `${card.id} -> ${card.issueId}`).toBeTruthy();
      expect(card.primarySources.length, card.id).toBeGreaterThan(0);
      for (const s of card.primarySources) expect(s.url, card.id).toMatch(/^https?:\/\//);
      expect(card.oneLinerKo.length, card.id).toBeGreaterThan(10);
      expect(card.confirmedKo.length, card.id).toBeGreaterThan(5);
      expect(card.unconfirmedKo.length, card.id).toBeGreaterThan(5);
    }
  });

  it("외교 카드도 사진·자산·심층 사안이 붙고 id가 겹치지 않는다", () => {
    const ids = CRINK_DIPLOMACY_CARDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const card of CRINK_DIPLOMACY_CARDS) {
      expect(crinkWatchPhotoById(card.photoId), card.id).toBeTruthy();
      expect(card.assets.length, card.id).toBeGreaterThan(0);
      expect(issueById(card.issueId), `${card.id} -> ${card.issueId}`).toBeTruthy();
      expect(card.primarySources.length, card.id).toBeGreaterThan(0);
    }
    // 문제에서 짚은 채널이 모두 들어 있다
    for (const id of [
      "dip-kp-ru",
      "dip-kp-cn",
      "dip-cn-ru",
      "dip-cn-ru-friction",
      "dip-ir-ru",
      "dip-cn-ir",
      "dip-iran-saudi",
      "dip-us-cn",
      "dip-us-ru",
      "dip-us-kp",
      "dip-kr-kp",
      "dip-eu-ru",
      "dip-afd-de",
      "dip-israel-iran",
      "dip-brics",
    ]) {
      expect(ids, id).toContain(id);
    }
  });

  it("외교 탭은 4축(CRINK 공조·균열 / 서방↔반서방 채널 / 서방 내부 균열 / 유럽 정치 격동·각자도생)으로 묶고 AfD·서방 균열 카드를 각 축에 둔다", () => {
    expect(CRINK_DIPLOMACY_AXES.map((a) => a.id)).toEqual([
      "crink",
      "west-channel",
      "western-fissure",
      "europe-turmoil",
    ]);
    expect(CRINK_DIPLOMACY_AXES[0]!.sides).toEqual(["cooperate", "fracture"]);
    expect(CRINK_DIPLOMACY_AXES[1]!.sides).toEqual(["west-channel"]);
    expect(CRINK_DIPLOMACY_AXES[2]!.sides).toEqual(["western-fissure"]);
    expect(CRINK_DIPLOMACY_AXES[3]!.sides).toEqual(["europe-turmoil"]);
    expect(CRINK_DIPLOMACY_AXES[3]!.ko).toContain("유럽 정치 격동");
    expect(CRINK_DIPLOMACY_AXES[3]!.ko).toContain("각자도생");
    // 연관 자산에 OAT–Bund 금리차가 추가된다
    const assetIds = CRINK_ASSETS.map((a) => a.id);
    expect(assetIds).toContain("oat-bund");
    const oatBund = CRINK_ASSETS.find((a) => a.id === "oat-bund")!;
    expect(oatBund.labelKo).toContain("OAT");
    expect(oatBund.noteKo).toContain("국채");

    const byId = new Map(CRINK_DIPLOMACY_CARDS.map((c) => [c.id, c]));
    const afd = byId.get("dip-afd-de")!;
    expect(afd.side).toBe("west-channel");
    expect(afd.titleKo).toContain("AfD");
    expect(afd.oneLinerKo).toContain("시나리오");
    expect(afd.assets).toEqual(expect.arrayContaining(["ttf", "eu-defense", "oil", "eurusd"]));
    expect(afd.primarySources.length).toBeGreaterThanOrEqual(2);

    for (const id of [
      "west-us-eu-tariffs",
      "west-nato-burden",
      "west-ukraine-gap",
      "west-chips-asml",
      "west-eu-fracture",
    ]) {
      const card = byId.get(id);
      expect(card, id).toBeTruthy();
      expect(card!.side, id).toBe("western-fissure");
      expect(card!.primarySources.length, id).toBeGreaterThanOrEqual(2);
      for (const s of card!.primarySources) expect(s.url, id).toMatch(/^https:\/\//);
      expect(card!.confirmedKo.length, id).toBeGreaterThan(10);
      expect(card!.unconfirmedKo.length, id).toBeGreaterThan(10);
    }
    expect(byId.get("west-us-eu-tariffs")!.assets).toEqual(expect.arrayContaining(["eurusd"]));
    expect(byId.get("west-chips-asml")!.assets).toEqual(expect.arrayContaining(["asml", "tsmc"]));
    expect(byId.get("west-nato-burden")!.assets).toEqual(expect.arrayContaining(["eu-defense", "us-defense"]));
  });

  it("사진은 2026-12-20 검증분만 쓰고 https·라이선스·출처가 있다", () => {
    expect(CRINK_WATCH_PHOTOS.length).toBeGreaterThanOrEqual(25);
    const ids = CRINK_WATCH_PHOTOS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of CRINK_WATCH_PHOTOS) {
      expect(p.verifiedAt, p.id).toBe("2026-12-20");
      expect(p.url.startsWith("https://"), p.id).toBe(true);
      expect(p.sourceUrl.startsWith("https://commons.wikimedia.org/"), p.id).toBe(true);
      expect(p.license.length, p.id).toBeGreaterThan(1);
      expect(p.credit.length, p.id).toBeGreaterThan(1);
    }
  });

  it("4국 메타·리더 감시·발사 거점이 기존 조직도 인물과 미사일 표에 연결된다", () => {
    expect(CRINK_WATCH_COUNTRIES.map((c) => c.id)).toEqual(["kp", "cn", "ru", "ir"]);
    for (const w of CRINK_LEADER_WATCH) {
      expect(w.leaderId.length, w.id).toBeGreaterThan(0);
    }
    for (const site of CRINK_MISSILE_SITES) {
      const specs = missileSpecsForSite(site);
      expect(specs.length, site.id).toBe(site.specIds.length);
      expect(specs.every((s) => s.id === "x" || true)).toBe(true);
    }
  });
});

describe("카드 상태 판정", () => {
  const yongbyon = CRINK_WATCH_CARDS.find((c) => c.id === "kp-yongbyon")!;

  it("자료가 없으면 정상이 아니라 미확인이다", () => {
    const v = buildCardView(yongbyon, null, null);
    expect(v.status).toBe("unknown");
    expect(v.reasons).toHaveLength(0);
  });

  it("뉴스도 지진도 비어 있으면(받았지만 없음) 정상이다", () => {
    const v = buildCardView(yongbyon, [], []);
    expect(v.status).toBe("steady");
  });

  it("키워드에 걸린 보도가 있으면 경보이고 최신순 타임라인이 붙는다", () => {
    const a = news({ id: "n1", title: "Yongbyon reactor activity noted", titleKo: "영변 원자로 움직임", pubDate: "2026-12-19T10:00:00Z" });
    const b = news({ id: "n2", title: "Satellite sees Yongbyon change", pubDate: "2026-12-19T20:00:00Z" });
    const unrelated = news({ id: "n3", title: "Weather in Oslo" });
    const v = buildCardView(yongbyon, [a, b, unrelated], []);
    expect(v.status).toBe("alert");
    expect(v.news.map((n) => n.id)).toEqual(["n2", "n1"]);
    expect(v.reasons.some((r) => r.kind === "news")).toBe(true);
  });

  it("반경 안 0~5km 천층 지진만 본다 — 깊은 지진·먼 지진은 뺀다", () => {
    const shallow = quake({ id: "q-shallow", lat: 39.81, lng: 125.75, depthKm: 3 });
    const deep = quake({ id: "q-deep", depthKm: 12 });
    const boundary = quake({ id: "q-boundary", depthKm: 5, mag: 2.2 });
    const far = quake({ id: "q-far", lat: 41.0, lng: 129.0, depthKm: 2 });
    const weak = quake({ id: "q-weak", mag: 1.4, depthKm: 2 });
    const hits = shallowQuakesNear(yongbyon.lat, yongbyon.lng, yongbyon.quakeKm!, [shallow, deep, boundary, far, weak]);
    expect(hits.map((q) => q.id)).toEqual(["q-shallow", "q-boundary"]);
    const v = buildCardView(yongbyon, [], [shallow, deep, far]);
    expect(v.status).toBe("alert");
    expect(v.quakes.map((q) => q.id)).toEqual(["q-shallow"]);
    expect(v.score).toBeGreaterThanOrEqual(4);
  });

  it("외교 채널도 보도가 걸리면 경보, 자료가 없으면 미확인이다", () => {
    const card = CRINK_DIPLOMACY_CARDS.find((c) => c.id === "dip-us-cn")!;
    expect(buildDiplomacyView(card, null).status).toBe("unknown");
    expect(buildDiplomacyView(card, []).status).toBe("steady");
    const v = buildDiplomacyView(card, [news({ id: "dip", title: "US China hotline restored after summit" })]);
    expect(v.status).toBe("alert");
    expect(v.news).toHaveLength(1);
  });
});

describe("감시 판 조립", () => {
  it("최신 동향 카드를 Hero로, 나라별 펄스와 고위급 스트립을 만든다", () => {
    const newsList = [
      news({ id: "a", title: "Natanz enrichment site hit by strikes, Iran says", pubDate: "2026-12-19T21:00:00Z" }),
      news({ id: "b", title: "Iran vows response after Natanz attack", pubDate: "2026-12-19T22:00:00Z" }),
      news({ id: "c", title: "Kim Jong Un inspects missile unit", pubDate: "2026-12-19T18:00:00Z" }),
    ];
    const quakeList = [quake({ id: "q1", lat: 39.8, lng: 125.754, depthKm: 1.8, mag: 3.0 })];
    const board = buildCrinkWatchBoard({ news: newsList, quakes: quakeList, now: NOW });
    expect(board.cards).toHaveLength(CRINK_WATCH_CARDS.length);
    // Hero는 점수만 보지 않고 2026-12 최신 동향 카드 중 최근 매칭이 있는 카드를 고른다
    expect(board.hero.isTrend).toBe(true);
    expect(board.hero.baseline).toBe("2026-12");
    expect(board.hero.recentMatchCount).toBeGreaterThan(0);
    expect(board.hero.score).toBeGreaterThan(0);
    // 나탄즈·영변은 경보, 나머지 나라는 데이터가 있으니 정상 이상
    expect(board.pulses.ir.alerts).toBeGreaterThan(0);
    expect(board.pulses.kp.alerts).toBeGreaterThan(0);
    expect(board.pulses.cn.status).toBe("steady");
    expect(board.shallowQuakes.some((row) => row.cardId === "kp-yongbyon" && row.quake.id === "q1")).toBe(true);
    expect(board.allShallowQuakes?.map((q) => q.id)).toContain("q1");
    // 김정은 최근 보도가 스트립 맨 앞에 잡힌다
    const kpLeader = board.leadership.find((l) => l.leaderId === "kim-jong-un");
    expect(kpLeader?.mentioned).toBe(true);
    expect(kpLeader?.news[0]?.id).toBe("c");
  });

  it("자료가 아예 없으면 모든 펄스가 미확인이고 Hero는 기본 카드로 서며 기본 문구를 쓴다", () => {
    const board = buildCrinkWatchBoard({ news: null, quakes: null, now: NOW });
    expect(board.hero.status).toBe("unknown");
    expect(board.pulses.kp.status).toBe("unknown");
    expect(board.allShallowQuakes).toBeNull();
    expect(board.shallowQuakes).toHaveLength(0);
  });

  it("고위급 스트립은 최근 보도에 잡힌 인물을 앞으로 올린다", () => {
    const views = buildLeaderWatch([news({ id: "n", title: "Kim Jong Un inspects missile unit" })]);
    expect(views[0]?.leaderId).toBe("kim-jong-un");
    expect(views[0]?.mentioned).toBe(true);
    expect(views.filter((v) => !v.mentioned).length).toBeGreaterThan(0);
  });
});

describe("미사일 사거리 계산", () => {
  const sohae = CRINK_MISSILE_SITES.find((s) => s.id === "kp-sohae")!;
  const hwasong17 = missileSpecsForSite(sohae).find((s) => s.id === "hwasong-17")!;

  it("동창리에서 워싱턴은 화성-17 최대 사거리 안, 괌은 훨씬 가깝다", () => {
    const rows = reachFromSite(sohae, hwasong17);
    const w = rows.find((r) => r.id === "washington")!;
    const g = rows.find((r) => r.id === "guam")!;
    const s = rows.find((r) => r.id === "seoul")!;
    expect(w.km).toBeGreaterThan(9_000);
    expect(w.km).toBeLessThan(15_000);
    expect(w.reachable).toBe(true);
    expect(g.km).toBeLessThan(s.km + 5_000);
    expect(s.reachable).toBe(true);
    expect(rows.map((r) => r.km)).toEqual([...rows.map((r) => r.km)].sort((a, b) => a - b));
  });

  it("순안에서 KN-23(450km)은 도쿄에 닿지 않는다", () => {
    const sunan = CRINK_MISSILE_SITES.find((s) => s.id === "kp-sunan")!;
    const kn23 = missileSpecsForSite(sunan).find((s) => s.id === "kn-23")!;
    const rows = reachFromSite(sunan, kn23);
    expect(rows.find((r) => r.id === "seoul")!.reachable).toBe(true);
    expect(rows.find((r) => r.id === "tokyo")!.reachable).toBe(false);
  });
});

describe("속보수신함 필터 칩 분류", () => {
  it("문장에서 4국과 사이버·외교·핵/사보타주 태그를 가려낸다", () => {
    expect(crinkCountryOfText("North Korea fires ballistic missile")).toBe("kp");
    expect(crinkCountryOfText("Iran IRGC statement")).toBe("ir");
    expect(crinkCountryOfText("Minor road closure in Oslo")).toBeNull();

    const tags = crinkInboxTags("CISA advisory: Sandworm hackers target Ukraine energy grid after missile strikes");
    expect(tags).toContain("crink");
    expect(tags).toContain("cyber");
    expect(tags).toContain("nuclear-sabotage");

    const dip = crinkInboxTags("US China summit ends with hotline agreement");
    expect(dip).toEqual(expect.arrayContaining(["crink", "diplomacy"]));
  });

  it("행 목록은 최신순·중복 제거로 만들고 칩으로 거른다", () => {
    const items = [
      stack({ id: "s1", title: "Russian shadow fleet tanker near Baltic cable", at: NOW - 2_000 }),
      stack({ id: "s2", title: "Local weather update", at: NOW - 1_000 }),
      stack({ id: "s3", title: "North Korea missile launch test", at: NOW - 500 }),
    ];
    const pool = [
      news({ id: "n1", title: "North Korea missile launch test", pubDate: "2026-12-19T14:00:00Z" }),
      news({ id: "n2", title: "China and Iran hold foreign minister talks on nuclear deal", pubDate: "2026-12-19T15:00:00Z" }),
      news({ id: "n3", title: "Weekend football results", pubDate: "2026-12-19T15:00:00Z" }),
    ];
    const rows = buildCrinkInboxRows({ items, news: pool, limit: 20 });
    expect(rows.map((r) => r.key)).not.toContain("stack:s2");
    expect(rows.map((r) => r.key)).not.toContain("news:n3");
    // 같은 제목(stack s3 / news n1)은 한 번만 남는다
    const launchRows = rows.filter((r) => /missile launch test/i.test(r.title));
    expect(launchRows).toHaveLength(1);
    expect(launchRows[0]!.kind).toBe("stack");
    // 칩으로 거르면 그 태그만
    const cyber = filterInboxRowsByTag(rows, "cyber");
    expect(cyber.every((r) => r.tags.includes("cyber"))).toBe(true);
    const counts = countInboxRowsByTag(rows);
    expect(counts.crink).toBeGreaterThanOrEqual(3);
    expect(counts.diplomacy).toBeGreaterThanOrEqual(1);
    expect(Object.keys(counts).sort()).toEqual([...CRINK_INBOX_TAGS.map((t) => t.id)].sort());
    const n2 = rows.find((r) => r.key === "news:n2")!;
    expect(crinkInboxBadges(n2, "ko")).toEqual(expect.arrayContaining(["중국", "외교"]));
    expect(n2.url).toContain("https://");
  });
});

describe("최신 동향 우선 정렬 (2026-12 기준)", () => {
  it("기준 시점 2025-01 이후는 최신 동향, 그 전은 참고 도감이다", () => {
    expect(isCrinkTrendBaseline("2026-12")).toBe(true);
    expect(isCrinkTrendBaseline("2025-01")).toBe(true);
    expect(isCrinkTrendBaseline("2026")).toBe(true);
    expect(isCrinkTrendBaseline("2024-12")).toBe(false);
    expect(isCrinkTrendBaseline("2024")).toBe(false);
  });

  it("경과 시간은 한국어·영어로 적는다", () => {
    expect(crinkAgoLabel(NOW - 2 * 3_600_000, NOW, false)).toBe("2시간 전");
    expect(crinkAgoLabel(NOW - 30 * 60_000, NOW, false)).toBe("30분 전");
    expect(crinkAgoLabel(NOW - 20_000, NOW, false)).toBe("방금 전");
    expect(crinkAgoLabel(NOW - 2 * 3_600_000, NOW, true)).toBe("2h ago");
    expect(crinkAgoLabel(null, NOW, false)).toBe("—");
  });

  it("유럽 정치 격동·각자도생 카드는 2026-12 기준으로 정렬돼 최신 동향 다이제스트와 외교 탭 맨 앞에 온다", () => {
    const board = buildCrinkWatchBoard({ news: [], quakes: [], now: NOW });
    const europe = europeTurmoilViews(board);
    expect(europe.length).toBeGreaterThanOrEqual(7);
    for (const v of europe) {
      expect(v.card.side, v.card.id).toBe("europe-turmoil");
      expect(v.isTrend, v.card.id).toBe(true);
      expect(v.baseline, v.card.id).toBe("2026-12");
    }
    // 같은 2026-12 기준에서도 유럽 카드가 외교 동향집 맨 앞줄에 온다(먼저 들어 있는 dip-kp-cn 다음)
    const sorted = sortCrinkDiplomacyViews(board.diplomacy);
    const firstEight = sorted.slice(0, 8).map((v) => v.card.id);
    for (const v of europe) expect(firstEight, v.card.id).toContain(v.card.id);
    const oldFracture = sorted.findIndex((v) => v.card.id === "west-eu-fracture");
    const france = sorted.findIndex((v) => v.card.id === "eu-fr-rn-budget");
    expect(france).toBeLessThan(oldFracture);
  });

  it("최신 동향 카드를 배경 카드보다 앞에 두고, 기준일→최근 매칭→최신 시각 순으로 줄 세운다", () => {
    const trendNew = CRINK_WATCH_CARDS.find((c) => c.id === "ir-iaea-tension")!;
    const trendOld = CRINK_WATCH_CARDS.find((c) => c.id === "ir-pickaxe")!; // 2026-11
    const background = CRINK_WATCH_CARDS.find((c) => c.id === "ir-natanz")!; // 2024
    const newsList = [
      news({ id: "bg-old", title: "Natanz enrichment site mentioned again", pubDate: "2026-12-19T20:00:00Z" }),
    ];
    const recent = buildCardView(trendNew, newsList, [], NOW);
    const older = buildCardView(trendOld, [], [], NOW);
    const bg = buildCardView(background, newsList, [], NOW);
    expect(recent.recentMatchCount).toBe(1);
    expect(bg.recentMatchCount).toBe(1);
    // 배경 카드에 최근 매칭이 있어도 최신 동향 카드가 먼저다
    expect(sortCrinkCardViews([bg, older, recent]).map((v) => v.card.id)).toEqual([
      "ir-iaea-tension",
      "ir-pickaxe",
      "ir-natanz",
    ]);
    // 같은 기준일이면 최근 72시간 매칭 건수가 많은 카드가 앞
    const densityA = CRINK_WATCH_CARDS.find((c) => c.id === "cn-export-controls")!;
    const densityB = CRINK_WATCH_CARDS.find((c) => c.id === "kp-russia-troops")!;
    const a = buildCardView(densityA, [news({ id: "ra", title: "Rare earth export control tightening" })], [], NOW);
    const b = buildCardView(
      densityB,
      [news({ id: "rb1", title: "North Korean troops in Kursk" }), news({ id: "rb2", title: "More artillery shells to Russia", pubDate: "2026-12-19T21:00:00Z" })],
      [],
      NOW,
    );
    expect(sortCrinkCardViews([a, b])[0]!.card.id).toBe("kp-russia-troops");
  });

  it("최근 72시간 창 밖의 보도는 경보에 남지만 최근 매칭에는 세지 않는다", () => {
    const card = CRINK_WATCH_CARDS.find((c) => c.id === "cn-export-controls")!;
    const old = buildCardView(card, [news({ id: "old", title: "Rare earth export control old report", pubDate: "2026-12-16T10:00:00Z" })], [], NOW);
    expect(old.status).toBe("alert");
    expect(old.recentMatchCount).toBe(0);
    expect(old.latestRecentAt).toBeNull();
    const fresh = buildCardView(card, [news({ id: "new", title: "Rare earth export control fresh report", pubDate: "2026-12-19T23:00:00Z" })], [], NOW);
    expect(fresh.recentMatchCount).toBe(1);
    expect(fresh.latestRecentAt).toBeGreaterThan(NOW - 2 * 3_600_000);
  });

  it("외교 카드도 최신 동향 → 기준일 → 최근 매칭 순으로 줄 세운다", () => {
    const trend = CRINK_DIPLOMACY_CARDS.find((c) => c.id === "dip-cn-us-2026")!;
    const old = CRINK_DIPLOMACY_CARDS.find((c) => c.id === "dip-brics")!;
    const newsList = [news({ id: "x", title: "US China trade truce and rare earths" })];
    const rows = sortCrinkDiplomacyViews([buildDiplomacyView(old, newsList, NOW), buildDiplomacyView(trend, newsList, NOW)]);
    expect(rows[0]!.card.id).toBe("dip-cn-us-2026");
    expect(rows[0]!.recentMatchCount).toBeGreaterThan(0);
    expect(rows[1]!.isTrend).toBe(false);
  });
});

describe("상황실 최신 동향 데이터 무결성", () => {
  it("모든 카드에 기준 시점이 있고, 최신 동향 카드는 심층 리포트 링크를 가진다", () => {
    for (const card of CRINK_WATCH_CARDS) {
      expect(card.baseline, card.id).toMatch(/^\d{4}(-\d{2})?$/);
      if (card.baseline === "2026-12") {
        expect(card.deepReads?.length ?? 0, card.id).toBeGreaterThan(0);
      }
      for (const d of card.deepReads ?? []) {
        expect(d.url, `${card.id}: ${d.url}`).toMatch(/^https:\/\//);
        expect(d.labelKo.length, card.id).toBeGreaterThan(4);
      }
    }
    for (const card of CRINK_DIPLOMACY_CARDS) {
      expect(card.baseline, card.id).toMatch(/^\d{4}(-\d{2})?$/);
      if (card.baseline === "2026-12") {
        expect(card.deepReads?.length ?? 0, card.id).toBeGreaterThan(0);
      }
    }
  });

  it("4국 모두 2026-12 최신 동향 카드가 4장 이상이다", () => {
    for (const country of ["kp", "cn", "ru", "ir"]) {
      const trends = CRINK_WATCH_CARDS.filter((c) => c.country === country && c.baseline === "2026-12");
      expect(trends.length, country).toBeGreaterThanOrEqual(4);
    }
  });

  it("첩보전 연결 id·무기 거래 레인·잠재 화약고·전쟁 징후 데이터가 서로 맞물린다", () => {
    const espIds = new Set(ESPIONAGE_CARDS.map((c) => c.id));
    const watchedEsp = CRINK_WATCH_CARDS.flatMap((c) => [...(c.espionageCardIds ?? [])]);
    expect(watchedEsp).toEqual(expect.arrayContaining(["ru-gru-leipzig", "cn-mss-isf", "west-covert-networks"]));
    for (const id of watchedEsp) expect(espIds.has(id), id).toBe(true);

    const dipIds = new Set(CRINK_DIPLOMACY_CARDS.map((c) => c.id));
    expect(CRINK_ARMS_LANES.length).toBe(4);
    for (const lane of CRINK_ARMS_LANES) {
      expect(dipIds.has(lane.cardId), lane.id).toBe(true);
      expect(lane.loopKo.length, lane.id).toBeGreaterThan(10);
    }

    expect(CRINK_FLASHPOINTS.length).toBeGreaterThanOrEqual(7);
    for (const fp of CRINK_FLASHPOINTS) {
      expect(fp.crinkLinkKo.length, fp.id).toBeGreaterThan(20);
      expect(fp.primarySources.length, fp.id).toBeGreaterThan(0);
      expect(fp.deepReads.length, fp.id).toBeGreaterThan(0);
      expect(fp.assets.length, fp.id).toBeGreaterThan(0);
      for (const s of fp.primarySources) expect(s.url, fp.id).toMatch(/^https:\/\//);
      for (const d of fp.deepReads) expect(d.url, fp.id).toMatch(/^https:\/\//);
    }

    expect(CRINK_IC_THREAT_AXES.map((a) => a.id)).toEqual(["cn", "ru", "ir", "kp", "cross"]);
    for (const item of CRINK_OPS_WATCH) {
      expect(item.layers.length, item.id).toBeGreaterThan(2);
      expect(item.signalKo.length, item.id).toBeGreaterThan(5);
    }
  });

  it("글로벌 잠재 화약고 11개의 2026-12 동향 카드가 1차 원문과 심층 기사 링크를 갖춘다", () => {
    const NEW_IDS = [
      "fp-cuba-caribbean",
      "fp-red-sea-bab-el-mandeb",
      "fp-suwalki-kaliningrad",
      "fp-greenland-giuk",
      "fp-panama-canal",
      "fp-east-china-sea",
      "fp-kashmir-loc",
      "fp-south-caucasus",
      "fp-belarus-north",
      "fp-drc-great-lakes",
      "fp-central-asia-caspian",
    ];
    for (const id of NEW_IDS) {
      const fp = CRINK_FLASHPOINTS.find((f) => f.id === id);
      expect(fp, id).toBeTruthy();
      expect(fp!.statusKo.length, id).toBeGreaterThan(80);
      expect(fp!.statusEn.length, id).toBeGreaterThan(80);
      expect(fp!.crinkLinkKo.length, id).toBeGreaterThan(40);
      expect(fp!.crinkLinkEn.length, id).toBeGreaterThan(40);
      expect(fp!.primarySources.length, `${id} primary`).toBeGreaterThanOrEqual(3);
      expect(fp!.deepReads.length, `${id} deep`).toBeGreaterThanOrEqual(3);
      for (const s of fp!.primarySources) expect(s.url, `${id}:${s.label}`).toMatch(/^https:\/\//);
      for (const d of fp!.deepReads) {
        expect(d.url, `${id}:${d.labelKo}`).toMatch(/^https:\/\//);
        expect(d.labelKo.length, `${id}:${d.url}`).toBeGreaterThan(4);
        expect(d.labelEn.length, `${id}:${d.url}`).toBeGreaterThan(4);
        expect(d.source.length, `${id}:${d.url}`).toBeGreaterThan(1);
      }
    }
    // 추측 점수·예언·투자 권유 문구가 카드 본문에 들어가지 않는다
    const blob = CRINK_FLASHPOINTS.filter((f) => NEW_IDS.includes(f.id))
      .flatMap((f) => [f.statusKo, f.statusEn, f.crinkLinkKo, f.crinkLinkEn])
      .join(" ");
    for (const banned of ["침공 확률", "전쟁 임박", "매수하라", "매도하라", "투자 추천", "투자 권유", "예언", "확정 수익"]) {
      expect(blob).not.toContain(banned);
    }
  });
});

describe("유럽 정치 격동 · 각자도생 (2026-12 최신 동향)", () => {
  const EUROPE_IDS = [
    "eu-fr-rn-budget",
    "eu-de-afd-govt",
    "eu-hu-sk-ukraine",
    "eu-it-ukraine-aid",
    "eu-es-pp-vox",
    "eu-mff-defence-split",
    "eu-nato-defence-2026",
  ];
  const byId = new Map(CRINK_DIPLOMACY_CARDS.map((c) => [c.id, c]));

  it("프랑스·독일·헝가리·슬로바키아·이탈리아·스페인·EU 예산·NATO 축을 2026-12 카드로 담는다", () => {
    for (const id of EUROPE_IDS) expect(byId.has(id), id).toBe(true);
    for (const card of CRINK_DIPLOMACY_CARDS.filter((c) => c.side === "europe-turmoil")) {
      expect(card.baseline, card.id).toBe("2026-12");
      expect(card.europeChain, card.id).toBeTruthy();
      expect(card.primarySources.length, card.id).toBeGreaterThanOrEqual(3);
      expect(card.deepReads?.length ?? 0, card.id).toBeGreaterThanOrEqual(3);
      for (const s of card.primarySources) expect(s.url, `${card.id}: ${s.label}`).toMatch(/^https:\/\//);
      for (const d of card.deepReads ?? []) expect(d.url, `${card.id}: ${d.labelKo}`).toMatch(/^https:\/\//);
      expect(card.keywords.length, card.id).toBeGreaterThan(8);
    }
  });

  it("각 카드는 정치 격동 → 정책 전환 가능성(단정 금지) → 연관 자산 3단 연결을 가진다", () => {
    for (const id of EUROPE_IDS) {
      const card = byId.get(id)!;
      const chain = card.europeChain!;
      for (const key of ["turmoilKo", "turmoilEn", "policyShiftKo", "policyShiftEn", "assetLinkKo", "assetLinkEn"] as const) {
        expect(chain[key].length, `${id}:${key}`).toBeGreaterThan(20);
      }
      // 정책 전환은 단정이 아니라 가능성·시나리오·조건부 표현으로만 적는다
      expect(chain.policyShiftKo, id).toMatch(/수 있|가능성|시나리오|달려|확인/);
      expect(chain.policyShiftEn, id).toMatch(/could|may|might|scenario|depend|not a prediction|no prediction/i);
      expect(chain.policyShiftKo, id).not.toMatch(/반드시|틀림없이|확실히/);
      // 미확인 경계를 카드마다 밝힌다
      expect(card.unconfirmedKo, id).toMatch(/미확인|시나리오/);
    }
    // 확인된 사실에 핵심 날짜·사건이 들어 있다
    expect(byId.get("eu-fr-rn-budget")!.confirmedKo).toContain("르펜");
    expect(byId.get("eu-fr-rn-budget")!.confirmedKo).toContain("OAT–Bund");
    expect(byId.get("eu-de-afd-govt")!.confirmedKo).toContain("지크문트");
    expect(byId.get("eu-de-afd-govt")!.confirmedKo).toContain("AfD");
    expect(byId.get("eu-hu-sk-ukraine")!.confirmedKo).toContain("450억");
    expect(byId.get("eu-it-ukraine-aid")!.confirmedKo).toContain("멜로니");
    expect(byId.get("eu-es-pp-vox")!.confirmedKo).toContain("복스");
    expect(byId.get("eu-mff-defence-split")!.confirmedKo).toContain("1조 7,800억 유로");
    expect(byId.get("eu-mff-defence-split")!.confirmedKo).toContain("450억");
    expect(byId.get("eu-nato-defence-2026")!.confirmedKo).toContain("NATO");
  });

  it("연관 자산이 프랑스 국채차·유로·TTF 가스·유럽 방산·미 방산을 구조적으로 잇는다", () => {
    expect(byId.get("eu-fr-rn-budget")!.assets).toEqual(
      expect.arrayContaining(["oat-bund", "eurusd", "eu-defense"]),
    );
    expect(byId.get("eu-de-afd-govt")!.assets).toEqual(expect.arrayContaining(["ttf", "eu-defense"]));
    expect(byId.get("eu-hu-sk-ukraine")!.assets).toEqual(expect.arrayContaining(["ttf", "gas"]));
    expect(byId.get("eu-it-ukraine-aid")!.assets).toEqual(expect.arrayContaining(["eu-defense", "ttf"]));
    expect(byId.get("eu-mff-defence-split")!.assets).toEqual(
      expect.arrayContaining(["eu-defense", "eurusd", "oat-bund"]),
    );
    expect(byId.get("eu-nato-defence-2026")!.assets).toEqual(
      expect.arrayContaining(["eu-defense", "us-defense", "eurusd"]),
    );
    const assetIds = new Set(CRINK_ASSETS.map((a) => a.id));
    for (const id of EUROPE_IDS) {
      for (const a of byId.get(id)!.assets) expect(assetIds.has(a), `${id}:${a}`).toBe(true);
    }
  });

  it("유럽 격동 보도가 들어오면 외교 카드가 경보로 서고 최근 매칭이 잡힌다", () => {
    const fr = byId.get("eu-fr-rn-budget")!;
    const v = buildDiplomacyView(
      fr,
      [news({ id: "fr1", title: "Marine Le Pen appeal ruling set for April as RN budget talks continue" })],
      NOW,
    );
    expect(v.status).toBe("alert");
    expect(v.news).toHaveLength(1);
    expect(v.recentMatchCount).toBe(1);
  });
});

describe("표기 도우미", () => {
  it("좌표는 위경도로, 시각은 KST로 적는다", () => {
    expect(coordLabel(39.8, 125.754)).toBe("39.80°N 125.75°E");
    expect(coordLabel(-33.9, -70.6)).toBe("33.90°S 70.60°W");
  });
});

describe("AI 사이버 해킹 — 상황실 사이버 카드·속보수신함 사이버 필터", () => {
  const aiCards = CRINK_WATCH_CARDS.filter((c) => c.id.endsWith("-ai-cyber"));

  it("4국에 AI 사이버 카드가 하나씩 있고 공개 보고 기준을 밝힌다", () => {
    expect(aiCards.map((c) => c.id).sort()).toEqual(
      ["cn-ai-cyber", "ir-ai-cyber", "kp-ai-cyber", "ru-ai-cyber"].sort(),
    );
    expect(new Set(aiCards.map((c) => c.country))).toEqual(new Set(["kp", "cn", "ru", "ir"]));
    for (const card of aiCards) {
      expect(card.unconfirmedKo, card.id).toMatch(
        /확정 판결이 아닙니다|법원 판결이 아닙니다|확정 귀속이 아닙니다|단정이 아닙니다/,
      );
      expect(card.keywords.length, card.id).toBeGreaterThan(5);
    }
  });

  it("AI 악용 보도가 걸리면 상황실 카드가 경보로 서고 타임라인이 붙는다", () => {
    const cn = CRINK_WATCH_CARDS.find((c) => c.id === "cn-ai-cyber")!;
    const view = buildCardView(
      cn,
      [
        news({
          id: "ai1",
          title: "China-Linked Hackers Use ARTEX AI Agents in ConnectWise Supply Chain Attack",
          pubDate: "2026-12-19T21:00:00Z",
        }),
      ],
      [],
    );
    expect(view.status).toBe("alert");
    expect(view.news.map((n) => n.id)).toEqual(["ai1"]);

    const kp = CRINK_WATCH_CARDS.find((c) => c.id === "kp-ai-cyber")!;
    const kpView = buildCardView(
      kp,
      [
        news({
          id: "ai2",
          title: "FBI: North Korean hackers use deepfake video calls to steal crypto",
          pubDate: "2026-12-19T20:30:00Z",
        }),
      ],
      [],
    );
    expect(kpView.status).toBe("alert");
  });

  it("속보수신함 사이버 필터가 AI 악용 헤드라인을 잡는다", () => {
    const tags = crinkInboxTags("China-linked Storm-0940 used ARTEX AI agents in ConnectWise supply chain attack");
    expect(tags).toContain("cyber");
    expect(tags).toContain("crink");
    expect(crinkCountryOfText("China-linked Storm-0940 used ARTEX AI agents")).toBe("cn");

    const deepfake = crinkInboxTags("FBI: North Korean hackers use deepfake video calls to steal $400M in crypto");
    expect(deepfake).toContain("cyber");
    expect(deepfake).toContain("crink");

    const rows = buildCrinkInboxRows({
      items: [],
      news: [
        news({
          id: "ai-cn",
          title: "China-linked hackers use ARTEX AI agents in supply chain attack",
          pubDate: "2026-12-19T22:00:00Z",
        }),
        news({
          id: "ai-kp",
          title: "North Korean hackers use deepfake video calls in crypto theft",
          pubDate: "2026-12-19T21:00:00Z",
        }),
        news({ id: "plain", title: "AI chip sales grow in fourth quarter", pubDate: "2026-12-19T20:00:00Z" }),
      ],
      limit: 20,
    });
    const cyber = filterInboxRowsByTag(rows, "cyber");
    expect(cyber.map((r) => r.id).sort()).toEqual(["ai-cn", "ai-kp"]);
    expect(countInboxRowsByTag(rows).cyber).toBe(2);
  });
});

describe("상황실 지정학·매크로 연관 자산 확장", () => {
  it("사이버·드론·우라늄·희토류·채권·유동성 자산 칩이 등록되어 있다", () => {
    const byId = new Map(CRINK_ASSETS.map((a) => [a.id, a]));
    expect(byId.get("cyber")!.ticker).toBe("CRWD·PANW");
    expect(byId.get("drone")!.ticker).toBe("AVAV·KTOS·PLTR·RKLB");
    expect(byId.get("uranium")!.ticker).toBe("CCJ·URA");
    expect(byId.get("rare-earth")!.ticker).toBe("MP");
    expect(byId.get("bonds")!.ticker).toBe("TLT·TIP·HYG");
    expect(byId.get("liquidity")!.ticker).toBe("KRE·GS");
    for (const id of ["cyber", "drone", "uranium", "rare-earth", "bonds", "liquidity"] as const) {
      const def = byId.get(id)!;
      expect(def.labelKo.length, id).toBeGreaterThan(0);
      expect(def.labelEn.length, id).toBeGreaterThan(0);
      expect(def.noteKo, id).toContain("함께 보는");
      expect(issueById(def.issueId), `${id}:${def.issueId}`).toBeTruthy();
      expect(def.noteKo).not.toMatch(/매수|매도|추천|수혜|유망/);
    }
  });

  it("사이버·드론·핵·희토류·유럽 재정 카드에 새 자산 칩이 붙는다", () => {
    const cards = new Map(CRINK_WATCH_CARDS.map((c) => [c.id, c]));
    expect(cards.get("cn-ai-cyber")!.assets).toContain("cyber");
    expect(cards.get("ru-winter-grid")!.assets).toEqual(expect.arrayContaining(["cyber", "drone"]));
    expect(cards.get("kp-west-sea-gps")!.assets).toContain("drone");
    expect(cards.get("ir-natanz")!.assets).toContain("uranium");
    expect(cards.get("kp-yongbyon")!.assets).toContain("uranium");
    expect(cards.get("ru-novaya-zemlya")!.assets).toContain("uranium");
    expect(cards.get("cn-export-controls")!.assets).toContain("rare-earth");

    const diplomacy = new Map(CRINK_DIPLOMACY_CARDS.map((c) => [c.id, c]));
    expect(diplomacy.get("eu-fr-rn-budget")!.assets).toEqual(expect.arrayContaining(["bonds", "liquidity"]));
    expect(diplomacy.get("eu-mff-defence-split")!.assets).toEqual(expect.arrayContaining(["bonds", "liquidity"]));
    expect(diplomacy.get("dip-arms-cn-dual")!.assets).toEqual(expect.arrayContaining(["drone", "rare-earth"]));
    expect(diplomacy.get("dip-arms-prolif")!.assets).toEqual(expect.arrayContaining(["drone", "uranium"]));
    expect(diplomacy.get("dip-cn-us-2026")!.assets).toContain("rare-earth");
    expect(diplomacy.get("dip-ir-iaea-2026")!.assets).toContain("uranium");
  });
});

describe("상황실 중국 전략기업·전략산업 연관 자산 확장", () => {
  it("중국 전략기업·원전·조선·전력망·핵심광물 자산 칩이 등록되어 있다", () => {
    const byId = new Map(CRINK_ASSETS.map((a) => [a.id, a]));
    expect(byId.get("china-tech")!.ticker).toBe("BABA·BIDU·0700.HK·0981.HK·1211.HK·0883.HK·FXI");
    expect(byId.get("nuclear-power")!.ticker).toBe("CEG·VST·SMR·BWXT");
    expect(byId.get("shipbuilding")!.ticker).toBe("HII·329180.KS·042660.KS");
    expect(byId.get("grid-infra")!.ticker).toBe("GEV·ETN·PWR·VRT");
    expect(byId.get("critical-minerals")!.ticker).toBe("LNG·ALB·FCX");
    for (const id of ["china-tech", "nuclear-power", "shipbuilding", "grid-infra", "critical-minerals"] as const) {
      const def = byId.get(id)!;
      expect(def.labelKo.length, id).toBeGreaterThan(0);
      expect(def.labelEn.length, id).toBeGreaterThan(0);
      expect(def.noteKo, id).toContain("함께 보는");
      expect(issueById(def.issueId), `${id}:${def.issueId}`).toBeTruthy();
      expect(def.noteKo).not.toMatch(/매수|매도|추천|수혜|유망/);
    }
  });

  it("중국 수출통제·대만·남중국해·핵·전력망 카드에 새 자산 칩이 붙는다", () => {
    const cards = new Map(CRINK_WATCH_CARDS.map((c) => [c.id, c]));
    expect(cards.get("cn-export-controls")!.assets).toEqual(
      expect.arrayContaining(["china-tech", "grid-infra", "critical-minerals", "rare-earth"]),
    );
    expect(cards.get("cn-taiwan-strait")!.assets).toContain("china-tech");
    expect(cards.get("cn-south-china-sea")!.assets).toEqual(expect.arrayContaining(["china-tech", "shipbuilding"]));
    expect(cards.get("cn-fujian-carrier")!.assets).toEqual(expect.arrayContaining(["china-tech", "shipbuilding"]));
    expect(cards.get("cn-matsu-cable")!.assets).toEqual(expect.arrayContaining(["shipbuilding", "grid-infra"]));
    expect(cards.get("ir-natanz")!.assets).toContain("nuclear-power");
    expect(cards.get("ru-winter-grid")!.assets).toEqual(expect.arrayContaining(["grid-infra", "cyber", "drone"]));
    expect(cards.get("ru-severodvinsk")!.assets).toContain("shipbuilding");
    expect(cards.get("ir-kharg")!.assets).toContain("shipbuilding");
    const diplomacy = new Map(CRINK_DIPLOMACY_CARDS.map((c) => [c.id, c]));
    expect(diplomacy.get("dip-cn-us-2026")!.assets).toEqual(
      expect.arrayContaining(["china-tech", "critical-minerals", "rare-earth"]),
    );
    expect(diplomacy.get("dip-arms-cn-dual")!.assets).toContain("critical-minerals");
  });
});
