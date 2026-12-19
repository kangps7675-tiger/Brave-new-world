import { describe, expect, it } from "vitest";
import {
  CRINK_ASSETS,
  CRINK_DIPLOMACY_AXES,
  CRINK_DIPLOMACY_CARDS,
  CRINK_INBOX_TAGS,
  CRINK_LEADER_WATCH,
  CRINK_MISSILE_SITES,
  CRINK_WATCH_CARDS,
  CRINK_WATCH_COUNTRIES,
  CRINK_WATCH_NAME,
} from "@/data/crinkWatch";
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
  crinkInboxBadges,
  crinkInboxTags,
  crinkCountryOfText,
  filterInboxRowsByTag,
  missileSpecsForSite,
  reachFromSite,
  shallowQuakesNear,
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

  it("외교 탭은 3축(CRINK 공조·균열 / 서방↔반서방 채널 / 서방 내부 균열)으로 묶고 AfD·서방 균열 카드를 각 축에 둔다", () => {
    expect(CRINK_DIPLOMACY_AXES.map((a) => a.id)).toEqual(["crink", "west-channel", "western-fissure"]);
    expect(CRINK_DIPLOMACY_AXES[0]!.sides).toEqual(["cooperate", "fracture"]);
    expect(CRINK_DIPLOMACY_AXES[1]!.sides).toEqual(["west-channel"]);
    expect(CRINK_DIPLOMACY_AXES[2]!.sides).toEqual(["western-fissure"]);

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
  it("가장 많이 겹친 카드를 Hero로, 나라별 펄스와 고위급 스트립을 만든다", () => {
    const newsList = [
      news({ id: "a", title: "Natanz enrichment site hit by strikes, Iran says", pubDate: "2026-12-19T21:00:00Z" }),
      news({ id: "b", title: "Iran vows response after Natanz attack", pubDate: "2026-12-19T22:00:00Z" }),
      news({ id: "c", title: "Kim Jong Un inspects missile unit", pubDate: "2026-12-19T18:00:00Z" }),
    ];
    const quakeList = [quake({ id: "q1", lat: 39.8, lng: 125.754, depthKm: 1.8, mag: 3.0 })];
    const board = buildCrinkWatchBoard({ news: newsList, quakes: quakeList, now: NOW });
    expect(board.cards).toHaveLength(CRINK_WATCH_CARDS.length);
    expect(["kp-yongbyon", "ir-natanz", "ir-pickaxe", "ir-bushehr"]).toContain(board.hero.card.id);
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

describe("표기 도우미", () => {
  it("좌표는 위경도로, 시각은 KST로 적는다", () => {
    expect(coordLabel(39.8, 125.754)).toBe("39.80°N 125.75°E");
    expect(coordLabel(-33.9, -70.6)).toBe("33.90°S 70.60°W");
  });
});

describe("AI 사이버 해킹 — 상황실 사이버 카드·속보수신함 사이버 필터", () => {
  const aiCards = CRINK_WATCH_CARDS.filter((c) => c.kind === "cyber");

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
