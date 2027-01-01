/**
 * 첫 방문 화면 투어 — 2026-12-27 현행 화면(왼쪽 세로 줄·오른쪽 속보 창·모드 선택·하단 서랍·메뉴) 기준.
 * 데스크톱 첫 입장 때 한 번 자동으로 권한다(`useFirstVisitTourAutoOffer`). 메뉴 「투어」와
 * 도움말 「화면 투어 시작」도 같은 투어를 연다.
 * 단계는 CTA(다음)만으로 진행 — 배경 클릭으로 넘어가지 않는다.
 * 끝냄·건너뜀은 localStorage(FIRST_VISIT_TOUR_KEY) — 같은 브라우저에는 다시 권하지 않는다.
 * 대상 선택자는 지금 화면에 실제로 있는 것만 쓴다(`firstVisitTour.test.ts`가 소스로 확인).
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { SpotlightPlacement } from "@/components/UiSpotlightCoachmark";

export const FIRST_VISIT_TOUR_KEY = "straitdesk-first-visit-tour-v1";

export type FirstVisitTourStepId =
  | "globe"
  | "verdict"
  | "market"
  | "dock"
  | "mode"
  | "search"
  | "bottom-intel"
  | "help";

export type FirstVisitTourStep = {
  id: FirstVisitTourStepId;
  targetSelector: string;
  placement: SpotlightPlacement;
  accent: "sky" | "amber" | "emerald" | "rose" | "violet";
  /** 상단 좌측 「메뉴」 드롭다운 펼치기 */
  openMenu?: boolean;
  titleKo: string;
  titleEn: string;
  bodyKo: string;
  bodyEn: string;
};

export const FIRST_VISIT_TOUR_STEPS: FirstVisitTourStep[] = [
  {
    id: "globe",
    targetSelector: "#map-globe-section",
    placement: "above",
    accent: "sky",
    titleKo: "처음이면 30초만",
    titleEn: "New here? 30 seconds",
    bodyKo:
      "지구본 위 점과 붉은 영역이 지금 들어온 속보와 물리 신호입니다. 끌면 돌고 휠로 확대합니다. 화면에서 볼 곳 일곱 군데를 차례로 짚어 드릴게요. 필요 없으면 「투어 스킵」을 누르세요.",
    bodyEn:
      "Dots and red areas on the globe are incoming headlines and physical signals. Drag to spin, scroll to zoom. Seven stops follow. Tap Skip tour if you don't need it.",
  },
  {
    id: "verdict",
    targetSelector: "[data-flash-verdict-summary]",
    placement: "below",
    accent: "emerald",
    titleKo: "속보마다 붙는 판정",
    titleEn: "A verdict on every headline",
    bodyKo:
      "오른쪽 속보 창은 소식마다 확인·유력·단독 보도·자료 없음 중 하나를 붙입니다. 확인은 독립 매체 2곳 이상(1등급 포함), 유력은 1등급 1곳 또는 독립 매체 2곳, 단독 보도는 1곳뿐, 자료 없음은 국영·당사자 발표뿐입니다. 맞다·틀리다가 아니라 독립 매체 몇 곳이 받쳐 주는지를 센 것입니다.",
    bodyEn:
      "The flash panel on the right tags each item Confirmed, Likely, Single report or No data. Confirmed means two or more independent outlets including a tier-1; Likely means one tier-1 or two independent outlets; Single report means one outlet; No data means state or party statements only. It counts independent sources, not truth.",
  },
  {
    id: "market",
    targetSelector: "[data-live-flash-desk]",
    placement: "below",
    accent: "amber",
    titleKo: "소식에 닿는 시장",
    titleEn: "Markets tied to the story",
    bodyKo:
      "카드 안의 POLYMARKET 칩은 그 소식과 같은 주제의 예측시장 확률이고, CL=F·BZ=F 같은 칩은 닿는 자산의 등락입니다. 「원문」은 기사 원문으로 바로 갑니다. 매수·매도 의견은 아닙니다.",
    bodyEn:
      "POLYMARKET chips on a card show the prediction-market odds on the same topic; chips like CL=F or BZ=F show the move in the linked asset. Source opens the original article. None of it is trading advice.",
  },
  {
    id: "dock",
    targetSelector: "[data-left-icon-dock]",
    placement: "below",
    accent: "sky",
    titleKo: "왼쪽 세로 줄",
    titleEn: "Left rail",
    bodyKo:
      "창 바로가기입니다. 속보·항로 위험·심층 보고·상황실·전쟁사·첩보전·조직도·색인함·적중 기록·예측시장을 여기서 엽니다. 맨 아래 「예측시장」에 호가창과 Polymarket·Kalshi가 있습니다.",
    bodyEn:
      "Shortcuts to each desk: flash, route risk, deep reports, situation room, war history, espionage, leadership, my index, track record and markets. Markets at the bottom holds the order book and Polymarket/Kalshi.",
  },
  {
    id: "mode",
    targetSelector: "[data-mode-selector]",
    placement: "below",
    accent: "emerald",
    titleKo: "모드 선택",
    titleEn: "Mode",
    bodyKo:
      "같은 데이터를 네 화면으로 봅니다. 1 시장 화면은 차트·히트맵·예측시장을 한 화면에, 2 예측 화면은 매트 지도와 예측시장 패널을, 3 분쟁 화면은 전선과 속보를, 4 인프라 화면은 인프라·항모·훈련 구역을 둡니다. 키보드 1·2·3·4로도 바뀝니다.",
    bodyEn:
      "Four views of the same data. 1 Markets puts charts, a heatmap and prediction markets on one screen; 2 Prediction shows a matte map with the prediction-market panel; 3 Conflict shows fronts and headlines; 4 Infra shows infrastructure, carriers and exercise zones. Keys 1, 2, 3 and 4 switch too.",
  },
  {
    id: "search",
    targetSelector: "#app-hover-nav",
    placement: "below",
    accent: "sky",
    titleKo: "검색",
    titleEn: "Search",
    bodyKo:
      "지명·국가·분쟁·기사를 한 칸에서 찾습니다. Ctrl+K로도 열립니다. 지도는 혼자 날아가지 않고 고르신 곳으로만 갑니다.",
    bodyEn:
      "Find places, countries, disputes and articles in one box. Ctrl+K opens it too. The map only moves to what you pick.",
  },
  {
    id: "bottom-intel",
    targetSelector: "#bottom-intel-compact",
    placement: "above",
    accent: "violet",
    titleKo: "시그널 · 원문",
    titleEn: "Signal · Original",
    bodyKo:
      "아래 가운데 단추는 트레이딩·시그널·자료·보고서·원문 네 탭 서랍을 엽니다. UKMTO 해상 경보와 국방부 발표 같은 공식 신호는 여기 모여 있습니다.",
    bodyEn:
      "The button at bottom center opens a drawer with four tabs: trading, signals, reports and originals. Official signals such as UKMTO maritime warnings and defense ministry releases live here.",
  },
  {
    id: "help",
    targetSelector: "#chrome-menu-peep",
    placement: "below",
    accent: "amber",
    openMenu: true,
    titleKo: "메뉴와 도움말",
    titleEn: "Menu and Help",
    bodyKo:
      "위쪽 「메뉴」에 화면 설정·데이터 출처·도움말이 있습니다. 이 투어는 메뉴의 「투어」로 언제든 다시 볼 수 있어요. 「완료」를 누르면 끝나고, 같은 브라우저에서는 다시 권하지 않습니다.",
    bodyEn:
      "The Menu at the top holds settings, data sources and Help. Replay this tour from Menu → Tour anytime. Tap Done to finish; this browser won't offer it again.",
  },
];

export function readFirstVisitTourDone(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(FIRST_VISIT_TOUR_KEY) === "1";
  } catch {
    return true;
  }
}

export function markFirstVisitTourDone(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FIRST_VISIT_TOUR_KEY, "1");
  } catch {
    /* ignore */
  }
}

export function clearFirstVisitTourDone(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(FIRST_VISIT_TOUR_KEY);
  } catch {
    /* ignore */
  }
}

export function shouldOfferFirstVisitTour(): boolean {
  return !readFirstVisitTourDone();
}

export function tourStepCopy(
  step: FirstVisitTourStep,
  lang: LabelLanguage,
): { title: string; body: string } {
  const en = lang === "en";
  return { title: en ? step.titleEn : step.titleKo, body: en ? step.bodyEn : step.bodyKo };
}
