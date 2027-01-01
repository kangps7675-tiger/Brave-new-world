import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import { SignalDrawerSections } from "@/components/globe/desk/SignalDrawerSections";
import { FlashCardSignalHeader } from "@/components/globe/FlashCardSignalHeader";
import { FlashDeskSignalBoard } from "@/components/globe/FlashDeskSignalBoard";
import { MobileRealtimeSignalScan } from "@/components/mobile/MobileRealtimeSignalScan";
import { MobileSignalStripView } from "@/components/mobile/MobileSignalStrip";
import { MobileLiveFeed } from "@/components/MobileLiveFeed";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { NewsStreamItem } from "@/lib/news/types";
import type { SignalBaselineOk } from "@/lib/signalBaseline";
import type { MobileCapexSignal } from "@/lib/mobileApp/signalStrip";

const NOW = Date.parse("2026-12-21T00:00:00Z");
const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

const baselineOk = (multiple: number): SignalBaselineOk => ({
  status: "ok",
  multiple,
  zScore: 3.1,
  mean: 10,
  median: 10,
  stdDev: 1,
  current: 10 * multiple,
  sampleCount: 14,
  windowDays: 14,
  minSamples: 7,
  level: "extreme",
});

const hardFlash: StackItem = {
  id: "hormuz-close",
  source: "rss",
  at: NOW - 60_000,
  title: "Iran closes Strait of Hormuz to tankers after vessel seizure",
  titleEn: "Iran closes Strait of Hormuz to tankers after vessel seizure",
  place: "이란",
  lat: 26.5,
  lng: 56.2,
  sea: null,
  sourceLabel: "Reuters",
  url: "https://www.reuters.com/world/middle-east/hormuz-closure",
  detail: "Shipping halted after tanker seized.",
  feedTopic: "defense",
};

const physical: StackItem = {
  id: "sensor:thermal:1",
  source: "newfeeds",
  at: NOW - 120_000,
  title: "Thermal anomaly at refinery",
  place: "26.50, 56.20",
  lat: 26.5,
  lng: 56.2,
  sea: null,
  sourceLabel: "PHYSICAL · FIRMS",
  detail: "Thermal anomaly detected at refinery.",
  baseline: baselineOk(3.4),
};

const dullFlash: StackItem = {
  id: "dull",
  source: "rss",
  at: NOW - 30_000,
  title: "Russia and Ukraine agree to new ceasefire talks",
  place: "이스탄불",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
  url: "https://www.reuters.com/world/ceasefire-talks",
  feedTopic: "defense",
};

const marketLink = (itemId: string, marketId: string, question: string, change24h: number): NewsMarketLink => ({
  itemId,
  marketId,
  question,
  url: `https://polymarket.com/event/${marketId}`,
  probability: 0.41,
  change24h,
  topic: "conflict",
  matched: ["strait"],
  entity: "subject",
});

function renderDesk(props: Partial<Parameters<typeof LiveFlashDesk>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang: "ko",
      items: [hardFlash, physical],
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
      ...props,
    }),
  );
}

/** 2026-12-26: 시그널 보드·트리거·CRINK·1차 원문은 하단 서랍 「시그널」로 옮겼다 */
function renderSignal(props: Partial<Parameters<typeof SignalDrawerSections>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(SignalDrawerSections, {
      lang: "ko",
      items: [hardFlash, physical],
      shipIds: new Set<string>(),
      onSelect: () => undefined,
      ...props,
    }),
  );
}

function visibleText(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

describe("속보수신함 시각 서열 — 시그널 보드가 기사 목록보다 먼저", () => {
  it("위기 모드: 물리 배수·예측시장 급등락 보드가 최상단에서 트리거·1차 원문보다 먼저 선다", () => {
    const links = new Map<string, NewsMarketLink>([
      ["hormuz-close", marketLink("hormuz-close", "hormuz", "Iran closes Hormuz by Dec 31?", 0.062)],
    ]);
    const html = renderSignal({ marketLinks: links });
    expect(html).toContain('data-flash-signal-board="true"');
    expect(html).toContain('data-flash-board-mode="urgent"');
    expect(html).toContain("시그널 보드");
    expect(html).toContain("data-flash-board-physical");
    expect(html).toContain("×3.4");
    expect(html).toContain("data-flash-board-prediction");
    expect(html).toContain("+6.2%p");
    expect(html).toContain("41%");
    const boardAt = html.indexOf("data-flash-signal-board");
    expect(boardAt).toBeGreaterThan(0);
    // 일반 속보 기사 목록(「지금 가장 중요」·「속보 · 원문 피드」)은 하단 「속보 피드」로 내려갔다
    expect(html).not.toContain("data-flash-featured");
    expect(html).not.toContain("data-flash-feed-section");
    expect(html).not.toContain("속보 · 원문 피드");
    expect(html.indexOf("data-trader-triggers-strip")).toBeGreaterThan(boardAt);
    expect(html.indexOf("data-flash-inbox-primary-feed")).toBeGreaterThan(boardAt);
  });

  it("카드 맨 앞은 제목 — 배지(트리거·에너지) + 연관 참고 지표는 접힘 보조 영역에 둔다", () => {
    const links = new Map<string, NewsMarketLink>([
      ["hormuz-close", marketLink("hormuz-close", "hormuz", "Iran closes Hormuz by Dec 31?", 0.062)],
    ]);
    const html = renderDesk({ marketLinks: links });
    expect(html).toContain("data-flash-signal-header");
    expect(html).toContain("data-flash-ref-indicators");
    expect(html).toContain('data-flash-ref-symbol="CL=F"');
    expect(html).toContain('data-flash-ref-symbol="BZ=F"');
    expect(html).toContain("data-trader-trigger-badge");
    expect(html).toContain("data-flash-energy-badge");
    // 2026-12-30 가독성 정리 — 제목이 먼저 눈에 닿고, 배지·지표는 「요약 보기」로 펼치는 보조 영역에 선다
    const headerAt = html.indexOf("data-flash-signal-header");
    const titleAt = html.indexOf("Iran closes Strait of Hormuz");
    expect(titleAt).toBeGreaterThan(0);
    expect(headerAt).toBeGreaterThan(titleAt);
    // 접힘 기본값 — 보조 영역은 hidden으로 감추고 「요약 보기 ▾」로 연다
    expect(html).toMatch(/class="[^"]*\bhidden\b[^"]*" data-flash-card-detail="true"/);
    expect(html).toContain('data-flash-card-expand="true"');
    expect(html).toContain("요약 보기 ▾");
    // 투자 권유 표현 0건
    expect(visibleText(html)).not.toMatch(/매수|매도|추천주|유망주|수혜주|목표주가/);
  });

  it("우측 속보 창은 속보 카드 목록이 본문이다 — 카드와 「요약 보기」를 그리고, 시그널 보드는 그리지 않는다", () => {
    const html = renderDesk();
    expect(html).toContain("data-flash-card");
    expect(html).toContain("data-flash-card-expand");
    expect(html).toContain("요약 보기 ▾");
    expect(html).not.toContain("data-flash-signal-board");
    expect(html).not.toContain("data-flash-inbox-primary-feed");
  });

  it("위기 모드에서도 시그널 서랍의 시그널 보드 아래에 1차 원문·검증 보도·연관 심볼 섹션이 붙는다", () => {
    const html = renderSignal();
    expect(html).toContain("data-flash-inbox-primary-feed");
    expect(html).toContain("1차 원문 · 검증 보도 · 연관 심볼");
    expect(html.indexOf("data-flash-inbox-primary-feed")).toBeGreaterThan(html.indexOf("data-flash-signal-board"));
  });

  it("평시 모드: 확실한 급보가 없으면 「평시 레이더」(D-Day + 미세 변동 TOP 3)와 1차 OSINT 브리프가 선다", () => {
    const links = new Map<string, NewsMarketLink>([
      ["x", marketLink("x", "small", "Small move market?", 0.022)],
    ]);
    const html = renderSignal({ items: [dullFlash], marketLinks: links });
    expect(html).toContain('data-flash-board-mode="peacetime"');
    expect(html).toContain("평시 레이더");
    expect(html).toContain("data-flash-board-dday");
    expect(html).toContain("data-flash-dday-label");
    expect(html).toContain("다가오는 하드 카탈리스트");
    expect(html).toContain("오늘의 미세 변동 TOP 3");
    expect(html).toContain("data-flash-micromove");
    expect(html).toContain("+2.2%p");
    expect(html).toContain("data-flash-peacetime-osint");
    expect(html).toContain("PRIMARY RECORD");
    // 무딘 회담 기사는 속보수신함에서 빠졌다
    expect(html).not.toContain("Russia and Ukraine agree to new ceasefire talks");
    expect(visibleText(html)).not.toMatch(/매수|매도|추천주|유망주|수혜주|목표주가/);
  });

  it("급보가 있고 시장 연결이 없어도 위기 모드 — 트리거·물리 신호를 최상단에", () => {
    const html = renderSignal();
    expect(html).toContain('data-flash-board-mode="urgent"');
    expect(html).toContain("트리거");
    expect(html).toContain("data-flash-board-physical");
  });
});

describe("FlashDeskSignalBoard — 평시 1차 OSINT 브리프(PRIMARY RECORD)", () => {
  const records: OfficialRecord[] = [
    {
      id: "dsca:1",
      docNumber: "26-01",
      agency: "Defense Security Cooperation Agency",
      source: "US Arms Sales Notices",
      sourceId: "dsca",
      publishedAt: "2026-12-20T05:00:00.000Z",
      tier: 1,
      importanceTier: 1,
      title: "Japan – Standard Missile 3 Block IIA",
      summary: "The State Department approved a possible FMS to Japan.",
      excerpt: "",
      sourceUrl: "https://www.dsca.mil/press-media/major-arms-sales/japan-sm-3",
      countries: ["JP"],
      matchedKeywords: [],
    },
    {
      id: "fr:bis",
      docNumber: "2026-999",
      agency: "Industry and Security Bureau",
      source: "Federal Register",
      sourceId: "federal-register",
      publishedAt: "2026-12-20T02:00:00.000Z",
      tier: 1,
      importanceTier: 1,
      title: "Export Administration Regulations: Entity List additions",
      summary: "BIS adds entities to the Entity List.",
      excerpt: "",
      sourceUrl: "https://www.federalregister.gov/documents/2026/12/20/2026-999",
      countries: ["CN"],
      matchedKeywords: ["export control"],
      bisExportControl: { matched: true } as never,
    },
  ];

  it("1차 공식 원문만 최신순 — PRIMARY RECORD 배지·기관·한 줄 요약·원문 열기, 생 URL 없음", () => {
    const html = renderToStaticMarkup(
      createElement(FlashDeskSignalBoard, {
        en: false,
        lang: "ko",
        now: NOW,
        items: [],
        links: null,
        triggerCount: 0,
        greyzoneCount: 0,
        officialRecords: records,
      }),
    );
    expect(html).toContain("data-flash-peacetime-osint");
    expect(html).toContain("평시 1차 OSINT 브리프");
    expect(html).toContain("data-flash-osint-primary-record");
    expect(html).toContain("PRIMARY RECORD");
    expect(html).toContain("Defense Security Cooperation Agency");
    expect(html).toContain("Japan – Standard Missile 3 Block IIA");
    expect(html).toContain("data-flash-osint-bis");
    expect(html).toContain("원문 열기 ↗");
    expect(html).toContain('href="https://www.dsca.mil/press-media/major-arms-sales/japan-sm-3"');
    expect(visibleText(html)).not.toContain("https://");
  });

  it("6대 축 컴팩트 칩 필터 + 기관 배지 + 연관 참고 심볼 + 검증 보도 배지", () => {
    const rows = [
      {
        id: "doc:fed",
        agency: "Federal Reserve",
        source: "Federal Reserve",
        title: "FOMC statement — target range cut 25bp",
        summary: "Rate decision",
        url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261220a.htm",
        at: NOW,
        kind: "official-doc" as const,
        axis: "macro" as const,
        symbols: ["TLT", "DX-Y.NYB", "^VIX", "GC=F"],
        badge: "primary" as const,
      },
      {
        id: "news:fed1",
        agency: "Reuters",
        source: "Reuters",
        title: "Fed cuts rates by 50 basis points in emergency move",
        summary: "The Federal Reserve cut rates.",
        url: "https://www.reuters.com/markets/fed",
        at: NOW - 60_000,
        kind: "verified-news" as const,
        axis: "macro" as const,
        symbols: ["TLT", "DX-Y.NYB", "^VIX", "GC=F"],
        badge: "verified" as const,
      },
    ];
    const html = renderToStaticMarkup(
      createElement(FlashDeskSignalBoard, {
        en: false,
        lang: "ko",
        now: NOW,
        items: [],
        links: null,
        triggerCount: 0,
        greyzoneCount: 0,
        primaryRows: rows,
      }),
    );
    for (const id of ["all", "macro", "energy", "trade", "security"]) {
      expect(html).toContain(`data-flash-primary-chip="${id}"`);
    }
    for (const label of ["전체", "거시/국채", "에너지/운하", "통상/제재", "안보/공시"]) {
      expect(html).toContain(label);
    }
    expect(html).toContain('data-flash-osint-badge="primary"');
    expect(html).toContain('data-flash-osint-badge="verified"');
    expect(html).toContain("검증 보도");
    expect(html).toContain("Federal Reserve");
    expect(html).toContain('data-flash-osint-symbol="TLT"');
    expect(html).toContain("원문 열기 ↗");
    expect(visibleText(html)).not.toContain("https://");
  });

  it("보유 원문이 없으면 지어내지 않고 미확인으로 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(FlashDeskSignalBoard, {
        en: false,
        lang: "ko",
        now: NOW,
        items: [],
        links: null,
        triggerCount: 0,
        greyzoneCount: 0,
        officialRecords: [],
      }),
    );
    expect(html).toContain("data-flash-osint-empty");
    expect(html).toContain("보유한 1차 공식 원문 없음 — 미확인");
  });
});

describe("FlashCardSignalHeader — 실제 등락률", () => {
  it("받아 둔 시세가 있으면 심볼 옆에 등락률을, 없으면 심볼만 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(FlashCardSignalHeader, {
        en: false,
        energy: true,
        symbols: ["CL=F", "^VIX", "TTF"],
        changes: new Map<string, number | null>([
          ["CL=F", 2.43],
          ["^VIX", -4.1],
        ]),
      }),
    );
    expect(html).toContain('data-flash-ref-symbol="CL=F"');
    expect(html).toContain('data-flash-ref-change="+2.4%"');
    expect(html).toContain('data-flash-ref-change="-4.1%"');
    expect(html).toContain('data-flash-ref-symbol="TTF"');
    expect(html.match(/data-flash-ref-change=/g)?.length).toBe(2);
    expect(html).toContain("투자 권유 아님");
  });
});

describe("모바일 — 기사 피드보다 시그널·배수 먼저", () => {
  it("폰 물리 배수(×N.N)는 「실시간 시그널 스캔」 한 자리에만 찍힌다 — 핵심 신호 줄에서 중복을 걷어냈다", () => {
    // 2026-12-21: 실시간 시그널 스캔이 물리 배수의 단일 자리다. 핵심 신호 줄은 같은 배수를 다시 그리지 않는다.
    const signalHtml = renderToStaticMarkup(
      createElement(MobileSignalStripView, {
        en: false,
        tier1: [],
        gas: { kind: "error" },
        power: { kind: "error" },
        bgp: { kind: "error" },
        capex: [] as MobileCapexSignal[],
        onOpenA4: () => undefined,
        onOpenSheet: () => undefined,
        onOpenCase: () => undefined,
      }),
    );
    expect(signalHtml).not.toContain('data-mobile-signal="physical"');

    const items = [
      {
        id: "sensor:1",
        source: "rss",
        at: NOW,
        title: "Thermal anomaly at refinery",
        place: "Abadan",
        lat: 30.3,
        lng: 48.3,
        sea: null,
        baseline: {
          status: "ok",
          multiple: 3.4,
          zScore: 2.1,
          mean: 10,
          median: 10,
          stdDev: 2,
          current: 34,
          sampleCount: 40,
          windowDays: 14,
          minSamples: 10,
          level: "strong",
        },
      },
    ] as unknown as import("@/lib/incidentStack/build").StackItem[];
    const scanHtml = renderToStaticMarkup(
      createElement(MobileRealtimeSignalScan, { en: false, items, newsPool: [], onOpenCase: () => undefined, now: NOW }),
    );
    expect(scanHtml).toContain('data-mobile-realtime-signal="physical"');
    expect(scanHtml).toContain("×3.4");

    const emptyScan = renderToStaticMarkup(
      createElement(MobileRealtimeSignalScan, { en: false, items: [], newsPool: [], onOpenCase: () => undefined, now: NOW }),
    );
    expect(emptyScan).not.toContain('data-mobile-realtime-signal="physical"');
  });

  it("폰 속보 피드는 시그널 스캔 블록을 실시간 속보 배너보다 먼저 보여 준다", () => {
    const newsPool: NewsStreamItem[] = [
      {
        id: "maersk",
        title: "Maersk halts all Red Sea transits after vessel seizure",
        link: "https://www.reuters.com/world/maersk-red-sea",
        source: "Reuters",
        publisher: "Reuters",
        pubDate: new Date(Date.now() - 60_000).toISOString(),
        theater: "middle-east",
        trustTier: 1,
        outletVetted: true,
      } as NewsStreamItem,
    ];
    const html = renderToStaticMarkup(
      createElement(MobileLiveFeed, {
        lang: "ko",
        items: [physical],
        shipIds: new Set<string>(),
        newsPool,
        newsRefs: [],
      }),
    );
    expect(html).toContain("data-mobile-feed-signal-scan");
    expect(html).toContain('data-mobile-feed-signal="physical"');
    expect(html).toContain("×3.4");
    expect(html).toContain('data-mobile-feed-signal="trigger"');
    expect(html.indexOf("data-mobile-feed-signal-scan")).toBeLessThan(html.indexOf("실시간 속보"));
  });
});

describe("하단 「속보 피드」 — 정지 1줄 바 + 안읽음 배지 + 펼친 스캔 목록", () => {
  it("하단 접힌 바는 「시그널 · 원문」 손잡이 하나이고, 시그널 요약은 하단 시그널 서랍이 맡는다", () => {
    const src = read("../BottomIntelStack.tsx");
    // 2026-12-26: 우측이 속보 창으로 돌아가며 1줄 헤드라인 바는 「시그널 · 원문」 열기 손잡이로 바뀌었다
    expect(src).toContain("data-intel-drawer-handle");
    expect(src).toContain("INTEL_DRAWER_TITLE");
    expect(src).toContain("data-breaking-feed-unread");
    expect(src).toContain("data-breaking-feed-list");
    expect(src).toContain("grid-cols-[3.1rem_4.4rem_minmax(0,1fr)]");
    expect(src).not.toContain("data-intel-signal-summary");
    expect(src).not.toContain("marquee");
    expect(src).not.toContain("data-breaking-feed-bar");
    // 신호 요약 스트립은 하단 시그널 서랍(SignalDrawerSections)이 맡는다
    expect(read("./desk/SignalDrawerSections.tsx")).toContain("TraderTriggersStrip");
    expect(read("./desk/SignalDrawerSections.tsx")).toContain("CrinkInboxSection");
    expect(read("./LiveFlashDesk.tsx")).not.toContain("TraderTriggersStrip");
  });
});
