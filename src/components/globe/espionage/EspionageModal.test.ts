import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EspionageAgencyDetail, EspionageCardDetail, EspionageModal } from "./EspionageModal";
import { findEspionageAgency, findEspionageCard } from "@/data/espionageBlocs";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const noop = () => {};

/**
 * 「첩보전」 3대 진영 창 (2026-12-20).
 *
 *  ① 거의 전체 화면으로 열리고 ⛶ 전체화면 토글·Esc 닫기(useDialog)가 있다
 *  ② 위쪽 진영 스위치(전체·서방·중립지대·반서방)와 한 줄 필터 칩 5개가 선다
 *  ③ 전체 보기에서 진영 3레인이 세로로 서고, 레인마다 상위 4장 + 더 보기로 접힌다
 *  ④ 카드 상세는 사진·확인된 사실·미확인 경계·1차 근거·지구본 이동을 크게 펼친다
 */
describe("EspionageModal — SSR 렌더", () => {
  it("전체 보기에서 3대 진영 레인이 서고 레인당 4장과 더 보기가 보인다", () => {
    const html = renderToStaticMarkup(
      createElement(EspionageModal, { open: true, onClose: noop, lang: "ko", onFlyTo: noop }),
    );

    expect(html).toContain("data-espionage-backdrop");
    expect(html).toContain("data-espionage-modal");
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("z-[800]");
    expect(html).toContain("data-espionage-close");
    expect(html).toContain("data-espionage-fullscreen-toggle");
    expect(html).toContain("⛶ 전체화면");
    expect(html).toContain("ESC · 닫기");
    expect(html).toContain("data-espionage-fullscreen-state=\"off\"");

    // 제목과 기준일
    expect(html).toContain("ESPIONAGE · THREE BLOCS · AS OF 2026-12-20");
    expect(html).toContain("첩보전");

    // 진영 스위치 — 전체 · 서방 · 중립지대 · 반서방
    expect(html).toContain("data-espionage-bloc=\"all\"");
    expect(html).toContain("data-espionage-bloc=\"west\"");
    expect(html).toContain("data-espionage-bloc=\"neutral\"");
    expect(html).toContain("data-espionage-bloc=\"antiwest\"");
    expect(html).toContain("전체 19");
    expect(html).toContain("서방 6");
    expect(html).toContain("중립지대 7");
    expect(html).toContain("반서방 6");

    // 한 줄 필터 칩 5개
    expect(html).toContain("data-espionage-filter=\"all\"");
    expect(html).toContain("data-espionage-filter=\"counterintel\"");
    expect(html).toContain("data-espionage-filter=\"cyber\"");
    expect(html).toContain("data-espionage-filter=\"mediation\"");
    expect(html).toContain("data-espionage-filter=\"verify\"");
    expect(html).toContain("방첩/적발");
    expect(html).toContain("막후 중재");

    // 3대 진영 세로 레인
    expect(html).toContain("data-espionage-lane=\"west\"");
    expect(html).toContain("data-espionage-lane=\"neutral\"");
    expect(html).toContain("data-espionage-lane=\"antiwest\"");
    expect(html).toContain("서방 정보기관");
    expect(html).toContain("중립지대 정보기관");
    expect(html).toContain("반서방 정보기관");

    // 레인당 상위 4장만 기본 노출, 나머지는 더 보기
    for (const shown of [
      "us-navy-mss",
      "uk-iran-proxy",
      "de-hanning",
      "fr-delair-spy",
      "uae-swap",
      "qatar-gaza",
      "turkey-istanbul",
      "turkey-mit-ring",
      "ru-gru-leipzig",
      "ru-trio",
      "cn-mss-isf",
      "kp-rgb-it",
    ]) {
      expect(html, shown).toContain(`data-espionage-card="${shown}"`);
    }
    for (const hidden of [
      "west-covert-networks",
      "west-chiefs-open",
      "vienna-iaea",
      "india-raw",
      "singapore-sid",
      "ir-mois-vacant",
      "ai-cyber-ops",
    ]) {
      expect(html, hidden).not.toContain(`data-espionage-card="${hidden}"`);
    }
    expect(html).toContain("data-espionage-more=\"west\"");
    expect(html).toContain("더 보기 (2장)");
    expect(html).toContain("더 보기 (3장)");
    expect(html).toContain("data-espionage-more=\"antiwest\"");

    // 기관 명부 칩 — 수장 이름과 「미확인」
    expect(html).toContain("data-espionage-agency-chip=\"cia\"");
    expect(html).toContain("John L. Ratcliffe");
    expect(html).toContain("data-espionage-agency-chip=\"sid\"");
    expect(html).toContain("미확인");
    expect(html).toContain("강금실");

    // 검증된 사진
    expect(html).toContain("https://upload.wikimedia.org/wikipedia/commons/9/96/View_of_Thames_House_from_Millbank.jpg");
    expect(html).toContain("data-espionage-photo");
  });

  it("영어 화면에서는 영어 문구로 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(EspionageModal, { open: true, onClose: noop, lang: "en" }),
    );
    expect(html).toContain("Espionage");
    expect(html).toContain("Western services");
    expect(html).toContain("Swing &amp; mediator services");
    expect(html).toContain("Adversary services");
    expect(html).toContain("Counterintelligence");
    expect(html).toContain("Unconfirmed");
    expect(html).toContain("⛶ Full screen");
  });

  it("닫혀 있으면 아무것도 그리지 않는다", () => {
    expect(
      renderToStaticMarkup(createElement(EspionageModal, { open: false, onClose: noop, lang: "ko" })),
    ).toBe("");
  });
});

describe("EspionageCardDetail — 카드가 크게 펼쳐진다", () => {
  it("UAE 중재 카드: 큰 사진·확인된 사실·미확인 경계·1차 근거·지구본 이동", () => {
    const card = findEspionageCard("uae-swap")!;
    const html = renderToStaticMarkup(
      createElement(EspionageCardDetail, {
        card,
        en: false,
        onBack: noop,
        onOpenAgency: noop,
        onOpenCard: noop,
        onFlyTo: noop,
        onClose: noop,
      }),
    );
    expect(html).toContain("data-espionage-detail=\"uae-swap\"");
    expect(html).toContain("data-espionage-back");
    expect(html).toContain("확인된 사실");
    expect(html).toContain("미확인 · 경계");
    expect(html).toContain("data-espionage-verified");
    expect(html).toContain("data-espionage-unverified");
    expect(html).toContain("공개 1차 근거");
    expect(html).toContain("https://www.mofa.gov.ae/en/mediahub/news/2026/12/16/uae-russia");
    expect(html).toContain("1,004명");
    expect(html).toContain("1만 541명");
    expect(html).toContain("data-espionage-globe=\"uae-swap\"");
    expect(html).toContain("data-espionage-flyto");
    expect(html).toContain("지구본에서 이 위치 보기");
    expect(html).toContain("24.454, 54.377");
    expect(html).toContain("CC BY 2.0");
    expect(html).toContain("Wikimedia Commons");
    expect(html).toContain("data-espionage-open-agency=\"uae\"");
    // 외부 링크는 새 창 + noopener
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
  });

  it("영어 상세 문구", () => {
    const card = findEspionageCard("de-hanning")!;
    const html = renderToStaticMarkup(
      createElement(EspionageCardDetail, {
        card,
        en: true,
        onBack: noop,
        onOpenAgency: noop,
        onOpenCard: noop,
        onClose: noop,
      }),
    );
    expect(html).toContain("CONFIRMED · ON THE RECORD");
    expect(html).toContain("UNCONFIRMED · BOUNDARY");
    expect(html).toContain("PRIMARY SOURCES");
    expect(html).toContain("Back to cards");
    expect(html).toContain("https://www.generalbundesanwalt.de/SharedDocs/Pressemitteilungen/DE/2026/Pressemitteilung-vom-07-10-2026-2.html");
  });

  it("지구본 이동 함수가 없으면 버튼을 끈다", () => {
    const card = findEspionageCard("vienna-iaea")!;
    const html = renderToStaticMarkup(
      createElement(EspionageCardDetail, {
        card,
        en: false,
        onBack: noop,
        onOpenAgency: noop,
        onOpenCard: noop,
        onClose: noop,
      }),
    );
    expect(html).toMatch(/data-espionage-flyto="true" disabled/);
  });

  it("같은 기관이나 거점을 쓰는 카드를 관련 카드로 잇는다", () => {
    const card = findEspionageCard("qatar-gaza")!;
    const html = renderToStaticMarkup(
      createElement(EspionageCardDetail, {
        card,
        en: false,
        onBack: noop,
        onOpenAgency: noop,
        onOpenCard: noop,
        onFlyTo: noop,
        onClose: noop,
      }),
    );
    expect(html).toContain("data-espionage-related=\"turkey-istanbul\"");
    expect(html).toContain("data-espionage-related=\"turkey-mit-ring\"");
    expect(html).not.toContain("data-espionage-related=\"qatar-gaza\"");
  });
});

describe("EspionageAgencyDetail — 기관 명부", () => {
  it("수장이 확인된 기관은 이름과 취임일, 근거 링크를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(EspionageAgencyDetail, {
        agency: findEspionageAgency("bnd")!,
        en: false,
        onBack: noop,
        onOpenCard: noop,
      }),
    );
    expect(html).toContain("data-espionage-agency=\"bnd\"");
    expect(html).toContain("BND · 독일 연방정보국");
    expect(html).toContain("Martin Jäger");
    expect(html).toContain("취임 2025-09-15");
    expect(html).toContain("https://www.bnd.bund.de/DE/Der_BND/Leitung/leitung_node.html");
    expect(html).toContain("data-espionage-open-card=\"de-hanning\"");
  });

  it("수장이 공개되지 않은 기관은 「미확인」으로 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(EspionageAgencyDetail, {
        agency: findEspionageAgency("sid")!,
        en: false,
        onBack: noop,
        onOpenCard: noop,
      }),
    );
    expect(html).toContain("미확인 — 공개되지 않음");
    expect(html).toContain("현직 국장 이름을 공개하지 않음");
    expect(html).toContain("data-espionage-open-card=\"singapore-sid\"");
  });
});

describe("EspionageModal — 연결과 스타일", () => {
  it("useDialog(Esc 닫기·초점 가둠)와 터미널 팔레트를 쓴다", () => {
    const src = read("./EspionageModal.tsx");
    expect(src).toContain("useDialog");
    expect(src).toContain("zc(\"gate\")");
    expect(src).toContain("fixed inset-0 flex items-stretch justify-center");
    expect(src).toContain("max-w-[120rem]");
    for (const hex of ["#02040a", "#0f172a", "#1e293b", "#334155", "#f59e0b", "#22d3ee"]) {
      expect(src, hex).toContain(hex);
    }
    // 깨진 사진은 깨진 아이콘 대신 대체 판으로
    expect(src).toContain("onError={() => setFailed(true)}");
    expect(src).toContain("data-espionage-image-fallback");
    // 사진 주소를 검증 없이 다른 도메인에서 불러오지 않는다
    expect(src).not.toContain("next/image");
    // 옛 팔레트 hex 를 들이지 않는다
    expect(src).not.toMatch(/#090c10|#0d1117|#1e2633|#e6edf3|#8b949e|#fbbf24/);
  });

  it("왼쪽 독과 ☰ 메뉴가 같은 「첩보전」 창을 연다", () => {
    const src = read("../DashboardTopChrome.tsx");
    expect(src).toContain("import { EspionageModal }");
    expect(src).toContain("id: \"dock-espionage\"");
    expect(src).toContain("label: en ? \"Espionage\" : \"첩보전\"");
    expect(src).toContain("id=\"espionage-open\"");
    expect(src).toContain("<EspionageModal");
    expect(src).toContain("onFlyTo={onFlyToCoords}");
    expect(src).toContain("EspionageIcon");
  });

  it("독 아이콘은 이모지가 아닌 선 아이콘이다", () => {
    const src = read("../dockIcons.tsx");
    expect(src).toContain("export const EspionageIcon");
    expect(src).toContain("stroke=\"currentColor\"");
  });
});

describe("EspionageModal — 🎬 영상 연동 (2026-12-20)", () => {
  it("필터 칩과 카드 배지가 영상 있는 카드에 붙는다", () => {
    const html = renderToStaticMarkup(
      createElement(EspionageModal, { open: true, onClose: noop, lang: "ko", onFlyTo: noop }),
    );
    expect(html).toContain("data-espionage-video-filter");
    expect(html).toContain("🎬 영상");
    expect(html).toContain("data-video-badge");
    // 기본 노출 카드 중 영상이 붙은 카드
    for (const id of ["uae-swap", "qatar-gaza", "turkey-istanbul", "ru-gru-leipzig", "cn-mss-isf"]) {
      expect(html, id).toContain(`data-espionage-card="${id}"`);
    }
  });

  it("카드 상세에 관련 영상 카드가 붙는다 (UAE 포로 교환 → UN 우크라이나 브리핑)", () => {
    const card = findEspionageCard("uae-swap")!;
    const html = renderToStaticMarkup(
      createElement(EspionageCardDetail, {
        card,
        en: false,
        onBack: noop,
        onOpenAgency: noop,
        onOpenCard: noop,
        onFlyTo: noop,
        onPlayVideo: noop,
        onClose: noop,
      }),
    );
    expect(html).toContain('data-espionage-videos="uae-swap"');
    expect(html).toContain("관련 영상 (1)");
    expect(html).toContain('data-video-card="yt-un-ukraine-briefing"');
    expect(html).toContain("https://i.ytimg.com/vi/48KHgbXqo3k/hqdefault.jpg");
    expect(html).toContain("United Nations");
  });

  it("빈 IAEA 카드에는 IAEA 안전조치・기자회견・이란 성명・유엔 핵시설 발언 영상 4편이 붙는다", () => {
    const card = findEspionageCard("vienna-iaea")!;
    const html = renderToStaticMarkup(
      createElement(EspionageCardDetail, {
        card,
        en: false,
        onBack: noop,
        onOpenAgency: noop,
        onOpenCard: noop,
        onClose: noop,
      }),
    );
    expect(html).toContain('data-espionage-videos="vienna-iaea"');
    expect(html).toContain("관련 영상 (4)");
    for (const id of [
      "yt-un-iran-nuclear-bombing",
      "yt-iaea-safeguards-inspection",
      "yt-iaea-grossi-presser",
      "yt-iaea-iran-statement",
    ]) {
      expect(html, id).toContain(`data-video-card="${id}"`);
    }
    // onPlayVideo 가 없으면 원본 링크로 연다
    expect(html).toContain('href="https://www.youtube.com/watch?v=QoVHru46GzQ"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("소스: VideoPreviewModal・영상 필터・상세 재생을 연결한다", () => {
    const src = read("./EspionageModal.tsx");
    expect(src).toContain("import { VideoCountBadge, VideoPreviewModal, VideoThumb }");
    expect(src).toContain("data-espionage-video-filter");
    expect(src).toContain("<VideoPreviewModal");
    expect(src).toContain("onPlayVideo={(v) => setVideo(v)}");
    expect(src).toContain("intelVideosForEspionageCard");
    expect(src).not.toContain("autoPlay");
  });
});
