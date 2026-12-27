import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CrinkWatchWindow } from "./CrinkWatchWindow";
import { CrinkInboxSection } from "./CrinkInboxSection";
import { buildCrinkInboxRows, countInboxRowsByTag } from "@/lib/crinkWatch";
import type { NewsStreamItem } from "@/lib/news/types";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const noop = () => {};
const NOW = Date.parse("2026-12-20T01:00:00+09:00");

const news: NewsStreamItem[] = [
  {
    id: "n1",
    title: "Natanz enrichment site struck, Iran says",
    titleKo: "이란 \"나탄즈 농축시설 피격\"",
    link: "https://example.org/n1",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-19T20:00:00Z",
    theater: "middle-east",
    trustTier: 1,
  },
  {
    id: "n2",
    title: "China and Russia hold joint naval patrol",
    titleKo: "중러 합동 해상 순찰",
    link: "https://example.org/n2",
    source: "Test Wire",
    publisher: "Test Wire",
    pubDate: "2026-12-19T18:00:00Z",
    theater: "global",
    trustTier: 1,
  },
];

const quakes: UsgsQuakeRow[] = [
  {
    id: "q1",
    mag: 3.1,
    depthKm: 2.2,
    at: NOW - 3_600_000,
    lat: 39.81,
    lng: 125.75,
    place: "Yongbyon area",
    url: "https://earthquake.usgs.gov/quake/q1",
    type: "earthquake",
    title: "M 3.1 - Yongbyon",
  },
];

describe("CrinkWatchWindow — 상황실 큰 창", () => {
  it("제목은 상황실, 부제에 4국(CRINK)·외교 협상·핵·사보타주를 단다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: true, onClose: noop, lang: "ko", news, quakes, now: NOW }),
    );
    expect(html).toContain("data-crink-watch");
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("z-[800]");
    expect(html).toContain("상황실");
    expect(html).toContain("중국·러시아·이란·북한(CRINK) · 외교 협상 · 핵 · 사보타주");
    expect(html).toContain("data-crink-close");

    // 탭 7개 — 4국 요약, 4국, 외교, 핵
    for (const tab of ["summary", "kp", "cn", "ru", "ir", "diplomacy", "nuclear"]) {
      expect(html, tab).toContain(`data-crink-tab="${tab}"`);
    }
  });

  it("첫 화면은 Hero 카드 1장 + 2×2 4국 펄스 보드다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: true, onClose: noop, lang: "ko", news, quakes, now: NOW }),
    );
    expect(html).toContain("data-crink-hero=");
    for (const c of ["kp", "cn", "ru", "ir"]) {
      expect(html, c).toContain(`data-crink-pulse="${c}"`);
    }
    // 영변은 천층 지진으로 경보
    expect(html).toContain('data-crink-card-status="alert"');
    // 사진 위 좌표 텔레메트리
    expect(html).toContain("data-crink-telemetry-coord");
    expect(html).toContain("39.80°N 125.75°E");
    // 연관 자산 칩
    expect(html).toContain("data-crink-asset-chip");
  });

  it("영문 제목과 부제도 Situation Room으로 나온다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: true, onClose: noop, lang: "en", news: null, quakes: null, now: NOW }),
    );
    expect(html).toContain("Situation Room");
    expect(html).toContain("China, Russia, Iran, North Korea (CRINK) · diplomacy · nuclear · sabotage");
    expect(html).toContain("No sensor or report hit yet");
  });

  it("자료가 없으면 미확인 배지로 서고, 창을 닫으면 렌더하지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: true, onClose: noop, lang: "ko", news: null, quakes: null, now: NOW }),
    );
    expect(html).toContain('data-crink-status="unknown"');
    expect(html).toContain("미확인");
    const closed = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: false, onClose: noop, lang: "ko", news, quakes, now: NOW }),
    );
    expect(closed).toBe("");
  });

  it("창 소스: Esc(useDialog)·포털·상세 집중 뷰가 들어 있고, 사안 심층 열기 버튼은 없다 (2026-12-27 제거)", () => {
    const src = read("./CrinkWatchWindow.tsx");
    expect(src).toContain("useDialog");
    expect(src).toContain("createPortal");
    expect(src).toContain("data-crink-detail=");
    expect(src).toContain("확인된 사실");
    expect(src).toContain("미확인 경계");
    expect(src).toContain("관련 보도 타임라인");
    expect(src).toContain("1차 원문 근거");
    expect(src).not.toContain("심층 보고서로 분석");
    expect(src).not.toContain("onOpenDeepReport");
    expect(src).toContain("지구본에 사거리 띄우기");
    expect(src).toContain("지구본에서 보기");
    expect(src).toContain("Wikimedia Commons");
    // 외교 탭은 3축으로 묶는다
    expect(src).toContain("CRINK_DIPLOMACY_AXES");
    expect(src).toContain("data-crink-diplomacy-axis");
    expect(src).toContain("data-crink-diplomacy-side");
  });
});

describe("CrinkInboxSection — 속보수신함 CRINK 필터 칩", () => {
  const rows = buildCrinkInboxRows({ news, items: [], limit: 20 });
  const counts = countInboxRowsByTag(rows);

  it("중·러·이·북 · 사이버 · 외교 · 핵/사보타주 칩을 숫자와 함께 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkInboxSection, { rows, counts, tag: null, onTagChange: noop, en: false, onSelectItem: noop }),
    );
    expect(html).toContain("data-crink-inbox-filter");
    for (const id of ["crink", "cyber", "diplomacy", "nuclear-sabotage"]) {
      expect(html).toContain(`data-crink-inbox-chip="${id}"`);
    }
    expect(html).toContain("중·러·이·북");
    expect(html).toContain("사이버");
    expect(html).toContain("외교");
    expect(html).toContain("핵/사보타주");
  });

  it("칩을 켜면 걸러진 줄과 1차 근거(원문) 링크가 나온다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkInboxSection, {
        rows,
        counts,
        tag: "crink",
        onTagChange: noop,
        en: false,
        onSelectItem: noop,
      }),
    );
    expect(html).toContain('data-crink-inbox-rows="crink"');
    expect(html).toContain("data-crink-inbox-row=");
    expect(html).toContain("data-crink-inbox-source");
    expect(html).toContain("원문");
    expect(html).toContain("이란");
  });

  it("불러오는 코드가 수신함·독·메뉴·폰 더보기에 모두 연결됐다", () => {
    // 2026-12-26: CRINK 필터 칩은 우측 속보 창에서 하단 시그널 서랍으로 옮겼다
    const liveDesk = read("./desk/SignalDrawerSections.tsx");
    expect(liveDesk).toContain("CrinkInboxSection");
    expect(liveDesk).toContain("buildCrinkInboxRows");
    const chrome = read("./DashboardTopChrome.tsx");
    expect(chrome).toContain('id: "dock-crink-watch"');
    expect(chrome).toContain('label: en ? "Situation" : "상황실"');
    expect(chrome).toContain('id="crink-watch-open"');
    expect(chrome).toContain('en ? "Situation Room" : "상황실"');
    const mobile = read("../mobile/MobileMoreTab.tsx");
    expect(mobile).toContain('en ? "Situation Room" : "상황실"');
    expect(mobile).toContain("중국·러시아·이란·북한(CRINK) · 외교 협상 · 핵 · 사보타주");
  });
});

describe("CrinkWatchWindow — 🎬 영상 연동 (2026-12-20)", () => {
  it("헤더 영상 필터와 요약 영상 줄에 공식・퍼블릭 도메인 영상이 뜬다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: true, onClose: noop, lang: "ko", news, quakes, now: NOW }),
    );
    expect(html).toContain("data-crink-video-filter");
    expect(html).toContain("🎬 영상");
    expect(html).toContain("data-crink-videos");
    expect(html).toContain("영상 · 공식 기관 · 퍼블릭 도메인 클립");
    expect(html).toContain('data-video-card="clip-ir-hormuz-niovi"');
    expect(html).toContain('data-video-card="clip-kp-icbm-bombers"');
    expect(html).toContain('data-video-card="yt-un-iran-nuclear-bombing"');
    expect(html).toContain("https://i.ytimg.com/vi/-ps3Eg8qIWE/hqdefault.jpg");
    expect(html).toContain("preload=none");
  });

  it("영문 화면에서도 영상 라벨이 나온다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: true, onClose: noop, lang: "en", news: null, quakes: null, now: NOW }),
    );
    expect(html).toContain("🎬 Video");
    expect(html).toContain("Video · official agencies &amp; public-domain clips");
    expect(html).toContain("data-crink-video-filter");
  });

  it("요약 탭 맨 앞이 이슈 동향집(2026-12 기준)이고 카드마다 기준 배지·실시간 매칭 칩이 붙는다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: true, onClose: noop, lang: "ko", news, quakes, now: NOW }),
    );
    expect(html).toContain('data-crink-digest="summary"');
    expect(html).toContain("이슈 동향집 · 2026-12 기준");
    expect(html).toContain("미 정보공동체 공개 위협평가");
    expect(html).toContain("CRINK 연계 고리");
    for (const c of ["kp", "cn", "ru", "ir"]) {
      expect(html, c).toContain(`data-crink-digest-country="${c}"`);
      expect(html, c).toContain(`${c === "kp" ? "북한" : c === "cn" ? "중국" : c === "ru" ? "러시아" : "이란"} 최신 동향집`);
    }
    // 카드 배지: 최신 동향 · 2026-12 기준 / 실시간 매칭 칩
    expect(html).toContain("최신 동향 · 2026-12 기준");
    expect(html).toContain("data-crink-baseline=\"2026-12\"");
    expect(html).toContain("data-crink-live-chip");
    // Hero 타임라인과 무기·확산 고리, 잠재 화약고, 전쟁 징후 감시
    expect(html).toContain("data-crink-hero-timeline");
    expect(html).toContain("data-crink-arms-lane=\"arms-kp-ru\"");
    expect(html).toContain("CRINK 병력·무기·기술 거래 · 확산 고리");
    expect(html).toContain("data-crink-flashpoint=\"fp-moldova\"");
    expect(html).toContain("data-crink-flashpoint=\"fp-cuba-caribbean\"");
    expect(html).toContain("CRINK 연계 고리");
    expect(html).toContain("쿠바·카리브해(관타나모·플로리다 해협)");
    expect(html).toContain("data-crink-flashpoint=\"fp-red-sea-bab-el-mandeb\"");
    expect(html).toContain("data-crink-ops-globe=\"ops-taiwan\"");
    expect(html).toContain("전쟁 징후·군사 움직임 감시");
  });

  it("소스: 나라 탭 최상단 동향집·상세 심층 리포트·첩보전 연결·고위급 사진·지구본 레이어 연결이 들어 있다", () => {
    const src = read("./CrinkWatchWindow.tsx");
    expect(src).toContain("data-crink-digest={country}");
    expect(src).toContain("data-crink-background={country}");
    expect(src).toContain("data-crink-digest=\"diplomacy\"");
    expect(src).toContain("data-crink-digest=\"nuclear\"");
    expect(src).toContain("관련 심층 기사 · 리포트");
    expect(src).toContain("data-crink-deep-read");
    expect(src).toContain("data-crink-espionage-link");
    expect(src).toContain("openEspionage({ cardId })");
    expect(src).toContain("data-crink-leader-photo");
    expect(src).toContain("requestGlobeLayers");
    expect(src).toContain("sortCrinkCardViews");
    expect(src).toContain("<FlashpointsBlock");
    expect(src).toContain("<OpsWatchBlock");
    expect(src).toContain("<ArmsLanesBlock");
  });

  it("유럽 정치 격동·각자도생 다이제스트와 격동→정책 전환→자산 3단 연결고리를 그린다", () => {
    const src = read("./CrinkWatchWindow.tsx");
    expect(src).toContain("data-crink-europe-digest");
    expect(src).toContain("data-crink-europe-digest-item=");
    expect(src).toContain("data-crink-europe-step=");
    expect(src).toContain("data-crink-europe-chain-panel=");
    expect(src).toContain("data-crink-europe-chain-hint=");
    expect(src).toContain("유럽 정치 격동 · 각자도생 최신 동향 · 2026-12 기준");
    expect(src).toContain("정치 격동 → 정책 전환 가능성 → 연관 자산");
    expect(src).toContain("정책 전환 가능성(단정 아님)");
    expect(src).toContain("europeTurmoilViews");
    // 요약 첫 화면에서도 유럽 격동 최신 동향이 보인다
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, { open: true, onClose: noop, lang: "ko", news, quakes, now: NOW }),
    );
    expect(html).toContain('data-crink-europe-digest="summary"');
    expect(html).toContain("유럽 정치 격동 · 각자도생 최신 동향");
    expect(html).toContain("data-crink-europe-digest-item=\"eu-fr-rn-budget\"");
    expect(html).toContain("최신 동향 · 2026-12 기준");
    expect(html).toContain("data-crink-europe-open");
  });

  it("소스: 카드・상세 영상 단추・「영상만」 필터・VideoPreviewModal 이 연결된다", () => {
    const src = read("./CrinkWatchWindow.tsx");
    expect(src).toContain("import { VideoCountBadge, VideoPreviewModal, VideoThumb }");
    expect(src).toContain("data-crink-video={card.id}");
    expect(src).toContain("data-crink-video-filter");
    expect(src).toContain("onPlayVideo={setVideo}");
    expect(src).toContain("<VideoPreviewModal video={video}");
    expect(src).toContain("intelVideosForSituationCard");
    expect(src).toContain("situationRoomVideos");
    expect(src).not.toContain("autoPlay");
  });
});
