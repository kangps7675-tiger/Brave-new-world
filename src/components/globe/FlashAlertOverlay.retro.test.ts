import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  activateFlashBanner,
  BreakingFlashBanner,
} from "@/components/globe/FlashAlertOverlay";
import {
  getFlashAlertState,
  pushFlashAlert,
  resetFlashAlert,
  type FlashAlert,
} from "@/lib/flashAlert";
import { flashTone } from "@/lib/flashAlert";
import {
  energyAnomalyEntry,
  marketFollowupEntry,
  type RetroFollowupMatch,
  type RetroFollowupNews,
} from "@/lib/retroactiveFollowup";
import { retroMatchToFlashInput } from "@/lib/retroactiveFollowupFlash";

beforeEach(() => {
  resetFlashAlert();
});

const NOW = Date.now();

function energyMatch(): RetroFollowupMatch {
  const entry = energyAnomalyEntry(
    {
      id: "thermal:amuay:f1",
      kind: "thermal",
      facilityId: "amuay",
      facilityNameKo: "아무아이 정유",
      facilityName: "Amuay refinery",
      facilityType: "refinery",
      countryCode: "VE",
      severity: "warning",
      magnitudeOrFrp: 36.7,
      distanceKm: 4.2,
      lat: 11.74,
      lng: -70.2,
      sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@-70.2,11.74,8z",
    },
    NOW - 60 * 60_000,
  );
  const news: RetroFollowupNews = {
    id: "news-1",
    // 에너지 시설 후속 교차확인은 «공격·사보타주 피해»가 확인된 속보일 때만 Flash로 선다(에너지 Flash 게이트)
    title: "아무아이 정유에서 화재 발생 — 드론 공격으로 촉발",
    source: "Reuters",
    at: NOW - 5 * 60_000,
    url: "https://news.test/amuay-fire",
    publishedAt: new Date(NOW - 5 * 60_000).toISOString(),
    text: "아무아이 정유에서 화재 발생 — 드론 공격으로 촉발",
    verdict: "confirmed",
    tier1Confirmed: true,
    independentCount: 2,
    trustTier: 1,
    outletVetted: true,
    lat: 11.78,
    lng: -70.15,
  };
  return {
    entry: { ...entry, status: "fired", firedAt: NOW, firedNewsId: news.id, firedNews: news },
    news,
  };
}

function marketMatch(): RetroFollowupMatch {
  const entry = marketFollowupEntry({
    market: {
      id: "m-hormuz",
      question: "Strait of Hormuz closure by December 31?",
      eventTitle: "Strait of Hormuz closure",
      tags: "Iran, Strait of Hormuz",
      url: "https://polymarket.com/event/hormuz",
      focus: { lat: 26.6, lng: 56.3 },
    },
    direction: "spike",
    delta: 0.082,
    at: NOW - 35 * 60_000,
  });
  const news: RetroFollowupNews = {
    id: "news-2",
    title: "Iran orders Strait of Hormuz closure after tanker attack",
    source: "Reuters",
    at: NOW - 3 * 60_000,
    url: "https://news.test/hormuz-closure",
    publishedAt: new Date(NOW - 3 * 60_000).toISOString(),
    verdict: "confirmed",
    tier1Confirmed: true,
    independentCount: 2,
    trustTier: 1,
    outletVetted: true,
  };
  return {
    entry: { ...entry, status: "fired", firedAt: NOW, firedNewsId: news.id, firedNews: news },
    news,
  };
}

function renderBanner(lang: "ko" | "en", alert: FlashAlert) {
  return renderToStaticMarkup(
    createElement(BreakingFlashBanner, {
      lang,
      alert,
      chips: [],
      sparkline: null,
      onOpen: () => undefined,
      onDismiss: () => undefined,
    }),
  );
}

describe("후속 교차확인 Flash 배너 — ① 선행 신호와 ② 후속 속보를 나란히", () => {
  it("배너 안에 원래 신호(언제·무엇)와 후속 속보(제목·출처·시각·원문 링크)가 함께 선다", () => {
    const match = energyMatch();
    const pushed = pushFlashAlert(retroMatchToFlashInput(match)!, NOW);
    expect(pushed).not.toBeNull();
    const banner = getFlashAlertState().banner;
    expect(banner?.retroactive?.relation).toBe("same_area");
    expect(flashTone(banner!)).toBe("followup");

    const html = renderBanner("ko", banner!);
    expect(html).toContain("data-flash-retro");
    expect(html).toContain("data-flash-retro-signal");
    expect(html).toContain("data-flash-retro-news");
    expect(html).toContain("후속 교차확인");
    expect(html).toContain("선행 신호");
    expect(html).toContain("아무아이 정유 고열점 36.7MW");
    expect(html).toContain("1시간 전 · 아무아이 정유 고열점 36.7MW");
    expect(html).toContain("아무아이 정유에서 화재 발생");
    expect(html).toContain("Reuters · 5분 전");
    expect(html).toContain("data-flash-retro-source-link");
    expect(html).toContain('href="https://news.test/amuay-fire"');
    expect(html).toContain("원문 열기");
    expect(html).toContain("같은 지역·시간창 보도 — 직접 인과는 아직 확인되지 않음");
    expect(html).toContain("평시 가동·별개 사안일 가능성 있음");
    expect(html).toContain("지구본에서 교차확인");
    // «왜 연관됐을 가능성이 있는지» — 거리·시간차·걸린 키워드로 만든 1줄
    expect(html).toContain("data-flash-retro-insight");
    expect(html).toContain("같은 시설 반경 7km 안에서 55분 뒤");
    expect(html).toContain("화재");
    expect(html).toContain("앞선 열점이 초기 이상 신호였을 가능성이 있습니다.");
  });

  it("영어 배너도 같은 기준의 문구를 쓴다", () => {
    const html = renderBanner("en", pushFlashAlert(retroMatchToFlashInput(energyMatch())!, NOW)!);
    expect(html).toContain("FOLLOW-UP CHECK");
    expect(html).toContain("EARLIER SIGNAL");
    expect(html).toContain("FOLLOW-UP REPORT");
    expect(html).toContain("Amuay refinery thermal hotspot 36.7MW");
    expect(html).toContain("Same area and time window — direct cause not confirmed");
    expect(html).toContain("Could be routine operation or an unrelated event");
    expect(html).toContain("Open original");
    expect(html).toContain("Within 7km of the same facility, a report mentioning");
    expect(html).toContain("appeared 55m later — the earlier thermal hotspot may have been an early anomaly signal.");
  });

  it("예측시장 선행 신호는 «연관 가능성 (미확인)» 문구로 선다", () => {
    const banner = pushFlashAlert(retroMatchToFlashInput(marketMatch())!, NOW)!;
    const html = renderBanner("ko", banner);
    expect(html).toContain("data-flash-retro-relation=\"signal_followup\"");
    expect(html).toContain("후속 속보와 연관 가능성 (미확인)");
    expect(html).toContain("+8.2%p 급등");
    expect(html).toContain("평시 가동·별개 사안일 가능성 있음");
    // 인사이트: 32분 먼저 +8.2%p 상승 → 같은 사안 보도, 선행 매수 가능성
    expect(html).toContain("data-flash-retro-insight");
    expect(html).toContain("시장 확률이 32분 먼저 +8.2%p 상승한 뒤 같은 사안 보도가 나와");
    expect(html).toContain("선행 매수가 먼저 반영됐을 가능성이 있습니다.");
    // «원인» 단정 표현이 없다
    expect(html).not.toContain("의 원인");
  });

  it("인사이트 문장은 원문 번역이 아니라 만든 언어 그대로 나간다 (한 배너엔 한글, 영 배너엔 영문)", () => {
    const ko = renderBanner("ko", pushFlashAlert(retroMatchToFlashInput(marketMatch())!, NOW)!);
    const en = renderBanner("en", pushFlashAlert(retroMatchToFlashInput(marketMatch())!, NOW)!);
    expect(ko).toContain("시장 확률이 32분 먼저");
    expect(ko).not.toContain("Market odds");
    expect(en).toContain("Market odds rose +8.2%p 32m before the same-issue report");
    expect(en).toContain("may have been priced in first.");
    expect(en).not.toContain("시장 확률이");
  });

  it("같은 속보가 이미 일반 속보 배너로 떴어도 후속 교차확인 배너가 그 위에 선다", () => {
    const match = marketMatch();
    const plain = pushFlashAlert(
      { kind: "breaking", title: match.news.title, source: match.news.source, lat: 26.6, lng: 56.3 },
      NOW,
    );
    expect(plain).not.toBeNull();
    const retro = pushFlashAlert(retroMatchToFlashInput(match)!, NOW + 500);
    expect(retro).not.toBeNull();
    const state = getFlashAlertState();
    expect(state.banner?.retroactive?.signal.titleKo).toContain("+8.2%p");
    expect(state.edge?.retroactive?.relation).toBe("signal_followup");
  });
});

describe("후속 교차확인 배너 클릭 — 지구본 이동 + 두 기록 확인", () => {
  it("시설 이상은 선행 신호 좌표로 이동하고 후속 속보 사건 파일을 연다", () => {
    const match = energyMatch();
    const banner = pushFlashAlert(retroMatchToFlashInput(match)!, NOW)!;
    const onFlyTo = vi.fn();
    const onOpenBreakingDossier = vi.fn();
    const onOpenMarket = vi.fn();
    activateFlashBanner(banner, { onFlyTo, onOpenBreakingDossier, onOpenMarket });
    expect(onFlyTo).toHaveBeenCalledWith(11.74, -70.2);
    expect(onOpenBreakingDossier).toHaveBeenCalledWith(banner);
    expect(onOpenMarket).not.toHaveBeenCalled();
    expect(getFlashAlertState().banner).toBeNull();
  });

  it("예측시장 급변은 선행 시장으로 이동해 그 마켓 창을 연다", () => {
    const match = marketMatch();
    const banner = pushFlashAlert(retroMatchToFlashInput(match)!, NOW)!;
    const onFlyTo = vi.fn();
    const onOpenBreakingDossier = vi.fn();
    const onOpenMarket = vi.fn();
    activateFlashBanner(banner, { onFlyTo, onOpenBreakingDossier, onOpenMarket });
    expect(onFlyTo).toHaveBeenCalledWith(26.6, 56.3);
    expect(onOpenMarket).toHaveBeenCalledWith("m-hormuz");
    expect(onOpenBreakingDossier).not.toHaveBeenCalled();
    expect(getFlashAlertState().banner).toBeNull();
  });
});


describe("교차확인 Flash 검증 게이트 — 미검증은 절대 배너로 뜨지 않는다", () => {
  function unverifiedMatch(over: Partial<RetroFollowupNews> = {}, entryOver: Partial<RetroFollowupMatch["entry"]> = {}): RetroFollowupMatch {
    const base = energyMatch();
    const news: RetroFollowupNews = { ...base.news, ...over };
    return {
      entry: { ...base.entry, ...entryOver, firedNews: news },
      news,
    };
  }

  it("단독 보도·Tier 3·근거 누락·pending 워치는 Flash 입력을 만들지 않는다", () => {
    expect(retroMatchToFlashInput(unverifiedMatch({ verdict: "solo", tier1Confirmed: false, independentCount: 1, trustTier: 2 }))).toBeNull();
    expect(retroMatchToFlashInput(unverifiedMatch({ verdict: "nodata", tier1Confirmed: false, independentCount: 0, trustTier: 2 }))).toBeNull();
    expect(retroMatchToFlashInput(unverifiedMatch({ trustTier: 3, verdict: "likely", tier1Confirmed: false }))).toBeNull();
    expect(retroMatchToFlashInput(unverifiedMatch({ url: null }))).toBeNull();
    expect(retroMatchToFlashInput(unverifiedMatch({ source: "" }))).toBeNull();
    expect(retroMatchToFlashInput(unverifiedMatch({ outletVetted: false }))).toBeNull();
    expect(retroMatchToFlashInput(unverifiedMatch({ verdict: null, tier1Confirmed: null, independentCount: null, trustTier: undefined, outletVetted: undefined }))).toBeNull();
    // 신호가 아직 pending이면 안 된다
    expect(retroMatchToFlashInput(unverifiedMatch({}, { status: "pending" }))).toBeNull();
    expect(retroMatchToFlashInput(unverifiedMatch({}, { firedNewsId: "other-id" }))).toBeNull();
  });

  it("미검증 retroactive 입력을 직접 밀어 넣어도 일반 속보 배너로도 뜨지 않는다", () => {
    const verifiedInput = retroMatchToFlashInput(energyMatch())!;
    // verified 표시를 떼면 normalizeRetro가 거부하고, pushFlashAlert는 아무 배너도 세우지 않는다
    const forged: typeof verifiedInput = {
      ...verifiedInput,
      retroactive: verifiedInput.retroactive
        ? { ...verifiedInput.retroactive, news: { ...verifiedInput.retroactive.news, verified: false } }
        : null,
    };
    expect(pushFlashAlert(forged, NOW)).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();
    expect(getFlashAlertState().edge).toBeNull();

    // 원문 주소가 빠진 것도 거부한다
    const noUrl: typeof verifiedInput = {
      ...verifiedInput,
      retroactive: verifiedInput.retroactive
        ? { ...verifiedInput.retroactive, news: { ...verifiedInput.retroactive.news, url: null } }
        : null,
    };
    expect(pushFlashAlert(noUrl, NOW)).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();
  });

  it("검증된 매칭만 배너로 오르고 verified 표시를 달고 선다", () => {
    const input = retroMatchToFlashInput(energyMatch());
    expect(input).not.toBeNull();
    expect(input!.retroactive?.news.verified).toBe(true);
    const pushed = pushFlashAlert(input!, NOW);
    expect(pushed).not.toBeNull();
    expect(getFlashAlertState().banner?.retroactive?.news.verified).toBe(true);
    const html = renderBanner("ko", getFlashAlertState().banner!);
    expect(html).toContain('data-flash-retro-verified="true"');
  });
});
