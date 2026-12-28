/**
 * "방금 무엇이 도착했나" — 수신 표시 옆에 3초 섰다 사라지는 한 줄.
 *
 * 두 갈래만 센다.
 *  - 새 속보: 처음 목록을 받은 뒤 새로 생긴 사건 id. 제목과 좌표를 들고 온다(누르면 그 자리로).
 *    서너 건이 한꺼번에 오면 그중 심각도가 가장 큰 건(전선의 실제 전투·타격·피해·기동)이 위쪽 배너로 먼저 간다.
 *    다음이 봉쇄·쿠데타·교리 변경·신무기·탄도미사일·거시 속보 같은 중요 지정학 속보다.
 *    같은 심각도면 «예측 마켓이 반응한 건»이 먼저다. 시황 기사(지수·실적·경기지표)와 경보까지는 아닌
 *    소식(외교·훈련·사이버)은 배너 후보에서 빠진다 — 한 줄 띠에는 그대로 남는다(pickBannerArrival).
 *  - 새 데이터: 항공기·선박·열점 수가 늘어난 만큼(`+14 항공기`). 지도가 움직이면 수가 출렁이므로
 *    숫자가 줄거나 그대로면 아무 일도 없다.
 *
 * 시끄러워지지 않게 지키는 것
 *  - 첫 화면은 기준선이다. 부팅하며 받은 목록으로는 소리도, 한 줄도 뜨지 않는다.
 *  - 데이터 갱신 알림은 9초에 한 번만. 폴링이 몇 초마다 도는 층이라 이 선이 없으면 계속 깜빡인다.
 *  - 그래도 소리는 arrivalSound가 한 번 더 조인다(8초). 화면과 소리가 따로 놀지 않게 둘 다 둔다.
 */

import { alertSoundFamily } from "@/lib/alertSoundFamily";
import { playArrivalTick, playArrivalVoice } from "@/lib/arrivalSound";
import { isCriticalMilitaryAlarmAlert } from "@/lib/criticalMilitaryAlarm";
import { evaluateEnergyFlashGate } from "@/lib/energyFlashGate";
import { pushFlashAlert, type FlashMarketMove, type FlashNewsCategory } from "@/lib/flashAlert";
import { resolveBreakingAlertLocation } from "@/lib/news/flashLocation";
import { isFinanceOnlyBannerItem } from "@/lib/news/financeOnlyNoise";
import { BANNER_ALERT_MIN_SEVERITY, bannerSeverity, isMajorMacroTitle } from "@/lib/bannerSeverity";
import { isStrategicInvestmentFlash } from "@/lib/strategicInvestmentFlash";
import { assessGlobalBallisticLaunch } from "@/lib/globalMissileWatch";

export type ArrivalItem = {
  id: string;
  title: string;
  /** 좌표가 없으면 null — 누를 곳이 없다 */
  lat: number | null;
  lng: number | null;
  /** 발행처·채널 — 위쪽 배너에 «어디서»로 붙는다. 없으면 null */
  source?: string | null;
  /** 속보의 성격(타격·전선·폴리마켓 등) — 배너에 «왜 튀었나»로 붙는다. 모르면 null */
  category?: FlashNewsCategory | null;
  /** 속보 검증 정보 — 글로벌 탄도미사일·ICBM 발사는 공식 발표·교차확인만 `ballistic_icbm`으로 올린다 */
  verdict?: "confirmed" | "likely" | "solo" | "nodata" | null;
  tier1Confirmed?: boolean | null;
  independentCount?: number | null;
  /** 데스크 신뢰 등급(1·2·3) — 에너지 Flash 게이트의 신뢰 출처 근거이기도 하다 */
  trustTier?: number | null;
  /** 데스크 확인 매체 여부 — 에너지 Flash 게이트의 신뢰 출처 근거이기도 하다 */
  outletVetted?: boolean | null;
  /**
   * 매칭 글 — 제목·본문·원문을 합친 것(`flashMatchText`).
   * 위쪽 배너가 «이 속보가 걸린 예측 마켓»을 찾을 때 쓰고,
   * 날아갈 좌표도 이 글로 다시 맞춘다(«(서울=연합뉴스)» 머리말에 끌려가지 않게).
   */
  text?: string | null;
  /** 좌표가 출처가 직접 보낸 값인가(Liveuamap·UKMTO·NGA·사건 파일). false면 제목·본문에서 추정한 값이다 */
  coordsFromSource?: boolean;
  /** 원문 주소 — 배너를 눌렀을 때 같은 주소의 기사로 사건 파일을 찾는다. 없으면 null */
  url?: string | null;
  /** 원문 발행 시각(ISO) — 뉴스 목록에 없을 때 즉석 사건의 발행 시각으로 쓴다. 없으면 null */
  publishedAt?: string | null;
};

/** 속보 한 건에 붙는 예측 마켓 — 부르는 쪽이 마켓 목록을 들고 판단한다 */
export type ArrivalMarketLookup = (item: ArrivalItem) => FlashMarketMove | null;

export type ArrivalDbCounts = { adsb: number; ais: number; firms: number };

export type ArrivalSnapshot = {
  /** 최신순 속보 목록 — 앞에서부터 센다 */
  news: readonly ArrivalItem[];
  db: ArrivalDbCounts;
  /**
   * 이 속보와 짝을 이룬 예측 마켓 — 위쪽 배너의 둘째 줄이다.
   * 마켓 목록을 아직 못 받았으면 없어도 된다(그때 배너는 속보 한 줄로 선다).
   */
  marketFor?: ArrivalMarketLookup;
};

export type ArrivalNotice =
  | { kind: "news"; at: number; items: ArrivalItem[] }
  | { kind: "db"; at: number; counts: ArrivalDbCounts };

/** 한 줄이 서 있는 시간 */
export const ARRIVAL_VISIBLE_MS = 3_000;
/**
 * 첫 기준선을 세운 뒤 이만큼은 조용히 있는다.
 * 부팅하면 GDELT·소식 스트림·항적·열점이 차례로 도착해 목록이 몇 번이나 채워진다.
 * 그 첫 물결을 "새 소식"으로 읽으면 첫 화면부터 알림이 터진다.
 */
export const ARRIVAL_SETTLE_MS = 12_000;
/** 데이터 갱신 한 줄의 최소 간격 */
export const DB_NOTICE_COOLDOWN_MS = 9_000;
/** 한 줄에 담는 속보 수 — 넘치면 첫 건만 보이고 `외 N건`이 붙는다 */
export const NEWS_NOTICE_MAX = 3;
/** 제목을 이만큼에서 자른다 — 한 줄이라 넘치면 지도가 가려진다 */
export const NEWS_TITLE_MAX = 34;

/**
 * 위쪽 가운데 경보에 세울 한 건 — 요란하게 띄울 만한 것만, 큰 것부터.
 *
 * 규칙은 네 줄이다.
 *  1. 시황 기사(지수·실적·경기지표만 말하는 글)는 후보에서 뺀다(`lib/news/financeOnlyNoise`).
 *     금리 결정·디폴트·증시 거래 정지처럼 사건이 제목에 있는 거시 속보는 시황이 아니라서 남긴다.
 *     국책·전략 인프라 대형 투자(반도체 보조금·AI 데이터센터 착공·국부펀드 계약)도 시장 반응이
 *     아니라 사건이라서 남긴다 — 금색 배너로 선다(`lib/strategicInvestmentFlash`).
 *  2. 심각도(`lib/bannerSeverity`)가 3 미만이면 후보에서 뺀다. 외교·훈련·선거·사이버 같은 소식은
 *     아래 한 줄 알림에만 남는다.
 *  3. 남은 것 중 심각도가 가장 큰 것이 먼저다. 전선의 실제 전투·타격·피해·기동(4)이 핵 실험·탄도미사일
 *     발사·쿠데타·봉쇄·신무기·교리 변경·거시 속보(3)보다 먼저다. 같은 심각도면 예측 마켓과 걸린 글이 먼저다.
 *  4. 그래도 같으면 가장 새 것 하나.
 *
 * 에너지 이상신호 게이트(`lib/energyFlashGate`): 전력 도매가·가스 저장고·송유관·에너지 시설 이상
 * 같은 에너지 신호는 «확인된 트리거»(공격·사보타주·폭격 피해, OPEC+ 깜짝 감산·증산, 대형 시설
 * 비계획 정지, 중앙은행 긴급 개입, 해저 케이블 절단, 대형 정전, 원전 강제 정지, 파업·봉쇄,
 * 기상 재난 셧다운, 밸브 잠금·누출, Tier-1 핵심 시설 운영 이상)와 신뢰 출처가 있을 때만 후보로
 * 남긴다. 단순 가격 급등락·재고 부족·정기 점검·일상 기상은 수신함 목록에만 남고 위쪽 배너로는
 * 올라가지 않는다. 트리거가 확인된 소식은 심각도 3(키네틱 피격은 4)로 올린다.
 *
 * 후보가 없으면 null — 그때는 배너도 테두리도 세우지 않는다.
 */
export function pickBannerArrival(
  arrivals: readonly ArrivalItem[],
  marketFor?: ArrivalMarketLookup,
): { item: ArrivalItem; market: FlashMarketMove | null } | null {
  let best: { item: ArrivalItem; market: FlashMarketMove | null; severity: number } | null = null;
  for (const item of arrivals) {
    const energyGate = evaluateEnergyFlashGate(item);
    // 에너지 이상신호지만 확인된 트리거가 없는 소식(가격·재고·정기 점검·일상 기상 등)은 배너 후보가 아니다
    if (energyGate.isEnergySignal && !energyGate.allowed) continue;
    // 시황 기사는 뺀다. 금리 결정·디폴트·증시 거래 정지처럼 사건 이름이 제목에 있는 거시 속보는 시황이 아니다.
    // 국책·전략 인프라 대형 투자, 에너지 Flash 게이트를 통과한 트리거(OPEC+ 깜짝 감산·중앙은행 긴급 개입 등)도
    // 시황이 아니라 사건이다.
    if (
      isFinanceOnlyBannerItem(item) &&
      !isMajorMacroTitle(item.title) &&
      !isStrategicInvestmentFlash(item.title, item.text) &&
      !energyGate.trigger
    ) {
      continue;
    }
    let severity: number = bannerSeverity(item);
    // 확인된 에너지·거시 트리거는 심각도 3 이상(키네틱 피격은 4)으로 올린다
    if (energyGate.trigger) {
      severity = Math.max(severity, energyGate.trigger === "kinetic-damage" ? 4 : 3);
    }
    if (severity < BANNER_ALERT_MIN_SEVERITY) continue;
    const market = marketFor ? marketFor(item) : null;
    if (
      best === null ||
      severity > best.severity ||
      (severity === best.severity && market !== null && best.market === null)
    ) {
      best = { item, market, severity };
    }
  }
  return best ? { item: best.item, market: best.market } : null;
}

/** 처음 받은 목록은 기준선이라 세지 않는다. 그 뒤 새로 생긴 것만 앞에서부터 */
export function newArrivalItems(
  prevIds: ReadonlySet<string> | null,
  items: readonly ArrivalItem[],
  max: number = NEWS_NOTICE_MAX,
): ArrivalItem[] {
  if (prevIds === null) return [];
  const out: ArrivalItem[] = [];
  for (const item of items) {
    if (prevIds.has(item.id)) continue;
    out.push(item);
    if (out.length >= max) break;
  }
  return out;
}

/** 늘어난 수만 남긴다. 줄었거나 그대로면 null */
export function increasedCounts(
  prev: ArrivalDbCounts | null,
  next: ArrivalDbCounts,
): ArrivalDbCounts | null {
  if (prev === null) return null;
  const delta = {
    adsb: Math.max(0, Math.round(next.adsb) - Math.round(prev.adsb)),
    ais: Math.max(0, Math.round(next.ais) - Math.round(prev.ais)),
    firms: Math.max(0, Math.round(next.firms) - Math.round(prev.firms)),
  };
  if (delta.adsb === 0 && delta.ais === 0 && delta.firms === 0) return null;
  return delta;
}

export type ArrivalWatchState = { notice: ArrivalNotice | null };

let state: ArrivalWatchState = { notice: null };
let baselineIds: Set<string> | null = null;
let baselineCounts: ArrivalDbCounts | null = null;
let baselineAt: number | null = null;
let lastDbNoticeAt: number | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function show(notice: ArrivalNotice | null): void {
  state = { notice };
  if (expiryTimer != null) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
  if (notice !== null) {
    expiryTimer = setTimeout(() => {
      expiryTimer = null;
      if (state.notice === notice) {
        state = { notice: null };
        emit();
      }
    }, ARRIVAL_VISIBLE_MS);
  }
  emit();
}

/**
 * 화면 상태를 한 번 훑는다. 목록이 바뀔 때마다 부르면 되고, 처음 부른 한 번은 기준선만 세운다.
 * `now`는 테스트용 주입 자리.
 */
export function noteArrivalSnapshot(snapshot: ArrivalSnapshot, now: number = Date.now()): void {
  const ids = new Set(snapshot.news.map((item) => item.id));

  // 3초가 지난 한 줄은 다음 스냅샷이 왔을 때 먼저 치운다 — 타이머가 늦어도 오래 남지 않는다
  if (state.notice !== null && now - state.notice.at >= ARRIVAL_VISIBLE_MS) show(null);

  // 첫 스냅샷 — 기준선. 소리도 한 줄도 없다.
  if (baselineIds === null) {
    // 아직 아무것도 없는 화면은 기준선이 아니다. 첫 데이터가 와야 기준선을 세운다.
    const hasData =
      snapshot.news.length > 0 ||
      snapshot.db.adsb + snapshot.db.ais + snapshot.db.firms > 0;
    if (!hasData) return;
    baselineIds = ids;
    baselineCounts = { ...snapshot.db };
    baselineAt = now;
    return;
  }

  // 부팅 직후 첫 물결은 조용히 넘긴다(기준선만 갱신)
  if (baselineAt !== null && now - baselineAt < ARRIVAL_SETTLE_MS) {
    baselineIds = ids;
    baselineCounts = { ...snapshot.db };
    return;
  }

  const arrivals = newArrivalItems(baselineIds, snapshot.news);
  const dbDelta = increasedCounts(baselineCounts, snapshot.db);
  baselineIds = ids;
  baselineCounts = { ...snapshot.db };

  if (arrivals.length > 0) {
    show({ kind: "news", at: now, items: arrivals });
    // 화면 가장자리 번쩍 + 위쪽 배너 — 도착한 첫 건이 제목·발행처·좌표를 들고 간다.
    // 여러 건이 같이 왔으면 그중 «예측 마켓이 반응한» 건이 먼저다(규칙은 pickBannerArrival).
    const banner = pickBannerArrival(arrivals, snapshot.marketFor);
    if (banner) {
      // 날아갈 좌표는 내용에서 다시 맞춘다 — 출처가 준 좌표는 그대로, 추정 좌표는 내용에 맞는 곳으로
      const fallback =
        banner.item.lat != null && banner.item.lng != null
          ? { lat: banner.item.lat, lng: banner.item.lng }
          : null;
      const located = resolveBreakingAlertLocation({
        title: banner.item.title,
        text: banner.item.text ?? null,
        sourceCoords: banner.item.coordsFromSource === false ? null : fallback,
        fallback,
      });
      // 글로벌 탄도미사일·ICBM 발사 — 공식 국방부·군 발표 또는 Tier 1 교차확인일 때만 `ballistic_icbm` 분류로 올린다.
      // 국책·전략 인프라 투자는 분류를 capex로 바꿔 올린다 — 배지·테두리가 금색(gold)으로 간다.
      // 분류가 «타격»(strike)으로 확정된 속보는 그대로 둔다.
      const launch = assessGlobalBallisticLaunch([
        {
          title: banner.item.title,
          summary: banner.item.text ?? null,
          publisher: banner.item.source ?? null,
          trustTier: banner.item.trustTier ?? null,
          outletVetted: banner.item.outletVetted ?? null,
          verdict: banner.item.verdict ?? null,
          tier1Confirmed: banner.item.tier1Confirmed ?? null,
          independentCount: banner.item.independentCount ?? null,
        },
      ]);
      const category =
        banner.item.category === "strike"
          ? banner.item.category
          : launch?.allowed
            ? ("ballistic_icbm" as const)
            : isStrategicInvestmentFlash(banner.item.title, banner.item.text)
              ? ("capex" as const)
              : banner.item.category ?? null;
      // 소리는 배너(또는 가장자리 번쩍임)가 실제로 선 건에만 낸다. 랜딩 막이 덮고 있어 배너가 안 서면 조용히 둔다.
      const pushed = pushFlashAlert(
        {
          kind: "breaking",
          title: banner.item.title,
          text: banner.item.text ?? null,
          source: banner.item.source ?? null,
          category,
          market: banner.market,
          lat: located?.lat ?? banner.item.lat,
          lng: located?.lng ?? banner.item.lng,
          // 배너를 누르면 이 속보의 양피지 사건 파일을 연다 — 같은 글을 찾을 단서를 함께 싣는다
          newsId: banner.item.id,
          url: banner.item.url ?? null,
          publishedAt: banner.item.publishedAt ?? null,
          // 신뢰 출처 근거 — 에너지 Flash 게이트가 이 값으로 1차/신뢰 출처를 확인한다
          trustTier: banner.item.trustTier ?? null,
          outletVetted: banner.item.outletVetted ?? null,
          verdict: banner.item.verdict ?? null,
        },
        now,
      );
      // 소리는 경보 갈래대로 — 지정학은 4초 모스 «FLASH», 초긴급 지정학만 군용 비상경보를 겹쳐 울린다
      if (pushed) {
        playArrivalVoice(alertSoundFamily(pushed), {
          grade: "flash",
          nowMs: now,
          alertId: pushed.id,
          criticalMilitaryAlarm: isCriticalMilitaryAlarmAlert(pushed),
        });
      }
    } else {
      // 시황 기사이거나 경보까지는 아닌 소식은 배너가 없다. 한 줄 알림만 뜨므로 소리도 데이터 알림 수준으로 낮춘다.
      playArrivalTick(now);
    }
    return;
  }

  if (dbDelta && (lastDbNoticeAt == null || now - lastDbNoticeAt >= DB_NOTICE_COOLDOWN_MS)) {
    lastDbNoticeAt = now;
    show({ kind: "db", at: now, counts: dbDelta });
    playArrivalTick(now);
  }
}

export function getArrivalWatchState(): ArrivalWatchState {
  return state;
}

export function subscribeArrivalWatch(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetArrivalWatch(): void {
  if (expiryTimer != null) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
  state = { notice: null };
  baselineIds = null;
  baselineCounts = null;
  baselineAt = null;
  lastDbNoticeAt = null;
}

function trimTitle(title: string): string {
  const flat = title.replace(/\s+/g, " ").trim();
  if (flat.length <= NEWS_TITLE_MAX) return flat;
  return `${flat.slice(0, NEWS_TITLE_MAX - 1).trimEnd()}…`;
}

/** 한 줄 문구 — 화면과 화면 낭독기가 같은 글을 읽는다 */
export function arrivalNoticeText(notice: ArrivalNotice, lang: "ko" | "en"): string {
  const en = lang === "en";
  if (notice.kind === "news") {
    const first = notice.items[0];
    if (!first) return en ? "New flash" : "새 속보";
    const title = trimTitle(first.title);
    const rest = notice.items.length - 1;
    if (en) {
      return rest > 0 ? `New: ${title} +${rest}` : `New: ${title}`;
    }
    return rest > 0 ? `새 속보 · ${title} 외 ${rest}건` : `새 속보 · ${title}`;
  }

  const parts: string[] = [];
  if (notice.counts.adsb > 0) parts.push(en ? `+${notice.counts.adsb} aircraft` : `+${notice.counts.adsb} 항공기`);
  if (notice.counts.ais > 0) parts.push(en ? `+${notice.counts.ais} vessels` : `+${notice.counts.ais} 선박`);
  if (notice.counts.firms > 0) parts.push(en ? `+${notice.counts.firms} hotspots` : `+${notice.counts.firms} 열점`);
  return parts.join(" · ");
}
