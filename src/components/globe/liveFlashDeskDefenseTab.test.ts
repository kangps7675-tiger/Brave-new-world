import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { StackItem } from "@/lib/incidentStack/build";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { OfficialRecord } from "@/lib/officialRecords";
import {
  DEFENSE_DESK_EMPTY,
  DEFENSE_DESK_GUIDE,
  buildDefenseDeskRows,
  defenseA4OpenAt,
  defenseMediaOf,
  isDefenseDeskDoc,
  isDefenseRecord,
  openDefenseDeskRow,
} from "@/lib/liveDesk/defenseDesk";
import {
  DEFENSE_DOC_FILED_EVENT,
  DEFENSE_FLY_LABEL,
  DEFENSE_FLY_MS,
  DEFENSE_TAB_PULSE_CLASS,
  DEFENSE_TAB_PULSE_MS,
  defenseDocFiledMotionAllowed,
  defenseFlyArcPoint,
  defenseFlyKeyframes,
  emitDefenseDocFiledEvent,
  flyDefenseDocBadge,
  pulseDefenseTabState,
  runDefenseDocFiledMotion,
} from "@/lib/liveDesk/defenseDocFiled";

/**
 * 시그널 데스크 「국방부」 탭 + A4 → 국방부 탭 비행·반짝임 모션 (2026-12-22 지시).
 *  - 탭 순서: 전체 → UKMTO → 국방부 → 거시·국채 → 에너지·해운 → 통상·제재 → 안보·전보
 *  - 국방부 탭: 이미 받아 둔 `/api/official-docs`(officialDocs)만 재사용 — 추가 폴링 0건
 *  - 국방부/군(미 국방부·DVIDS·DSCA·주요국 국방부/합참) 문서만 남기고 외교부·입법·국영통신은 뺀다
 *  - A4가 닫히면 작은 공문 배지가 호를 그리며 날아가 국방부 탭이 2~3회 반짝인다(데스크톱만)
 */

const NOW = Date.parse("2026-12-22T09:00:00Z");

function doc(over: Partial<PolledDoc> & { id: string; url: string; feed: string; title: string }): PolledDoc {
  return {
    issuerId: "us",
    kind: "press-release",
    weight: "unilateral",
    publishedAt: "2026-12-22T08:00:00Z",
    summary: "",
    tags: "",
    agency: "",
    ...over,
  };
}

const dodDoc = doc({
  id: "dod-1",
  url: "https://www.war.gov/News/Releases/Release/Article/123/dod-statement/",
  feed: "미 국방부(DoD) 작전·전개 뉴스",
  title: "DoD statement on Red Sea operations",
  titleEn: "DoD statement on Red Sea operations",
  titleKo: "국방부, 홍해 작전 관련 성명",
  publishedAt: "2026-12-22T08:00:00Z",
  mediaUrl: "https://www.war.gov/images/1.jpg",
  mediaType: "image",
});

const dodContractsDoc = doc({
  id: "dod-contracts-1",
  url: "https://www.war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945&max=25",
  feed: "미 국방부 일일 방산 계약(Contracts)",
  title: "Contracts for Dec. 21, 2026",
  publishedAt: "2026-12-21T18:00:00Z",
});

const dvidsDoc = doc({
  id: "dvids-1",
  url: "https://www.dvidshub.net/news/123456/southcom-exercise",
  feed: "미 남부사령부(SOUTHCOM) 작전·전개 소식 (DVIDS)",
  title: "SOUTHCOM joint exercise in Caribbean",
  titleKo: "남부사령부, 카리브해 합동 훈련",
  mediaUrl: "https://www.dvidshub.net/images/2.jpg",
  mediaType: "video",
  publishedAt: "2026-12-22T06:30:00Z",
});

const modJpDoc = doc({
  id: "mod-jp-1",
  url: "https://www.mod.go.jp/j/press/news/2026/12/22.html",
  feed: "일본 방위성 보도·발표",
  issuerId: "jp",
  title: "防衛省 発表",
  titleEn: "Japan Ministry of Defense announcement",
  titleKo: "일본 방위성 발표",
  publishedAt: "2026-12-22T03:00:00Z",
});

const mndKrDoc = doc({
  id: "mnd-kr-1",
  url: "https://www.mnd.go.kr/bbs/mnd/13000005/123.do",
  feed: "대한민국 국방부 보도자료",
  issuerId: "kr",
  title: "국방부 정례브리핑",
  titleEn: "MND regular briefing",
  publishedAt: "2026-12-21T23:00:00Z",
});

const centcomStrikeDoc = doc({
  id: "centcom-strike-1",
  url: "https://www.centcom.mil/MEDIA/PRESS-RELEASES/Press-Release-View/Article/123/centcom-strike/",
  feed: "미 중부사령부(CENTCOM) 보도자료(대이란·호르무즈 작전)",
  title: "U.S. Central Command Conducts Strike Against Houthi Targets",
  titleKo: "미 중부사령부, 후티 목표물 타격",
  summary: "U.S. Central Command forces conducted a strike on Houthi targets in the Red Sea.",
  publishedAt: "2026-12-22T05:00:00Z",
});

/* 국방부 탭에 들어가면 안 되는 문서들 — 외교부·재무부·입법·국영통신·백악관 */
const nonDefenseDocs: PolledDoc[] = [
  doc({
    id: "ofac-1",
    url: "https://ofac.treasury.gov/recent-actions/20261221",
    feed: "미 재무부 해외자산통제국(OFAC) 최근 조치",
    agency: "Office of Foreign Assets Control (OFAC)",
    title: "Sanctions Designation of a Tanker Operator",
  }),
  doc({
    id: "state-1",
    url: "https://www.state.gov/briefings/1",
    feed: "미 국무부(State) 대변인 브리핑·연설",
    agency: "U.S. Department of State",
    title: "State Department briefing",
  }),
  doc({
    id: "mofa-kr-1",
    url: "https://www.mofa.go.kr/eng/brd/m_5676/list.do",
    feed: "한국 외교부 영문 보도자료",
    issuerId: "kr",
    title: "Ministry of Foreign Affairs press release",
  }),
  doc({
    id: "tass-1",
    url: "https://tass.com/rss/v2.xml",
    feed: "러시아 타스(TASS) — 국방부·외무부 발표 중계(국영 통신)",
    issuerId: "ru",
    title: "TASS report on defense ministry briefing",
  }),
  doc({
    id: "kcna-1",
    url: "http://www.kcna.kp/en/",
    feed: "조선중앙통신(KCNA) 영문 홈 — 최신 보도·성명",
    issuerId: "kp",
    title: "KCNA news",
  }),
  doc({
    id: "whitehouse-1",
    url: "https://www.whitehouse.gov/briefing-room/statements-releases/2026/12/22/statement/",
    feed: "백악관 성명·발표",
    title: "White House statement",
  }),
  doc({
    id: "fedreg-defense-industry",
    url: "https://www.federalregister.gov/api/v1/documents.json?per_page=40",
    feed: "미국 연방관보 · 방위산업 기반 관련 문서",
    title: "Defense industrial base rule",
  }),
  doc({
    id: "fr-parliament-defense",
    url: "https://www2.assemblee-nationale.fr/feeds/detail/ID_59046/(type)/instance",
    feed: "프랑스 국민의회 국방위원회 문서",
    issuerId: "fr",
    title: "Commission de la défense",
  }),
];

const defenseDocs = [dodDoc, dodContractsDoc, dvidsDoc, modJpDoc, mndKrDoc, centcomStrikeDoc];
const mixedDocs = [...nonDefenseDocs, ...defenseDocs];

const flashItem: StackItem = {
  id: "rss-hormuz",
  source: "rss",
  at: NOW - 60_000,
  title: "Iran closes Strait of Hormuz to tankers after vessel seizure",
  place: "호르무즈",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
  url: "https://www.reuters.com/world/hormuz",
  feedTopic: "defense",
};

function desk(
  props: {
    lang?: "ko" | "en";
    initialSignalCategory?: "all" | "macro" | "energy" | "trade" | "security" | "ukmto" | "defense";
    list?: StackItem[];
    defenseDocs?: readonly PolledDoc[] | null;
  } = {},
): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang: props.lang ?? "ko",
      items: props.list ?? [flashItem],
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
      initialSignalCategory: props.initialSignalCategory,
      defenseDocs: props.defenseDocs,
    }),
  );
}

/* ── 국방부 필터 ─────────────────────────────────────────────────────── */

describe("시그널 데스크 · 국방부 문서 필터", () => {
  it("미 국방부·방산 계약·DVIDS·중부사령부·일본 방위성·한국 국방부 문서를 고른다", () => {
    for (const d of defenseDocs) expect(isDefenseDeskDoc(d), `${d.id} (${d.url})`).toBe(true);
  });

  it("DSCA·주요국 국방부·나토·국방부 텔레그램 채널도 국방부 문서로 본다", () => {
    const extras = [
      doc({ id: "dsca-1", url: "https://www.dsca.mil/press-media/major-arms-sales/japan", feed: "DSCA Major Arms Sales", agency: "Defense Security Cooperation Agency", title: "Japan – Missiles" }),
      doc({ id: "mnd-tw", url: "https://www.mnd.gov.tw/en/news/PressReleaseList", feed: "대만 국방부 보도자료", issuerId: "tw", title: "MND press release" }),
      doc({ id: "jcs-kr", url: "https://www.jcs.mil.kr/jcs2/4752/subview.do", feed: "한국 합참 보도자료", issuerId: "kr", title: "합참 보도자료" }),
      doc({ id: "nato-1", url: "https://www.nato.int/cps/en/natohq/news_1.htm", feed: "나토 뉴스·보도자료(공식 목록 JSON)", issuerId: "nato", title: "NATO news" }),
      doc({ id: "mod-ru-tg", url: "https://t.me/s/mod_russia", feed: "러시아 국방부 공식 텔레그램 채널 — 성명·작전 보고·영상·사진", issuerId: "ru", title: "Минобороны сообщает" }),
      doc({ id: "mod-uk", url: "https://www.gov.uk/government/organisations/ministry-of-defence.atom", feed: "영국 국방부", issuerId: "gb", title: "UK Ministry of Defence" }),
      doc({ id: "mod-fr-rule", url: "https://www.federalregister.gov/api/v1/documents.json?per_page=40", feed: "미국 국방부 규칙·고시", issuerId: "us", title: "DoD rule" }),
    ];
    for (const d of extras) expect(isDefenseDeskDoc(d), `${d.id} (${d.url})`).toBe(true);
  });

  it("외교부·OFAC·백악관·입법·국영통신·방위산업 일반 연방관보 문서는 국방부 탭에 넣지 않는다", () => {
    for (const d of nonDefenseDocs) expect(isDefenseDeskDoc(d), `${d.id} (${d.url})`).toBe(false);
  });

  it("A4 레코드가 국방부 문서인가 — sourceId(dod·dod-contracts·dsca)와 원문 주소·하드 급보로 가른다", () => {
    const rec = (over: Partial<OfficialRecord>): OfficialRecord => ({
      id: "r1",
      docNumber: "r1",
      agency: "U.S. Department of Defense",
      source: "미 국방부",
      sourceId: "official",
      publishedAt: "2026-12-22T00:00:00Z",
      tier: 1,
      importanceTier: 1,
      title: "t",
      summary: "",
      excerpt: "",
      sourceUrl: "https://www.war.gov/1",
      countries: [],
      matchedKeywords: [],
      ...over,
    });
    expect(isDefenseRecord(rec({ sourceId: "dod" }))).toBe(true);
    expect(isDefenseRecord(rec({ sourceId: "dod-contracts", sourceUrl: "https://example.com/x" }))).toBe(true);
    expect(isDefenseRecord(rec({ sourceId: "dsca", sourceUrl: "https://example.com/x" }))).toBe(true);
    expect(isDefenseRecord(rec({ sourceUrl: "https://www.centcom.mil/1" }))).toBe(true);
    expect(isDefenseRecord(rec({ hardFlash: { kind: "military-hard", partyStatement: true, hits: ["strike"] }, sourceUrl: "https://example.com/x" }))).toBe(true);
    expect(isDefenseRecord(rec({ sourceId: "ofac", sourceUrl: "https://ofac.treasury.gov/x", agency: "OFAC", source: "OFAC" }))).toBe(false);
    expect(isDefenseRecord(rec({ sourceUrl: "https://www.state.gov/x", agency: "U.S. Department of State", source: "State" }))).toBe(false);
  });
});

/* ── 행 만들기 · 정렬 ─────────────────────────────────────────────────── */

describe("국방부 행 · 정렬 · A4 열기", () => {
  it("국방부/군 문서만 남기고 최신 발행 순으로 정렬한다(발행 시각 없는 건은 뒤로)", () => {
    const rows = buildDefenseDeskRows(
      [...mixedDocs, doc({ id: "nodate", url: "https://www.navy.mil/x", feed: "미 해군(Navy) 보도자료", title: "Navy notice", publishedAt: null })],
      "ko",
    );
    expect(rows.map((r) => r.id)).toEqual([
      "dod-1",
      "dvids-1",
      "centcom-strike-1",
      "mod-jp-1",
      "mnd-kr-1",
      "dod-contracts-1",
      "nodate",
    ]);
    expect(rows.every((r) => isDefenseDeskDoc(r.doc))).toBe(true);
    expect(rows[rows.length - 1]!.at).toBeNull();
  });

  it("제목·발행기관은 화면 언어를 따르고, 공식 사진/영상 유무를 표시한다", () => {
    const ko = buildDefenseDeskRows(defenseDocs, "ko");
    const dvids = ko.find((r) => r.id === "dvids-1")!;
    expect(dvids.title).toBe("남부사령부, 카리브해 합동 훈련");
    expect(dvids.agencyLabel).toBe("미 국방부 DVIDS(공식 배포 허브)");
    expect(dvids.media).toBe("video");
    expect(ko.find((r) => r.id === "dod-1")!.media).toBe("image");
    expect(ko.find((r) => r.id === "dod-contracts-1")!.media).toBeNull();
    expect(ko.find((r) => r.id === "mod-jp-1")!.agencyLabel).toBe("일본 방위성·통합막료감부");
    expect(ko.find((r) => r.id === "mnd-kr-1")!.agencyLabel).toBe("대한민국 국방부");

    const en = buildDefenseDeskRows(defenseDocs, "en");
    expect(en.find((r) => r.id === "dod-1")!.title).toBe("DoD statement on Red Sea operations");
    expect(en.find((r) => r.id === "mod-jp-1")!.agencyLabel).toBe("Japan Ministry of Defense / Joint Staff");
    expect(en.find((r) => r.id === "dvids-1")!.agencyLabel).toBe("DVIDS (U.S. DoD distribution hub)");
    expect(defenseMediaOf({ mediaType: "image" })).toBeNull();
    expect(defenseMediaOf({ mediaUrl: "https://x/1.jpg", mediaType: "" })).toBe("image");
  });

  it("행 클릭 → 국방부 탭 전체 레코드와 누른 자리를 A4 원문 창에 넘긴다", () => {
    const rows = buildDefenseDeskRows(defenseDocs, "ko");
    const strikeIdx = rows.findIndex((r) => r.id === "centcom-strike-1");
    const open = defenseA4OpenAt(rows, strikeIdx)!;
    expect(open.records).toHaveLength(rows.length);
    expect(open.initialIndex).toBe(strikeIdx);
    expect(open.record.sourceUrl).toBe(centcomStrikeDoc.url);
    // 군사 하드 급보는 하드 급보 머리말·작전지역 좌표까지 그대로 넘어간다(작전지역 이동 유지)
    expect(open.record.hardFlash?.kind).toBe("military-hard");
    expect(open.record.hardFlash?.operationLocation?.placeId).toBe("red sea");
    // 방산 계약 공고는 하드 급보가 아니다
    const contracts = rows.find((r) => r.id === "dod-contracts-1")!;
    expect(contracts.hardFlash).toBe(false);
    expect(contracts.record.hardFlash).toBeUndefined();

    const onOpenA4 = vi.fn();
    expect(openDefenseDeskRow(rows, 0, { onOpenA4 })).toBe(true);
    expect(onOpenA4).toHaveBeenCalledTimes(1);
    expect(onOpenA4.mock.calls[0]![0].initialIndex).toBe(0);
    // 범위 밖 자리는 열지 않는다
    expect(openDefenseDeskRow(rows, 99, { onOpenA4 })).toBe(false);
    expect(onOpenA4).toHaveBeenCalledTimes(1);
    expect(defenseA4OpenAt(rows, -1)).toBeNull();
  });
});

/* ── 탭 UI ───────────────────────────────────────────────────────────── */

describe("시그널 데스크 · 국방부 탭 UI", () => {
  it("탭 순서 — 전체 → UKMTO → 국방부 → 군사동향 → 거시·국채 → 에너지·해운 → 통상·제재 → 안보·전보", () => {
    const html = desk({ defenseDocs: mixedDocs });
    const order = [...html.matchAll(/data-desk-cat-tab="([^"]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["all", "ukmto", "defense", "mil", "macro", "energy", "trade", "security"]);
    expect(html).toMatch(/data-desk-cat-tab="defense"[^>]*data-desk-cat-count="6"|data-desk-cat-count="6"[^>]*data-desk-cat-tab="defense"/);
    expect(html).toContain(DEFENSE_DESK_GUIDE.ko);
    expect(html).toContain(">국방부<");
  });

  it("국방부 탭 — 최신순 행·발행기관 배지·UTC 시각·제목(한글)·사진/영상 표시·하드급보 표시", () => {
    const html = desk({ initialSignalCategory: "defense", defenseDocs: mixedDocs });
    expect(html).toMatch(/data-desk-cat-tab="defense"[^>]*aria-selected="true"|aria-selected="true"[^>]*data-desk-cat-tab="defense"/);
    expect(html).toContain("data-defense-desk");
    expect(html).toContain('data-defense-count="true">6<');

    // 최신순(발행 시각 desc) — dod-1(08:00) → dvids-1(06:30) → centcom(05:00) → mod-jp(03:00) → mnd-kr(23:00) → contracts
    const order = [...html.matchAll(/data-defense-row="([^"]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["dod-1", "dvids-1", "centcom-strike-1", "mod-jp-1", "mnd-kr-1", "dod-contracts-1"]);

    // 비국방 문서는 국방부 탭에 그리지 않는다
    for (const d of nonDefenseDocs) expect(html).not.toContain(`data-defense-row="${d.id}"`);

    // 발행기관 배지·UTC 시각·한글 제목·사진/영상 표시
    expect(html).toContain("미 국방부 DVIDS(공식 배포 허브)");
    expect(html).toContain("대한민국 국방부");
    expect(html).toContain("12-22 08:00 UTC");
    expect(html).toContain("국방부, 홍해 작전 관련 성명");
    expect(html).toContain("남부사령부, 카리브해 합동 훈련");
    expect(html).toContain('data-defense-media="image"');
    expect(html).toContain('data-defense-media="video"');
    expect(html).toContain("사진");
    expect(html).toContain("영상");
    // 하드 급보 머리말이 붙는 타격 발표에는 하드급보 표시, 방산 계약 공고에는 없다
    expect(html).toMatch(new RegExp(`data-defense-row="centcom-strike-1"[\\s\\S]*?data-defense-hardflash`));
    expect(html).not.toMatch(new RegExp(`data-defense-row="dod-contracts-1"[\\s\\S]*?data-defense-hardflash`));
    // 국방부 탭에서는 다른 시그널 섹션(시그널 보드 등)을 숨긴다
    expect(html).not.toContain("data-flash-signal-board");
  });

  it("국방부 탭 영문 — 탭·안내·빈 상태·행 표기가 영어다", () => {
    const html = desk({ lang: "en", initialSignalCategory: "defense", defenseDocs: defenseDocs });
    expect(html).toContain(">Defense<");
    // 마크업에서는 &가 &amp;로 이스케이프된다
    expect(html).toContain(DEFENSE_DESK_GUIDE.en.replace(/&/g, "&amp;"));
    expect(html).toContain("DoD statement on Red Sea operations");
    expect(html).toContain("HARD FLASH");
    expect(html).toContain("▶ VIDEO");
    expect(html).toContain("▣ PHOTO");
    expect(html).not.toMatch(/[가-힣]/);

    const empty = desk({ lang: "en", initialSignalCategory: "defense", defenseDocs: [] });
    expect(empty).toContain(DEFENSE_DESK_EMPTY.en);
    expect(empty).not.toContain("data-defense-row");
    expect(empty).not.toMatch(/[가-힣]/);
  });

  it("국방부 탭 데이터 0건(또는 국방부 문서 없음) — 정직한 빈 상태 문구(한/영)", () => {
    const none = desk({ initialSignalCategory: "defense", defenseDocs: [] });
    expect(none).toContain("현재 집계된 국방부·군 공식 발표가 없습니다.");
    expect(none).toContain('data-defense-count="true">0<');
    expect(none).not.toContain("data-defense-row");

    const onlyNonDefense = desk({ initialSignalCategory: "defense", defenseDocs: nonDefenseDocs });
    expect(onlyNonDefense).toContain("현재 집계된 국방부·군 공식 발표가 없습니다.");
    expect(onlyNonDefense).toContain('data-defense-count="true">0<');
    for (const d of nonDefenseDocs) expect(onlyNonDefense).not.toContain(`data-defense-row="${d.id}"`);

    const en = desk({ lang: "en", initialSignalCategory: "defense", defenseDocs: [] });
    expect(en).toContain("No defense ministry or military official releases are currently collected.");
  });

  it("다른 카테고리를 보고 있어도 국방부 탭 건수는 국방부 문서 수를 그대로 센다", () => {
    const html = desk({ initialSignalCategory: "macro", defenseDocs: mixedDocs });
    expect(html).toMatch(/data-desk-cat-tab="defense"[^>]*data-desk-cat-count="6"|data-desk-cat-count="6"[^>]*data-desk-cat-tab="defense"/);
    expect(html).toContain("data-flash-signal-board");
  });
});

/* ── A4 → 국방부 탭 비행 + 반짝임 ─────────────────────────────────────── */

type FakeEl = {
  attrs: Map<string, string>;
  style: Record<string, string>;
  textContent: string;
  removed: boolean;
  animate: ReturnType<typeof vi.fn>;
  setAttribute: (n: string, v: string) => void;
  getAttribute: (n: string) => string | null;
  getBoundingClientRect: () => DOMRect;
  remove: () => void;
};

function rect(l: number, t: number, w: number, h: number): DOMRect {
  return { left: l, top: t, width: w, height: h, right: l + w, bottom: t + h, x: l, y: t, toJSON: () => ({}) } as DOMRect;
}

function fakeEl(box: DOMRect, animateImpl?: ReturnType<typeof vi.fn>): FakeEl {
  const el: FakeEl = {
    attrs: new Map(),
    style: {},
    textContent: "",
    removed: false,
    animate: animateImpl ?? vi.fn(() => ({ addEventListener: vi.fn() })),
    setAttribute: (n, v) => void el.attrs.set(n, v),
    getAttribute: (n) => el.attrs.get(n) ?? null,
    getBoundingClientRect: () => box,
    remove: () => {
      el.removed = true;
    },
  };
  return el;
}

function setupEnv(opts: {
  reduced?: boolean;
  phone?: boolean;
  hidden?: boolean;
  modal?: FakeEl | null;
  target?: FakeEl | null;
  chip?: FakeEl;
} = {}) {
  const appended: FakeEl[] = [];
  const events: CustomEvent[] = [];
  const windowStub = {
    matchMedia: (q: string) => ({
      matches: q.includes("prefers-reduced-motion") ? Boolean(opts.reduced) : q.includes("pointer: coarse") ? Boolean(opts.phone) : false,
    }),
    getComputedStyle: () => ({ display: "block", visibility: "visible" }),
    innerWidth: 1440,
    innerHeight: 900,
    dispatchEvent: (e: Event) => {
      events.push(e as CustomEvent);
      return true;
    },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    requestAnimationFrame: (fn: () => void) => {
      fn();
      return 1;
    },
  };
  const documentStub = {
    hidden: Boolean(opts.hidden),
    querySelector: (sel: string) => {
      if (sel === "[data-official-record-a4]") return opts.modal ?? null;
      if (sel.includes("data-desk-cat-tab")) return opts.target ?? null;
      return null;
    },
    createElement: () => opts.chip ?? fakeEl(rect(0, 0, 0, 0)),
    body: { appendChild: (n: FakeEl) => void appended.push(n) },
  };
  vi.stubGlobal("window", windowStub);
  vi.stubGlobal("document", documentStub);
  return { appended, events, windowStub };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("A4 닫힘 → 국방부 탭 비행 이벤트", () => {
  it("데스크톱: A4 모달 중앙을 출발점으로 defense-doc-filed 이벤트를 보낸다", () => {
    const modal = fakeEl(rect(500, 100, 400, 560));
    const { events } = setupEnv({ modal });
    expect(emitDefenseDocFiledEvent({ docNumber: "DOD-1", sourceId: "dod" })).toBe(true);
    expect(events).toHaveLength(1);
    expect(events[0]!.type).toBe(DEFENSE_DOC_FILED_EVENT);
    expect(events[0]!.detail).toMatchObject({
      docNumber: "DOD-1",
      sourceId: "dod",
      from: { x: 700, y: 380 },
    });
  });

  it("prefers-reduced-motion: reduce — 조용히 생략(이벤트 없음)", () => {
    const { events } = setupEnv({ reduced: true, modal: fakeEl(rect(500, 100, 400, 560)) });
    expect(defenseDocFiledMotionAllowed()).toBe(false);
    expect(emitDefenseDocFiledEvent({ docNumber: "DOD-1" })).toBe(false);
    expect(events).toHaveLength(0);
  });

  it("모바일(폰) — 조용히 생략(이벤트 없음)", () => {
    const { events } = setupEnv({ phone: true, modal: fakeEl(rect(500, 100, 400, 560)) });
    expect(defenseDocFiledMotionAllowed()).toBe(false);
    expect(emitDefenseDocFiledEvent({ docNumber: "DOD-1" })).toBe(false);
    expect(events).toHaveLength(0);
  });

  it("탭이 숨겨져 있으면 생략", () => {
    const { events } = setupEnv({ hidden: true, modal: fakeEl(rect(500, 100, 400, 560)) });
    expect(emitDefenseDocFiledEvent({ docNumber: "DOD-1" })).toBe(false);
    expect(events).toHaveLength(0);
  });
});

describe("공문 배지 비행 궤적 · 착지 펄스", () => {
  it("호(arc) 궤적 — 중간점이 직선보다 위로 솟는다", () => {
    const from = { x: 700, y: 400 };
    const to = { x: 1200, y: 120 };
    const mid = defenseFlyArcPoint(from, to, 0.5);
    const straightMidY = (from.y + to.y) / 2;
    expect(mid.x).toBeCloseTo((from.x + to.x) / 2, 5);
    expect(mid.y).toBeLessThan(straightMidY);
    expect(defenseFlyArcPoint(from, to, 0)).toEqual(from);
    const end = defenseFlyArcPoint(from, to, 1);
    expect(end.x).toBeCloseTo(to.x, 5);
    expect(end.y).toBeCloseTo(to.y, 5);
  });

  it("키프레임은 transform·opacity만 — GPU 합성 전용이고 비행 시간은 0.45~0.55초", () => {
    expect(DEFENSE_FLY_MS).toBeGreaterThanOrEqual(450);
    expect(DEFENSE_FLY_MS).toBeLessThanOrEqual(550);
    const frames = defenseFlyKeyframes({ x: 700, y: 400 }, { x: 1200, y: 120 });
    expect(frames.length).toBeGreaterThanOrEqual(4);
    for (const frame of frames) {
      expect(Object.keys(frame).sort()).toEqual(["offset", "opacity", "transform"]);
      expect(frame.transform).toContain("translate3d(");
      expect(frame.opacity).toBeGreaterThanOrEqual(0);
      expect(frame.opacity).toBeLessThanOrEqual(1);
    }
    expect(frames[0]!.offset).toBe(0);
    expect(frames[frames.length - 1]!.offset).toBe(1);
    expect(frames[0]!.opacity).toBe(0);
    expect(frames[frames.length - 1]!.opacity).toBe(0);
  });

  it("데스크톱: 공문 배지를 target까지 날리고, 착지하면 배지를 지운 뒤 onLanded(탭 반짝임)를 부른다", () => {
    const anim = { listeners: {} as Record<string, Array<() => void>>, addEventListener: (n: string, fn: () => void) => void ((anim.listeners[n] ||= []).push(fn)) };
    const animateImpl = vi.fn((...args: [unknown, { duration: number }]) => {
      expect(args[1].duration).toBe(DEFENSE_FLY_MS);
      return anim;
    });
    const chip = fakeEl(rect(0, 0, 0, 0), animateImpl);
    const target = fakeEl(rect(1180, 110, 70, 24));
    const { appended } = setupEnv({ target, chip });

    const onLanded = vi.fn();
    const ok = flyDefenseDocBadge({ from: { x: 700, y: 380 }, target: target as unknown as HTMLElement, en: false, onLanded });
    expect(ok).toBe(true);
    expect(appended).toHaveLength(1);
    expect(appended[0]).toBe(chip);
    expect(chip.getAttribute("data-defense-doc-fly")).toBe("1");
    expect(chip.getAttribute("aria-hidden")).toBe("true");
    expect(chip.textContent).toBe(DEFENSE_FLY_LABEL.ko);
    expect(chip.style.position).toBe("fixed");
    expect(chip.style.pointerEvents).toBe("none");
    expect(chip.style.left).toBe("700px");
    expect(chip.style.top).toBe("380px");
    expect(animateImpl).toHaveBeenCalledTimes(1);
    expect(animateImpl.mock.calls[0]![1].duration).toBe(DEFENSE_FLY_MS);
    expect(onLanded).not.toHaveBeenCalled();

    // 착지
    anim.listeners.finish![0]!();
    expect(chip.removed).toBe(true);
    expect(onLanded).toHaveBeenCalledTimes(1);
  });

  it("영문 배지 문구는 OFFICIAL이다", () => {
    const chip = fakeEl(rect(0, 0, 0, 0));
    const target = fakeEl(rect(1180, 110, 70, 24));
    setupEnv({ target, chip });
    expect(flyDefenseDocBadge({ from: { x: 700, y: 380 }, target: target as unknown as HTMLElement, en: true })).toBe(true);
    expect(chip.textContent).toBe(DEFENSE_FLY_LABEL.en);
  });

  it("reduced-motion·모바일에서는 날리지 않고, 목적지가 없는 탭이면 false", () => {
    const target = fakeEl(rect(1180, 110, 70, 24));
    setupEnv({ target, reduced: true });
    expect(flyDefenseDocBadge({ from: { x: 700, y: 380 }, target: target as unknown as HTMLElement })).toBe(false);

    setupEnv({ target, phone: true });
    expect(flyDefenseDocBadge({ from: { x: 700, y: 380 }, target: target as unknown as HTMLElement })).toBe(false);

    const { appended } = setupEnv({ target: null });
    expect(runDefenseDocFiledMotion({ from: { x: 700, y: 380 } })).toBe(false);
    expect(appended).toHaveLength(0);
  });

  it("이벤트를 받으면 국방부 탭 버튼을 찾아 배지를 날리고 착지 시 반짝임을 켠다", () => {
    const chip = fakeEl(rect(0, 0, 0, 0));
    const target = fakeEl(rect(1180, 110, 70, 24));
    const { appended } = setupEnv({ target, chip });
    const onLanded = vi.fn();
    expect(runDefenseDocFiledMotion({ from: { x: 700, y: 380 } }, { en: false, onLanded })).toBe(true);
    expect(appended).toHaveLength(1);
    const anim = chip.animate.mock.results[0]!.value as { addEventListener: ReturnType<typeof vi.fn> };
    const finishCb = anim.addEventListener.mock.calls.find((c: unknown[]) => c[0] === "finish")![1] as () => void;
    finishCb();
    expect(chip.removed).toBe(true);
    expect(onLanded).toHaveBeenCalledTimes(1);
  });

  it("펄스 상태 토글 — 착지하면 true, DEFENSE_TAB_PULSE_MS 뒤 false(연속 착지면 시간을 다시 잰다)", () => {
    vi.useFakeTimers();
    try {
      const seen: boolean[] = [];
      const controller = pulseDefenseTabState((p) => seen.push(p), {
        setTimeout: (fn, ms) => setTimeout(fn, ms) as unknown as number,
        clearTimeout: (id) => clearTimeout(id),
      });
      controller.land();
      expect(seen).toEqual([true]);
      vi.advanceTimersByTime(DEFENSE_TAB_PULSE_MS - 10);
      expect(seen).toEqual([true]);
      // 연속 착지 — 꺼지지 않고 시간을 다시 잰다
      controller.land();
      vi.advanceTimersByTime(DEFENSE_TAB_PULSE_MS - 10);
      expect(seen).toEqual([true, true]);
      vi.advanceTimersByTime(10);
      expect(seen).toEqual([true, true, false]);
      // 취소하면 타이머를 끄고 다시 켜지 않는다
      controller.land();
      controller.cancel();
      vi.advanceTimersByTime(DEFENSE_TAB_PULSE_MS * 2);
      expect(seen).toEqual([true, true, false, true]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("반짝임 CSS — defense-tab-pulse 클래스는 3회 펄스(opacity)이고 모션 줄이기면 끈다", () => {
    const css = fs.readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");
    expect(DEFENSE_TAB_PULSE_CLASS).toBe("defense-tab-pulse");
    expect(css).toMatch(/@keyframes\s+defense-tab-pulse\s*\{/);
    const rule = new RegExp(`\\.${DEFENSE_TAB_PULSE_CLASS}\\s*\\{[^}]*\\}`).exec(css)?.[0] ?? "";
    expect(rule).toContain("animation: defense-tab-pulse");
    expect(rule).toMatch(/\b3\b/);
    expect(rule).toContain("#f59e0b");
    expect(css).toMatch(new RegExp(`@media \\(prefers-reduced-motion: reduce\\)\\s*\\{\\s*\\.${DEFENSE_TAB_PULSE_CLASS}\\s*\\{\\s*animation: none;`));
  });
});
