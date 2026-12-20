/**
 * 원인 미상 선행 신호 → 후속 속보 교차확인 재알림 — 순수 판정 엔진.
 *
 * 이 서비스의 알림은 두 갈래다. 속보가 먼저 오고 시장이 반응하거나, 시장·물리 신호가 먼저
 * 움직이고 속보가 뒤늦게 붙는다. 뒤엣것은 «왜 움직였는지»를 그 순간 말해 줄 기사가 없어서
 * 한 번 뜨고 끝난다. 그 뒤에 원인일 수 있는 기사가 나와도 다시 알리지 않았다.
 *
 * 여기서는 «당시 연관 속보가 없던 신호»만 최대 12시간 대기열에 담아 두고, 새 속보가 들어올 때
 * 같은 사안(예측시장) 또는 같은 위치·사안(시설·열점·물리 경보)으로 엄격하게 걸리면
 * 한 번만 다시 알린다.
 *
 * 지키는 것
 *  - 인과를 단정하지 않는다. 문구는 «연관 가능성 (미확인)» «직접 인과는 아직 확인되지 않음»
 *    «평시 가동·별개 사안일 가능성 있음»으로만 말한다(UI·푸시 모두 같은 문구를 쓴다).
 *  - 시장 급변은 기존 `issueMatchOf`(수신함 딱지·배너와 같은 규칙)를 그대로 쓴다.
 *  - 에너지 시설 이상·NASA FIRMS 위성 열점은 «시설명·좌표 반경»만으로는 절대 울리지 않는다.
 *    폭발·화재·타격·가동중단·정전·누출 같은 실제 사건성/이상 키워드가 함께 있어야 한다.
 *    생산 확대·증설·실적·풀가동 같은 평시 기사(반도체 호황으로 공장이 돌아가는 등)는
 *    지명·시설명이 함께 나와도 통과하지 못한다.
 *  - 대기열은 `localStorage`에 남길 수 있는 모양 그대로다. 새로고침이 돼도 아직 안 울린
 *    신호는 남고, 한 번 울린 신호는 다시 울리지 않는다.
 *
 * React·네트워크·저장소에 기대지 않는 순수 함수만 둔다. 화면 연결은
 * `retroactiveFollowupStore`·`useRetroactiveFollowup`, 서버 푸시는 cron Worker가 같은 함수를 쓴다.
 */

import { issueMatchOf, prepareMarket } from "./polymarket/newsLinks";
import { haversineKm, ENERGY_FACILITIES } from "./energyAnomaly";

/* ── 상수 ─────────────────────────────────────────────────────── */

/** 선행 신호를 추적하는 최대 시간 — 이보다 오래된 신호는 대기열에서 버린다 */
export const RETRO_FOLLOWUP_TTL_MS = 12 * 60 * 60 * 1000;
/** 대기열에 두는 항목 상한(대기 + 발동 기록) */
export const RETRO_QUEUE_MAX = 24;
/** 속보 시각이 신호보다 이만큼 먼저여도 인정한다(시계·수집 지연) */
export const RETRO_SIGNAL_SKEW_MS = 60 * 1000;
/** 신호가 뜬 «당시» 이미 관련 속보가 있었는지 되짚는 창 — 배너 원인 탐색과 같은 12시간 */
export const RETRO_COVER_WINDOW_MS = 12 * 60 * 60 * 1000;
/** NASA FIRMS 열점을 «이상»으로 볼 최소 FRP(MW) — 에너지 시설 열점 경보의 critical과 같은 값 */
export const RETRO_FIRMS_MIN_FRP = 100;
/** FIRMS 열점이 이보다 오래전에 찍힌 화소면 새 신호로 담지 않는다 */
export const RETRO_FIRMS_RECENT_MS = 6 * 60 * 60 * 1000;
/** 한 번의 갱신에서 새로 보인 FIRMS 화소가 이보다 많으면 지도 이동으로 보고 담지 않는다 */
export const RETRO_FIRMS_BATCH_MAX = 12;
/** 반경 기본값(km) — 시설 이상·열점·UKMTO·비상 스쿽 */
export const RETRO_RADIUS_ENERGY = 50;
export const RETRO_RADIUS_SEISMIC = 80;
export const RETRO_RADIUS_FIRMS = 50;
export const RETRO_RADIUS_UKMTO = 120;
export const RETRO_RADIUS_SQUAWK = 150;

/* ── 타입 ─────────────────────────────────────────────────────── */

export type RetroSignalKind = "market" | "energy" | "firms" | "physical";
export type RetroMoveDirection = "spike" | "drop";
/** 어떤 사건성 키워드를 요구할지 */
export type RetroEventGroup = "market" | "incident" | "seismic" | "maritime" | "aviation";
/** 두 기록의 관계 표기 — 인과 단정 없이 어느 문구를 쓸지 */
export type RetroRelation = "signal_followup" | "same_area";
export type RetroCopyLang = "ko" | "en";

export type RetroMarketSpec = {
  id: string;
  question: string;
  eventTitle: string;
  tags: string;
};

/** 속보 확인 상태 — `news/flashVerdict.ts`의 네 칸과 같은 말이다 */
export type RetroNewsVerdict = "confirmed" | "likely" | "solo" | "nodata";

/**
 * 후속 속보의 검증 근거. 교차확인 Flash 배너는 **이 근거가 검증된 속보에만** 선다.
 *  - verdict: 확인(confirmed)·유력(likely)·단독(solo)·자료 없음(nodata)
 *  - tier1Confirmed: 같은 사안을 1등급 매체가 함께 보도했는가
 *  - verified: API가 검증된 매체 목록(`verified`, trustTier 1~2)에서 준 속보인가
 * 옛 저장 기록엔 없을 수 있다 — 없으면 검증되지 않은 것으로 보고 Flash를 띄우지 않는다.
 */
export type RetroNewsVerificationFields = {
  verdict?: RetroNewsVerdict | null;
  tier1Confirmed?: boolean | null;
  independentCount?: number | null;
  trustTier?: 1 | 2 | 3 | number | null;
  outletVetted?: boolean | null;
  verified?: boolean | null;
};

export type RetroFollowupNews = RetroNewsVerificationFields & {
  id: string | null;
  title: string;
  source: string | null;
  /** epoch ms */
  at: number;
  url: string | null;
  publishedAt: string | null;
  /** 매칭에 쓴 글(제목·요약·본문) — 인사이트가 사건 키워드를 뽑는다. 없으면 키워드만 생략 */
  text?: string | null;
  lat?: number | null;
  lng?: number | null;
};

export type RetroFollowupEntry = {
  id: string;
  kind: RetroSignalKind;
  eventGroup: RetroEventGroup;
  /** 예: "아무아이 정유 고열점 36.7MW" · "'호르무즈 봉쇄' 확률 +8.2%p 급등" */
  titleKo: string;
  titleEn: string;
  /** 신호 출처 — "Polymarket" · "NASA FIRMS" · "UKMTO" · "ADS-B" … */
  provider: string | null;
  /** 신호가 알림으로 떴던 시각(epoch ms) */
  signaledAt: number;
  lat: number | null;
  lng: number | null;
  sourceUrl: string | null;
  /** 시장 급변 매칭용 — `prepareMarket`에 그대로 넣는다 */
  market: RetroMarketSpec | null;
  /** 시설명·지명 별칭(소문자) */
  aliases: string[];
  /** 좌표 반경 매칭(km) */
  radiusKm: number | null;
  /** 예측시장 급변 방향 — 인사이트가 «상승/하락»을 말할 근거. 옛 저장 기록엔 없다 */
  moveDirection?: RetroMoveDirection | null;
  /** 예측시장 확률 변화(0.082 = +8.2%p) — 없으면 숫자를 빼고 말한다 */
  moveDelta?: number | null;
  status: "pending" | "fired";
  firedAt: number | null;
  firedNewsId: string | null;
  firedNews: RetroFollowupNews | null;
};

/** 새 속보 한 건 — `bannerArrivals`·`/api/news-stream` 어느 쪽에서도 같은 모양으로 만든다 */
export type RetroNewsItem = RetroNewsVerificationFields & {
  id: string;
  title: string;
  /** 매칭 글 — 제목·본문·원문을 합친 것 */
  text: string;
  /** epoch ms */
  at: number;
  source: string | null;
  url: string | null;
  lat: number | null;
  lng: number | null;
  publishedAt?: string | null;
};

export type RetroFollowupMatch = {
  entry: RetroFollowupEntry;
  news: RetroFollowupNews;
};

/* ── 문구 (화면·인박스·푸시가 같은 글을 쓴다) ─────────────────── */

export const RETRO_COPY = {
  badge: { ko: "후속 교차확인", en: "FOLLOW-UP CHECK" },
  signalLabel: { ko: "선행 신호", en: "EARLIER SIGNAL" },
  newsLabel: { ko: "후속 속보", en: "FOLLOW-UP REPORT" },
  relation: {
    signal_followup: {
      ko: "후속 속보와 연관 가능성 (미확인)",
      en: "Possible link (unconfirmed)",
    },
    same_area: {
      ko: "같은 지역·시간창 보도 — 직접 인과는 아직 확인되지 않음",
      en: "Same area and time window — direct cause not confirmed",
    },
  },
  caveat: {
    ko: "평시 가동·별개 사안일 가능성 있음",
    en: "Could be routine operation or an unrelated event",
  },
  openOriginal: { ko: "원문 열기", en: "Open original" },
  openCrossCheck: { ko: "지구본에서 교차확인", en: "Cross-check on globe" },
  sectionTitle: { ko: "후속 교차확인", en: "Follow-up cross-check" },
  sectionEmpty: {
    ko: "아직 포착된 후속 교차확인 기록이 없습니다.",
    en: "No follow-up cross-checks recorded yet.",
  },
} as const;

/* ── «왜 연관됐을 가능성이 있는지» 1줄 인사이트 ─────────────────── */

/**
 * 인사이트는 LLM 없이 «이미 가진 값»만 조합해 만든다.
 *  - 시간차: 선행 신호 시각과 후속 속보 시각의 차이
 *  - 거리: 양쪽 좌표가 다 있을 때만(haversine) — 없으면 거리 문구를 통째로 생략
 *  - 키워드: 후속 속보 글에서 실제로 걸린 사건성 단어
 *  - 방향·변동폭: 예측시장 급변 기록에 있던 값
 *  - 해역·기체: UKMTO 지명 별칭·항공기 콜사인이 글에 걸렸을 때만
 * 없는 값은 지어내지 않는다. 문장은 «가능성» 어조로만 끝난다.
 */
export type RetroInsightEntry = Pick<
  RetroFollowupEntry,
  "kind" | "eventGroup" | "signaledAt" | "titleKo" | "titleEn" | "lat" | "lng" | "aliases" | "radiusKm"
> &
  Partial<Pick<RetroFollowupEntry, "moveDirection" | "moveDelta">>;

export type RetroInsightNews = Pick<RetroFollowupNews, "title" | "at"> &
  Partial<Pick<RetroFollowupNews, "text" | "lat" | "lng">>;

const INSIGHT_HANGUL_RE = /[가-힣]/;
const PLACE_LOWER_WORDS = new Set(["of", "the", "and", "el", "al", "de", "la"]);

function titleCasePlace(raw: string): string {
  return raw
    .split(/\s+/)
    .filter(Boolean)
    .map((word, i) =>
      i > 0 && PLACE_LOWER_WORDS.has(word.toLowerCase())
        ? word.toLowerCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(" ");
}

/** 선행 신호와 후속 속보 사이의 시간차 — 1분 미만이면 빈 문자열(문장에서 생략) */
export function formatRetroGap(ms: number, en: boolean): string {
  if (!Number.isFinite(ms) || ms < 60_000) return "";
  const totalMinutes = Math.round(ms / 60_000);
  if (totalMinutes < 60) return en ? `${totalMinutes}m` : `${totalMinutes}분`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (en) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return m > 0 ? `${h}시간 ${m}분` : `${h}시간`;
}

/** 두 기록 사이 거리(km) — 어느 한쪽이라도 좌표가 없으면 null */
function insightDistanceKm(
  entry: Pick<RetroFollowupEntry, "lat" | "lng">,
  news: Partial<Pick<RetroFollowupNews, "lat" | "lng">>,
): number | null {
  const lat = finiteCoord(entry.lat);
  const lng = finiteCoord(entry.lng);
  const nLat = finiteCoord(news.lat ?? null);
  const nLng = finiteCoord(news.lng ?? null);
  if (lat == null || lng == null || nLat == null || nLng == null) return null;
  const km = haversineKm(lat, lng, nLat, nLng);
  return Number.isFinite(km) ? km : null;
}

/** 거리 표기 — 10km 안이면 소수 한 자리(「4.2」), 그 위는 정수(「42」) */
export function formatRetroDistanceKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) return "";
  if (km < 10) {
    const one = Math.round(km * 10) / 10;
    return Number.isInteger(one) ? String(one) : one.toFixed(1);
  }
  return String(Math.round(km));
}

function matchedAliasList(aliases: readonly string[], text: string): string[] {
  const flat = text.toLowerCase();
  const out: string[] = [];
  for (const raw of aliases) {
    const alias = raw.trim().toLowerCase();
    if (alias.length < 2) continue;
    if (flat.includes(alias)) out.push(alias);
  }
  return out;
}

/** 해역·지명 별칭이 글에 걸렸으면 화면 언어에 맞는 이름으로 — 「아덴만」/「Gulf of Aden」 */
function matchedPlaceDisplay(aliases: readonly string[], text: string, en: boolean): string | null {
  const hits = matchedAliasList(aliases, text);
  if (hits.length === 0) return null;
  const hit = hits[0];
  const row =
    PLACE_ALIAS_TABLE.find((r) =>
      r.aliases.some((a) => {
        const lower = a.toLowerCase();
        return lower === hit || hit.includes(lower);
      }),
    ) ?? null;
  if (row) {
    const want = row.aliases.find((a) => (en ? !INSIGHT_HANGUL_RE.test(a) : INSIGHT_HANGUL_RE.test(a)));
    if (want) return en ? titleCasePlace(want) : want;
  }
  if (!en) return hit;
  return INSIGHT_HANGUL_RE.test(hit) ? hit : titleCasePlace(hit);
}

function moveInfoOf(entry: RetroInsightEntry): {
  direction: "spike" | "drop" | null;
  deltaText: string | null;
} {
  const direction =
    entry.moveDirection === "spike" || entry.moveDirection === "drop" ? entry.moveDirection : null;
  const delta =
    typeof entry.moveDelta === "number" && Number.isFinite(entry.moveDelta) ? entry.moveDelta : null;
  if (direction || delta != null) {
    return { direction, deltaText: delta != null ? formatDeltaPp(delta) : null };
  }
  // 옛 저장 기록 — 제목이 남아 있으면 거기서 방향·변동폭을 읽는다
  const m = /([+-]?\d+(?:\.\d+)?%p)\s*(급등|급락|surge|drop)/i.exec(
    `${entry.titleKo ?? ""} ${entry.titleEn ?? ""}`,
  );
  if (!m) return { direction: null, deltaText: null };
  return { direction: /급등|surge/i.test(m[2]) ? "spike" : "drop", deltaText: m[1] };
}

function keywordForLang(keyword: string | null, en: boolean): string | null {
  if (!keyword) return null;
  if (en && /^[A-Za-z][A-Za-z\s-]*$/.test(keyword)) return keyword.toLowerCase();
  return keyword;
}

/**
 * «왜 연관됐을 가능성이 있는지» 1줄 — 결정론적, 같은 입력이면 늘 같은 문장.
 * 한국어·영어 모두 «가능성» 어조로 끝나고, 없는 숫자·이름은 문장에서 빠진다.
 */
export function buildRetroInsight(entry: RetroInsightEntry, news: RetroInsightNews, en = false): string {
  const gap = formatRetroGap(news.at - entry.signaledAt, en);
  const matchText =
    typeof news.text === "string" && news.text.trim()
      ? news.text
      : typeof news.title === "string"
        ? news.title
        : "";

  if (entry.kind === "market") {
    const { direction, deltaText } = moveInfoOf(entry);
    if (en) {
      const verb = direction === "spike" ? "rose" : direction === "drop" ? "fell" : "moved";
      const delta = deltaText ? ` ${deltaText}` : "";
      const when = gap ? `${gap} before` : "ahead of";
      return `Market odds ${verb}${delta} ${when} the same-issue report — some field information or early positioning may have been priced in first.`;
    }
    const delta = deltaText ? `${deltaText} ` : "";
    const move = direction === "spike" ? "상승한" : direction === "drop" ? "하락한" : "움직인";
    const when = gap ? `${gap} 먼저 ` : "먼저 ";
    return `시장 확률이 ${when}${delta}${move} 뒤 같은 사안 보도가 나와, 일부 현장 정보나 선행 매수가 먼저 반영됐을 가능성이 있습니다.`;
  }

  const distKm = insightDistanceKm(entry, news);
  const distText = distKm != null ? formatRetroDistanceKm(distKm) : null;
  const keyword = keywordForLang(matchRetroEventKeyword(entry.eventGroup, matchText, en ? "en" : "ko"), en);

  if (entry.kind === "energy" || entry.kind === "firms") {
    const aliasMatched = matchedAliasList(entry.aliases, matchText).length > 0;
    if (en) {
      const subject =
        entry.kind === "firms"
          ? "satellite hotspot"
          : entry.eventGroup === "seismic"
            ? "seismic reading"
            : "thermal hotspot";
      const kw = keyword ? ` mentioning '${keyword}'` : "";
      const later = gap ? ` ${gap} later` : "";
      const whereWord = entry.kind === "firms" ? "location" : "facility";
      if (distText != null) {
        return `Within ${distText}km of the same ${whereWord}, a report${kw} appeared${later} — the earlier ${subject} may have been an early anomaly signal.`;
      }
      if (aliasMatched) {
        return `A report about the same ${whereWord}${kw} appeared${later} — the earlier ${subject} may have been an early anomaly signal.`;
      }
      return `A report${kw} appeared${later} — the earlier ${subject} may have been an early anomaly signal.`;
    }
    const subject =
      entry.kind === "firms" ? "위성 열점" : entry.eventGroup === "seismic" ? "지진 관측" : "열점";
    const report = keyword ? `'${keyword}' 보도가` : "관련 보도가";
    const tail = `나와, 앞선 ${subject}이 초기 이상 신호였을 가능성이 있습니다.`;
    if (distText != null) {
      const where = entry.kind === "firms" ? "같은 지점" : "같은 시설";
      return `${where} 반경 ${distText}km 안에서${gap ? ` ${gap} 뒤` : ""} ${report} ${tail}`;
    }
    if (aliasMatched) {
      return `${gap ? `${gap} 뒤 ` : ""}같은 시설을 언급한 ${report} ${tail}`;
    }
    return `${gap ? `${gap} 뒤 ` : ""}${report} ${tail}`;
  }

  // 물리 경보 — UKMTO 해상 사건 / 항공기 7700 비상 스쿽
  const maritime = entry.eventGroup === "maritime";
  if (en) {
    const kw = keyword ? ` mentioning '${keyword}'` : "";
    let where = "";
    if (maritime) {
      const place = matchedPlaceDisplay(entry.aliases, matchText, true);
      if (distText != null && place) {
        where = ` within ${distText}km of the signal in the same waters (${place})`;
      } else if (distText != null) {
        where = ` within ${distText}km of the signal`;
      } else if (place) {
        where = ` in the same waters (${place})`;
      }
    } else {
      const aircraftHit = matchedAliasList(entry.aliases, matchText)[0] ?? null;
      const aircraft = aircraftHit ? aircraftHit.toUpperCase() : null;
      if (distText != null && aircraft) {
        where = ` within ${distText}km of the signal and matching aircraft ${aircraft}`;
      } else if (distText != null) {
        where = ` within ${distText}km of the signal`;
      } else if (aircraft) {
        where = ` matching aircraft ${aircraft}`;
      }
    }
    const when = gap ? ` ${gap} later` : "";
    return `A report${kw} appeared${when}${where} — possibly the same incident.`;
  }
  const report = keyword ? `'${keyword}' 속보가` : "관련 속보가";
  const parts: string[] = [];
  if (maritime) {
    const place = matchedPlaceDisplay(entry.aliases, matchText, false);
    if (distText != null) parts.push(`신호 포착 지점 ${distText}km 안`);
    if (place) parts.push(`같은 해역(${place})`);
  } else {
    const aircraftHit = matchedAliasList(entry.aliases, matchText)[0] ?? null;
    if (distText != null) parts.push(`신호 지점 ${distText}km 안`);
    if (aircraftHit) parts.push(`같은 기체(${aircraftHit.toUpperCase()})`);
  }
  const head = [parts.length > 0 ? `${parts.join("·")}에서` : "", gap ? `${gap} 뒤` : ""]
    .filter(Boolean)
    .join(" ");
  return `${head ? `${head} ` : ""}${report} 올라와, 동일 사안일 가능성이 있습니다.`;
}

export function retroRelationOf(entry: Pick<RetroFollowupEntry, "kind">): RetroRelation {
  return entry.kind === "market" ? "signal_followup" : "same_area";
}

/** 신호 갈래 이름 — 배지·인박스·푸시 제목에 쓴다 */
export function retroKindLabel(entry: Pick<RetroFollowupEntry, "kind" | "eventGroup">, en: boolean): string {
  switch (entry.kind) {
    case "market":
      return en ? "Prediction market move" : "예측시장 급변";
    case "energy":
      return en ? "Energy facility anomaly" : "에너지 시설 이상신호";
    case "firms":
      return en ? "Satellite hotspot anomaly" : "위성 열점 이상";
    case "physical":
      return entry.eventGroup === "maritime"
        ? en
          ? "UKMTO maritime incident"
          : "UKMTO 해상 사건"
        : en
          ? "Aircraft emergency signal"
          : "항공기 비상신호";
    default:
      return en ? "Earlier signal" : "선행 신호";
  }
}

/** "2시간 전" 꼴의 짧은 경과 시간 */
export function retroAgo(at: number, now: number, en: boolean): string {
  if (!Number.isFinite(at) || !Number.isFinite(now)) return "";
  const diff = Math.max(0, now - at);
  if (diff < 60_000) return en ? "just now" : "방금 전";
  if (diff < 3_600_000) {
    const m = Math.floor(diff / 60_000);
    return en ? `${m}m ago` : `${m}분 전`;
  }
  const h = Math.floor(diff / 3_600_000);
  if (h < 24) return en ? `${h}h ago` : `${h}시간 전`;
  const d = Math.floor(h / 24);
  return en ? `${d}d ago` : `${d}일 전`;
}

/** ① 원래 언제 무슨 신호가 떴는지 — "2시간 전 · 아무아이 정유 고열점 36.7MW" */
export function formatRetroSignalLine(
  entry: Pick<RetroFollowupEntry, "signaledAt" | "titleKo" | "titleEn">,
  now: number,
  en: boolean,
): string {
  const title = en ? entry.titleEn : entry.titleKo;
  const ago = retroAgo(entry.signaledAt, now, en);
  return ago ? `${ago} · ${title}` : title;
}

/** ② 후속 속보의 출처·시각 줄 — "Reuters · 12분 전" */
export function formatRetroNewsSource(
  news: Pick<RetroFollowupNews, "source" | "at">,
  now: number,
  en: boolean,
): string {
  const ago = retroAgo(news.at, now, en);
  return [news.source, ago].filter(Boolean).join(" · ");
}

function trimForPush(text: string, max = 90): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

/**
 * 웹 푸시 제목·본문 — 인과를 단정하지 않고 «연관 가능성(미확인)»임을 본문에 분명히 적는다.
 * 화면 배너·인박스와 같은 문구(`RETRO_COPY`)를 쓴다.
 */
export function composeRetroPushMessage(
  entry: RetroInsightEntry,
  news: RetroFollowupNews,
  lang: RetroCopyLang,
  now: number = news.at,
): { title: string; body: string } {
  const en = lang === "en";
  const relation = RETRO_COPY.relation[retroRelationOf(entry)][en ? "en" : "ko"];
  const caveat = RETRO_COPY.caveat[en ? "en" : "ko"];
  const insight = buildRetroInsight(entry, news, en);
  const signalLine = formatRetroSignalLine(entry, now, en);
  const source = news.source ? ` (${news.source})` : "";
  const title = en
    ? `Follow-up check · ${retroKindLabel(entry, true)}`
    : `후속 교차확인 · ${retroKindLabel(entry, false)}`;
  const body = en
    ? `${signalLine}. New: ${trimForPush(news.title)}${source} — ${insight} ${relation}. ${caveat}.`
    : `${signalLine}. 방금: ${trimForPush(news.title)}${source} — ${insight} ${relation}. ${caveat}.`;
  return { title, body };
}

/* ── 사건성/이상 키워드 (오탐 방지) ───────────────────────────── */

/**
 * 영어 사건성 패턴 — «주체만 스치는» 일반 기사(생산·증설·실적·시장 전망)를 막으려고
 * 실제 사건·이상만 뜻하는 꼴만 넣는다. `fires?`는 `ceasefire`에 걸리지 않고(`\b`),
 * `strike`는 «strike a deal» «labor strike»에 걸리지 않게 «공습·드론/미사일 타격·…에 대한 타격»만 받는다.
 */
const INCIDENT_EN: readonly RegExp[] = [
  /\bexplosions?\b/i,
  /\bblasts?\b/i,
  /\bfires?\b/i,
  /\bblazes?\b/i,
  /\bburning\b/i,
  /\b(air ?strikes?|drone strikes?|missile strikes?|military strikes?|strikes? on)\b/i,
  /\battack(s|ed|ing)?\b/i,
  /\bshelling\b/i,
  /\bbombardments?\b/i,
  /\bmissiles?\b/i,
  /\bdrone (attack|strike|hit|incident)s?\b/i,
  /\b(shut ?down|shutdowns?)\b/i,
  /\boutages?\b/i,
  /\bhalt(ed|s)?\b/i,
  /\bblackouts?\b/i,
  /\bleaks?\b/i,
  /\bspills?\b/i,
  /\bevacuat(e|ed|es|ion|ions)\b/i,
  /\bdamag(e|ed|es)\b/i,
  /\bdestroy(ed|s)?\b/i,
  /\bstruck\b/i,
  /\bsabotage\b/i,
  /\btargeted\b/i,
];

/** 한국어 사건성 키워드 — `공격적 투자`·`실적 타격` 같은 비물리 표현은 따로 걸러낸다 */
const INCIDENT_KO: readonly RegExp[] = [
  /폭발/,
  /화재/,
  /불길/,
  /산불/,
  /방화/,
  /폭탄/,
  /폭격/,
  /피격/,
  /미사일/,
  /공격(?!적)/,
  /타격(?!적)/,
  /가동\s*중단/,
  /가동중단/,
  /운영\s*중단/,
  /운영중단/,
  /조업\s*중단/,
  /조업중단/,
  /생산\s*중단/,
  /생산중단/,
  /정전/,
  /누출/,
  /대피/,
  /드론\s*(공격|타격|피격|폭격|급습)/,
];

const SEISMIC_EN: readonly RegExp[] = [/\bearthquakes?\b/i, /\bquakes?\b/i, /\btremors?\b/i];
const SEISMIC_KO: readonly RegExp[] = [/지진/, /진앙/, /진원/];

const MARITIME_EN: readonly RegExp[] = [
  /\bhijack(ed|ing|ers?)?\b/i,
  /\bpiracy\b/i,
  /\bpirates?\b/i,
  /\bboarded\b/i,
  /\bseized\b/i,
  /\bvessels?\b/i,
  /\bships?\b/i,
  /\btankers?\b/i,
];

const MARITIME_KO: readonly RegExp[] = [/나포/, /피랍/, /선박/, /유조선/, /해상\s*공격/];

const AVIATION_EN: readonly RegExp[] = [
  /\bemergenc(y|ies)\b/i,
  /\bmayday\b/i,
  /\bsquawk\b/i,
  /\b7700\b/,
  /\b7600\b/,
  /\b7500\b/,
  /\bemergency landing\b/i,
  /\bdivert(ed|ing)?\b/i,
  /\bcrash(ed|es|ing)?\b/i,
];

const AVIATION_KO: readonly RegExp[] = [/비상\s*착륙/, /비상\s*신호/, /회항/, /추락/, /스쿽크|스쿼크/, /조난/];

const EVENT_GROUP_KEYWORDS: Record<
  Exclude<RetroEventGroup, "market">,
  { en: readonly RegExp[]; ko: readonly RegExp[] }
> = {
  incident: { en: INCIDENT_EN, ko: INCIDENT_KO },
  seismic: { en: [...INCIDENT_EN, ...SEISMIC_EN], ko: [...INCIDENT_KO, ...SEISMIC_KO] },
  maritime: { en: [...INCIDENT_EN, ...MARITIME_EN], ko: [...INCIDENT_KO, ...MARITIME_KO] },
  aviation: { en: [...INCIDENT_EN, ...AVIATION_EN], ko: [...INCIDENT_KO, ...AVIATION_KO] },
};

/**
 * 부정·유보 표현이 바로 앞에 붙으면 사건이 아닌 것으로 본다.
 * "가동 중단 없이 풀가동", "no shutdown", "폭발 우려" 같은 표현을 사건으로 읽지 않기 위해서다.
 */
const NEGATION_BEFORE_RE =
  /(없이|없는|않은|않고|아닌|부인|우려|가능성|no|not|without|denied|denies|ruled out|unlikely)\s*$/i;
/** "가동 중단 없이" "폭발 우려 일축"처럼 바로 뒤에 부정·유보가 붙는 꼴 */
const NEGATION_AFTER_RE =
  /^\s*(?:은|는|이|가|도|의|을|를|에|에서|으로|로|과|와)?\s*(?:없이|없는|없다|않은|않고|않았다|우려|가능성|일축|부인|아닌|아니다|was ruled out|ruled out|denied|not confirmed|unlikely|reports? of)/i;

/**
 * 부정·유보가 붙지 않은 첫 일치를 원문 그대로 돌려준다… 글에 실제 사건성/이상 키워드가 있는지,
 * 있다면 어떤 단어로 걸렸는지(인사이트가 «'화재' 보도»처럼 인용한다)를 한 번에 본다.
 * 소문자로 맞춘 글을 넣는다.
 */
function findWithoutNegation(text: string, re: RegExp): string | null {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  const global = new RegExp(re.source, flags.includes("i") ? flags : `${flags}i`);
  let m: RegExpExecArray | null;
  while ((m = global.exec(text)) !== null) {
    const before = text.slice(Math.max(0, m.index - 20), m.index).toLowerCase();
    const after = text
      .slice(m.index + m[0].length, m.index + m[0].length + 24)
      .toLowerCase();
    if (!NEGATION_BEFORE_RE.test(before) && !NEGATION_AFTER_RE.test(after)) return m[0];
    if (m[0].length === 0) global.lastIndex += 1;
  }
  return null;
}

/**
 * 글에 걸린 사건성/이상 키워드 하나 — 원문 표기 그대로. 걸린 게 없으면 null.
 * 키워드 순서는 패턴 배열 순서를 따른다(«폭발·화재»면 «폭발»).
 */
export function matchRetroEventKeyword(
  eventGroup: RetroEventGroup,
  text: string,
  prefer: RetroCopyLang = "ko",
): string | null {
  if (eventGroup === "market") return null;
  if (typeof text !== "string" || !text.trim()) return null;
  const group = EVENT_GROUP_KEYWORDS[eventGroup];
  // 화면 언어와 같은 말로 인용한다 — 한·영 제목이 섞인 글에서는 해당 언어 키워드를 먼저 찾는다
  const patterns = prefer === "en" ? [group.en, group.ko] : [group.ko, group.en];
  for (const list of patterns) {
    for (const re of list) {
      const hit = findWithoutNegation(text, re);
      if (hit) return hit.trim();
    }
  }
  return null;
}

/**
 * 글에 실제 사건성/이상 키워드가 있는가 — 일반 생산·증설·실적 기사는 여기서 false다.
 * 소문자로 맞춘 글을 넣는다.
 */
export function hasRetroEventKeyword(eventGroup: RetroEventGroup, text: string): boolean {
  return matchRetroEventKeyword(eventGroup, text) != null;
}

/* ── 대기열 ───────────────────────────────────────────────────── */

function finiteCoord(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * 오래된 항목을 버리고 상한에 맞춘다.
 *  - 아직 안 울린 신호(pending): 신호가 뜬 뒤 12시간까지
 *  - 울린 기록(fired): 울린 뒤 12시간까지 — 인박스에 남겨 두는 시간이다
 */
export function pruneRetroQueue(
  queue: readonly RetroFollowupEntry[],
  now: number,
): RetroFollowupEntry[] {
  const kept = queue.filter((entry) => {
    if (!entry || typeof entry.id !== "string" || !entry.id) return false;
    if (!Number.isFinite(entry.signaledAt)) return false;
    if (entry.status === "fired") {
      const base = Number.isFinite(entry.firedAt ?? NaN) ? (entry.firedAt as number) : entry.signaledAt;
      return now - base <= RETRO_FOLLOWUP_TTL_MS && base - now <= RETRO_FOLLOWUP_TTL_MS;
    }
    return now - entry.signaledAt <= RETRO_FOLLOWUP_TTL_MS && entry.signaledAt - now <= RETRO_FOLLOWUP_TTL_MS;
  });
  const sorted = [...kept].sort((a, b) => b.signaledAt - a.signaledAt);
  return sorted.slice(0, RETRO_QUEUE_MAX);
}

/** 새 선행 신호를 대기열에 넣는다. 같은 id가 이미 있으면(대기든 발동이든) 그대로 둔다 */
export function enqueueRetroSignal(
  queue: readonly RetroFollowupEntry[],
  entry: RetroFollowupEntry,
  now: number,
): RetroFollowupEntry[] {
  const pruned = pruneRetroQueue(queue, now);
  if (pruned.some((existing) => existing.id === entry.id)) return pruned;
  const fresh: RetroFollowupEntry = {
    ...entry,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
  return pruneRetroQueue([fresh, ...pruned], now);
}

/* ── 매칭 ─────────────────────────────────────────────────────── */

function aliasHit(aliases: readonly string[], text: string): boolean {
  for (const raw of aliases) {
    const alias = raw.trim().toLowerCase();
    if (alias.length < 2) continue;
    if (text.includes(alias)) return true;
  }
  return false;
}

function coordHit(entry: RetroFollowupEntry, news: RetroNewsItem): boolean {
  const lat = finiteCoord(entry.lat);
  const lng = finiteCoord(entry.lng);
  const nLat = finiteCoord(news.lat);
  const nLng = finiteCoord(news.lng);
  const radius = finiteCoord(entry.radiusKm);
  if (lat == null || lng == null || nLat == null || nLng == null || radius == null) return false;
  return haversineKm(lat, lng, nLat, nLng) <= radius;
}

/**
 * 이 속보가 이 선행 신호의 «후속»인가 — 순수 판정.
 *
 *  - 시장: 기존 `issueMatchOf`(주체 + 행위어, 직함 제외)를 그대로 쓴다.
 *  - 시설·열점·물리 경보: (시설명·지명 별칭 또는 좌표 반경) AND 사건성/이상 키워드.
 *    둘 중 하나만 맞으면 통과하지 않는다 — 시설 이름이 스쳐 지나가는 생산·실적 기사,
 *    사건 키워드만 있고 먼 곳 이야기인 기사 둘 다 막힌다.
 *  - 속보 시각은 신호 시각보다 뒤여야 한다(`allowEarlierMs`로 좁게 허용).
 */
export function retroFollowupMatch(
  entry: RetroFollowupEntry,
  news: RetroNewsItem,
  now: number,
  options: { allowEarlierMs?: number } = {},
): boolean {
  if (entry.status === "fired") return false;
  if (!news || typeof news.id !== "string" || !news.id) return false;
  if (!Number.isFinite(news.at)) return false;
  const allowEarlier = options.allowEarlierMs ?? RETRO_SIGNAL_SKEW_MS;
  if (news.at < entry.signaledAt - allowEarlier) return false;
  if (news.at > now + 5 * 60_000) return false;
  const rawText = typeof news.text === "string" ? news.text : "";
  if (!rawText.trim()) return false;

  if (entry.kind === "market") {
    if (!entry.market) return false;
    const prepared = prepareMarket(entry.market);
    return issueMatchOf(rawText, prepared.signal) != null;
  }

  const text = rawText.toLowerCase();
  if (!hasRetroEventKeyword(entry.eventGroup, text)) return false;
  return aliasHit(entry.aliases, text) || coordHit(entry, news);
}

/**
 * 신호가 뜬 «당시» 이미 관련 속보가 있었는가 — 있으면 대기열에 넣지 않는다(기존 동작 유지).
 * 신호 시각 앞뒤 12시간 안의 속보를 같은 엄격 매칭으로 훑는다.
 */
export function hasRelatedNewsAtSignal(
  entry: RetroFollowupEntry,
  newsItems: readonly RetroNewsItem[],
  now: number,
): boolean {
  const probe: RetroFollowupEntry = { ...entry, status: "pending" };
  return newsItems.some((item) =>
    retroFollowupMatch(probe, item, now, { allowEarlierMs: RETRO_COVER_WINDOW_MS }),
  );
}

function isHttpUrl(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  const t = value.trim();
  if (!/^https?:\/\//i.test(t)) return false;
  try {
    const u = new URL(t);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * 이 후속 속보가 **검증된** 속보인가 — 교차확인 Flash로 올려도 되는지의 단일 기준.
 *
 * 막는 것
 *  - 제목·출처·시각·원문 주소(http/https) 중 하나라도 비면 근거가 없는 속보다.
 *  - `verdict`가 solo(단독 보도)·nodata(국영·당사자 발언만)면 미검증이다.
 *  - Tier 3(국영·당사자)는 Tier 1 교차확인이 있거나 confirmed일 때만 통과한다.
 *  - 데스크가 확인되지 않은 출처(`outletVetted === false`)와 `verified === false`는 막는다.
 *
 * 통과하는 것
 *  - verdict confirmed(독립 두 곳 이상 + Tier 1) 또는 tier1Confirmed.
 *  - likely이면서 독립 매체가 둘 이상(`independentCount >= 2`).
 *  - API가 검증 매체 목록에서 줬다(`verified === true`, trustTier 1~2).
 *  - 1등급 매체(trustTier 1)가 직접 보도했고 데스크 확인을 막지 않았다.
 * 그 밖의 경우(확인 정보가 아예 없는 LiveUA·전언·옛 기록)는 통과하지 않는다.
 */
export function isRetroNewsVerified(
  news:
    | (RetroNewsVerificationFields & {
        title?: string | null;
        source?: string | null;
        url?: string | null;
        at?: number | null;
      })
    | null
    | undefined,
): boolean {
  if (!news) return false;
  if (typeof news.title !== "string" || !news.title.trim()) return false;
  if (typeof news.source !== "string" || !news.source.trim()) return false;
  if (!isHttpUrl(news.url)) return false;
  if (typeof news.at !== "number" || !Number.isFinite(news.at)) return false;
  if (news.verified === false) return false;
  const verdict = news.verdict ?? null;
  if (verdict === "solo" || verdict === "nodata") return false;
  const tier = typeof news.trustTier === "number" && Number.isFinite(news.trustTier) ? news.trustTier : null;
  if (tier != null && tier >= 3) {
    return news.tier1Confirmed === true || verdict === "confirmed";
  }
  if (news.outletVetted === false) return false;
  if (verdict === "confirmed") return true;
  if (news.tier1Confirmed === true) return true;
  if (
    verdict === "likely" &&
    typeof news.independentCount === "number" &&
    Number.isFinite(news.independentCount) &&
    news.independentCount >= 2
  ) {
    return true;
  }
  if (news.verified === true) return tier == null || tier <= 2;
  if (tier === 1) return true;
  return false;
}

/**
 * 매칭 한 건이 Flash 배너로 올라가도 되는가.
 *  - 신호가 아직 pending이거나 발동하지 않았으면 안 된다.
 *  - 발동한 속보 id와 매칭 속보 id가 다르면 안 된다.
 *  - 후속 속보가 `isRetroNewsVerified`를 통과해야 한다.
 */
export function isRetroMatchVerified(match: RetroFollowupMatch | null | undefined): boolean {
  if (!match || !match.entry || !match.news) return false;
  if (match.entry.status !== "fired") return false;
  if (match.entry.firedNewsId && match.news.id && match.entry.firedNewsId !== match.news.id) return false;
  return isRetroNewsVerified(match.news);
}

function toFollowupNews(news: RetroNewsItem): RetroFollowupNews {
  return {
    id: textOrNull(news.id),
    title: news.title,
    source: textOrNull(news.source),
    at: news.at,
    url: textOrNull(news.url),
    publishedAt: textOrNull(news.publishedAt),
    // 인사이트가 키워드·거리를 말할 근거 — 저장 공간이 한정돼 있어 글은 600자만 남긴다
    text: typeof news.text === "string" && news.text.trim() ? news.text.slice(0, 600) : null,
    lat: finiteCoord(news.lat),
    lng: finiteCoord(news.lng),
    // 검증 근거 — 나중에 Flash 게이트가 이 값만 보고 판정한다
    verdict: news.verdict ?? null,
    tier1Confirmed: typeof news.tier1Confirmed === "boolean" ? news.tier1Confirmed : null,
    independentCount:
      typeof news.independentCount === "number" && Number.isFinite(news.independentCount)
        ? news.independentCount
        : null,
    trustTier: typeof news.trustTier === "number" && Number.isFinite(news.trustTier) ? news.trustTier : null,
    outletVetted: typeof news.outletVetted === "boolean" ? news.outletVetted : null,
    verified: typeof news.verified === "boolean" ? news.verified : null,
  };
}

/**
 * 대기 중인 신호들과 새로 들어온 속보를 맞춰 본다.
 * 한 신호는 첫로 걸린 속보 하나로 한 번만 발동한다(이미 발동한 신호는 다시 보지 않는다).
 */
export function scanRetroFollowups(
  queue: readonly RetroFollowupEntry[],
  newsItems: readonly RetroNewsItem[],
  now: number,
): { queue: RetroFollowupEntry[]; fired: RetroFollowupMatch[] } {
  const pruned = pruneRetroQueue(queue, now);
  const pending = pruned.filter((entry) => entry.status === "pending");
  if (pending.length === 0 || newsItems.length === 0) return { queue: pruned, fired: [] };

  const ordered = [...newsItems]
    .filter((item) => item && typeof item.id === "string" && item.id && Number.isFinite(item.at))
    .sort((a, b) => a.at - b.at);
  if (ordered.length === 0) return { queue: pruned, fired: [] };

  const firedById = new Map<string, RetroFollowupEntry>();
  const fired: RetroFollowupMatch[] = [];
  for (const entry of pending) {
    // 검증된 후속 속보에만 발동한다 — 미검증(pending·단독·Tier3·근거 누락) 속보는
    // 워치를 소모하지 않고 지나가며, 검증된 속보가 나중에 오면 그때 발동한다.
    const hit = ordered.find((item) => isRetroNewsVerified(item) && retroFollowupMatch(entry, item, now));
    if (!hit) continue;
    const nextEntry: RetroFollowupEntry = {
      ...entry,
      status: "fired",
      firedAt: now,
      firedNewsId: hit.id,
      firedNews: toFollowupNews(hit),
    };
    firedById.set(entry.id, nextEntry);
    fired.push({ entry: nextEntry, news: nextEntry.firedNews as RetroFollowupNews });
  }
  if (fired.length === 0) return { queue: pruned, fired: [] };
  return {
    queue: pruneRetroQueue(
      pruned.map((entry) => firedById.get(entry.id) ?? entry),
      now,
    ),
    fired,
  };
}

/* ── 별칭·제목 만들기 ─────────────────────────────────────────── */

const HAS_HANGUL_RE = /[가-힣]/;

const GENERIC_KO_RE =
  /(석유처리시설|정유·수출터미널|정유·터미널|정유·항만|석유·가스터미널|석유화학단지|해저케이블\s*거점|해저케이블|석유터미널|수출터미널|유로포트|나프토포르트|산업단지|원전|정유|LNG|석유항|터미널|항만|단지)/g;

const GENERIC_EN_RE =
  /\b(refinery|terminal|oil|gas|lng|npp|nuclear|power|plant|port|hub|landing|complex|industrial|petrochemical|subsea|cable|export|processing|&)\b/gi;

function cleanAlias(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().toLowerCase();
}

function pushAlias(out: Set<string>, raw: string): void {
  const alias = cleanAlias(raw);
  if (!alias) return;
  const min = HAS_HANGUL_RE.test(alias) ? 2 : 3;
  if (alias.length < min) return;
  out.add(alias);
}

/** 시설 이름에서 별칭을 만든다 — 전체 이름과 일반 수식어를 뗀 앞부분("아무아이", "Ras Tanura") */
export function facilityAliases(nameKo: string, nameEn: string): string[] {
  const out = new Set<string>();
  pushAlias(out, nameKo);
  pushAlias(out, nameEn);
  pushAlias(out, nameKo.replace(GENERIC_KO_RE, " "));
  pushAlias(out, nameEn.replace(GENERIC_EN_RE, " "));
  return [...out];
}

function formatDeltaPp(delta: number): string {
  const value = delta * 100;
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%p`;
}

function trimTitle(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

/* ── 신호 만들기 ──────────────────────────────────────────────── */

export type RetroMarketInput = {
  market: {
    id: string;
    question: string;
    eventTitle: string;
    tags: string;
    url?: string | null;
    focus?: { lat: number; lng: number } | null;
  };
  direction: "spike" | "drop";
  /** 확률 변화(0.082 = +8.2%p) */
  delta: number;
  /** 알림이 난 시각 */
  at: number;
  provider?: string;
};

/** 예측시장 급변 — 연관 속보가 없을 때만 대기열로 간다(부르는 쪽이 cause==null을 확인한다) */
export function marketFollowupEntry(input: RetroMarketInput): RetroFollowupEntry {
  const question = trimTitle(input.market.question, 46);
  const deltaText = formatDeltaPp(input.delta);
  const up = input.direction === "spike";
  const focus = input.market.focus;
  return {
    id: `market:${input.market.id}:${Math.round(input.at)}`,
    kind: "market",
    eventGroup: "market",
    titleKo: `${question} 확률 ${deltaText} ${up ? "급등" : "급락"}`,
    titleEn: `${question} odds ${deltaText} ${up ? "surge" : "drop"}`,
    provider: input.provider ?? "Polymarket",
    signaledAt: input.at,
    lat: finiteCoord(focus?.lat),
    lng: finiteCoord(focus?.lng),
    sourceUrl: textOrNull(input.market.url),
    market: {
      id: input.market.id,
      question: input.market.question,
      eventTitle: input.market.eventTitle,
      tags: input.market.tags,
    },
    aliases: [],
    radiusKm: null,
    moveDirection: input.direction,
    moveDelta: Number.isFinite(input.delta) ? input.delta : null,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
}

export type RetroEnergyInput = {
  id: string;
  kind: "seismic" | "thermal";
  facilityId: string;
  facilityNameKo: string;
  facilityName: string;
  facilityType: string;
  countryCode: string;
  severity: "critical" | "warning";
  magnitudeOrFrp: number;
  distanceKm: number;
  lat: number;
  lng: number;
  eventLat?: number;
  eventLng?: number;
  occurredAt?: string;
  sourceUrl?: string;
};

/** 에너지 시설 이상신호 — 시설명·좌표 반경으로만 «위치»를 보고, 사건성 키워드가 있어야 울린다 */
export function energyAnomalyEntry(anomaly: RetroEnergyInput, now: number): RetroFollowupEntry {
  const thermal = anomaly.kind === "thermal";
  const value = Number.isFinite(anomaly.magnitudeOrFrp) ? anomaly.magnitudeOrFrp : 0;
  const valueText = thermal
    ? `${Math.round(value * 10) / 10}MW`
    : `M${Math.round(value * 10) / 10}`;
  return {
    id: `energy:${anomaly.id}`,
    kind: "energy",
    eventGroup: thermal ? "incident" : "seismic",
    titleKo: thermal
      ? `${anomaly.facilityNameKo} 고열점 ${valueText}`
      : `${anomaly.facilityNameKo} 주변 지진 ${valueText} (${Math.round(anomaly.distanceKm)}km)`,
    titleEn: thermal
      ? `${anomaly.facilityName} thermal hotspot ${valueText}`
      : `${anomaly.facilityName} nearby quake ${valueText} (${Math.round(anomaly.distanceKm)}km)`,
    provider: thermal ? "NASA FIRMS" : "USGS",
    signaledAt: now,
    lat: finiteCoord(anomaly.lat),
    lng: finiteCoord(anomaly.lng),
    sourceUrl: textOrNull(anomaly.sourceUrl),
    market: null,
    aliases: facilityAliases(anomaly.facilityNameKo, anomaly.facilityName),
    radiusKm: thermal ? RETRO_RADIUS_ENERGY : RETRO_RADIUS_SEISMIC,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
}

export type RetroFirmsInput = {
  id?: string;
  lat: number;
  lng: number;
  frp: number;
  confidence?: string | null;
};

function firmsMapUrl(lat: number, lng: number): string {
  return `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${lng.toFixed(3)},${lat.toFixed(3)},8z`;
}

/** 위성 열점 화소에서 가장 가까운 핵심 에너지 시설(30km 안) — 이름을 알면 제목·별칭에 붙인다 */
function nearestEnergyFacility(lat: number, lng: number, withinKm = 30) {
  let best: { facility: (typeof ENERGY_FACILITIES)[number]; km: number } | null = null;
  for (const facility of ENERGY_FACILITIES) {
    const km = haversineKm(lat, lng, facility.lat, facility.lng);
    if (km > withinKm) continue;
    if (!best || km < best.km) best = { facility, km };
  }
  return best?.facility ?? null;
}

/** NASA FIRMS 위성 열점 이상 — 좌표 반경 + 사건성 키워드가 있어야 울린다 */
export function firmsHotspotEntry(fire: RetroFirmsInput, now: number): RetroFollowupEntry {
  const frp = Math.round((Number.isFinite(fire.frp) ? fire.frp : 0) * 10) / 10;
  const nearest = nearestEnergyFacility(fire.lat, fire.lng);
  return {
    id: `firms:${Math.round(fire.lat * 20)}:${Math.round(fire.lng * 20)}`,
    kind: "firms",
    eventGroup: "incident",
    titleKo: nearest ? `${nearest.nameKo} 인근 위성 열점 ${frp}MW` : `위성 열점 ${frp}MW`,
    titleEn: nearest ? `${nearest.nameEn} nearby satellite hotspot ${frp}MW` : `Satellite hotspot ${frp}MW`,
    provider: "NASA FIRMS",
    signaledAt: now,
    lat: finiteCoord(fire.lat),
    lng: finiteCoord(fire.lng),
    sourceUrl: firmsMapUrl(fire.lat, fire.lng),
    market: null,
    aliases: nearest ? facilityAliases(nearest.nameKo, nearest.nameEn) : [],
    radiusKm: RETRO_RADIUS_FIRMS,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
}

/** 해역 이름 → 한국어·영어 별칭. UKMTO 지명이 영어로 와도 한국어 속보와 맞출 수 있게 */
const PLACE_ALIAS_TABLE: ReadonlyArray<{ key: string; aliases: readonly string[] }> = [
  { key: "strait of hormuz", aliases: ["호르무즈", "Strait of Hormuz"] },
  { key: "persian gulf", aliases: ["페르시아만", "Persian Gulf"] },
  { key: "arabian gulf", aliases: ["페르시아만", "Arabian Gulf"] },
  { key: "gulf of oman", aliases: ["오만만", "Gulf of Oman"] },
  { key: "gulf of aden", aliases: ["아덴만", "Gulf of Aden"] },
  { key: "red sea", aliases: ["홍해", "Red Sea"] },
  { key: "bab el mandeb", aliases: ["바브엘만데브", "Bab el-Mandeb", "Bab el Mandeb"] },
  { key: "arabian sea", aliases: ["아라비아해", "Arabian Sea"] },
  { key: "indian ocean", aliases: ["인도양", "Indian Ocean"] },
  { key: "black sea", aliases: ["흑해", "Black Sea"] },
  { key: "mediterranean", aliases: ["지중해", "Mediterranean"] },
  { key: "south china sea", aliases: ["남중국해", "South China Sea"] },
  { key: "singapore strait", aliases: ["싱가포르 해협", "Singapore Strait"] },
];

function placeAliases(...places: Array<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const raw of places) {
    const place = textOrNull(raw);
    if (!place) continue;
    pushAlias(out, place);
    // "Gulf of Aden (Yemen)" 꼴에서 괄호 앞부분만
    pushAlias(out, place.replace(/\(.*$/, ""));
    const lower = place.toLowerCase();
    for (const row of PLACE_ALIAS_TABLE) {
      if (lower.includes(row.key)) {
        for (const alias of row.aliases) pushAlias(out, alias);
      }
    }
  }
  return [...out];
}

export type RetroUkmtoInput = {
  id: string;
  incidentNumber?: number | null;
  incidentTypeName: string;
  lat: number;
  lng: number;
  region?: string | null;
  place?: string | null;
  detail?: string | null;
  utcDateOfIncident?: string | null;
};

/** UKMTO 해상 사건 — 지명·해역 별칭과 좌표 반경 + 해상 사건 키워드 */
export function ukmtoIncidentEntry(incident: RetroUkmtoInput, now: number): RetroFollowupEntry {
  const where = textOrNull(incident.place) ?? textOrNull(incident.region) ?? (incident.lat >= 0 ? "해상" : "해상");
  const number = incident.incidentNumber != null ? ` #${incident.incidentNumber}` : "";
  return {
    id: `physical:ukmto:${incident.id}`,
    kind: "physical",
    eventGroup: "maritime",
    titleKo: `UKMTO${number} 해상 사건 · ${where} · ${incident.incidentTypeName}`,
    titleEn: `UKMTO${number} maritime incident · ${where} · ${incident.incidentTypeName}`,
    provider: "UKMTO",
    signaledAt: now,
    lat: finiteCoord(incident.lat),
    lng: finiteCoord(incident.lng),
    sourceUrl: null,
    market: null,
    aliases: placeAliases(incident.place, incident.region),
    radiusKm: RETRO_RADIUS_UKMTO,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
}

export type RetroSquawkInput = {
  key: string;
  squawk: string;
  aircraft: {
    hex: string;
    callsign?: string | null;
    lat: number;
    lng: number;
  };
};

/** 항공기 비상 스쿽(7700 등) — 기체 식별자·좌표 반경 + 항공 비상 키워드 */
export function adsbEmergencyEntry(offer: RetroSquawkInput, now: number): RetroFollowupEntry {
  const callsign = textOrNull(offer.aircraft.callsign);
  const hex = textOrNull(offer.aircraft.hex) ?? "";
  const name = callsign ?? hex ?? "기체 미상";
  const aliases = new Set<string>();
  if (callsign) pushAlias(aliases, callsign);
  if (hex) pushAlias(aliases, hex);
  return {
    id: `physical:squawk:${hex}:${offer.squawk}`,
    kind: "physical",
    eventGroup: "aviation",
    titleKo: `항공기 ${name} · ${offer.squawk} 비상신호`,
    titleEn: `Aircraft ${name} · emergency squawk ${offer.squawk}`,
    provider: "ADS-B",
    signaledAt: now,
    lat: finiteCoord(offer.aircraft.lat),
    lng: finiteCoord(offer.aircraft.lng),
    sourceUrl: null,
    market: null,
    aliases: [...aliases],
    radiusKm: RETRO_RADIUS_SQUAWK,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
}

/* ── 저장 모양 검증 ───────────────────────────────────────────── */

export function parseRetroFollowupEntry(raw: unknown): RetroFollowupEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = textOrNull(o.id);
  const kind = o.kind;
  const eventGroup = o.eventGroup;
  const signaledAt = typeof o.signaledAt === "number" && Number.isFinite(o.signaledAt) ? o.signaledAt : null;
  if (!id || signaledAt == null) return null;
  if (kind !== "market" && kind !== "energy" && kind !== "firms" && kind !== "physical") return null;
  if (
    eventGroup !== "market" &&
    eventGroup !== "incident" &&
    eventGroup !== "seismic" &&
    eventGroup !== "maritime" &&
    eventGroup !== "aviation"
  ) {
    return null;
  }
  const status = o.status === "fired" ? "fired" : "pending";
  const marketRaw = o.market && typeof o.market === "object" ? (o.market as Record<string, unknown>) : null;
  const market =
    marketRaw && textOrNull(marketRaw.id) && textOrNull(marketRaw.question)
      ? {
          id: marketRaw.id as string,
          question: marketRaw.question as string,
          eventTitle: typeof marketRaw.eventTitle === "string" ? marketRaw.eventTitle : "",
          tags: typeof marketRaw.tags === "string" ? marketRaw.tags : "",
        }
      : null;
  const aliases = Array.isArray(o.aliases)
    ? o.aliases.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    : [];
  const firedRaw = o.firedNews && typeof o.firedNews === "object" ? (o.firedNews as Record<string, unknown>) : null;
  const firedNews =
    firedRaw && typeof firedRaw.title === "string" && typeof firedRaw.at === "number"
      ? {
          id: textOrNull(firedRaw.id),
          title: firedRaw.title,
          source: textOrNull(firedRaw.source),
          at: firedRaw.at,
          url: textOrNull(firedRaw.url),
          publishedAt: textOrNull(firedRaw.publishedAt),
          text: textOrNull(firedRaw.text)?.slice(0, 600) ?? null,
          lat: finiteCoord(firedRaw.lat as number),
          lng: finiteCoord(firedRaw.lng as number),
        }
      : null;
  return {
    id,
    kind,
    eventGroup,
    titleKo: textOrNull(o.titleKo) ?? "",
    titleEn: textOrNull(o.titleEn) ?? "",
    provider: textOrNull(o.provider),
    signaledAt,
    lat: finiteCoord(o.lat as number),
    lng: finiteCoord(o.lng as number),
    sourceUrl: textOrNull(o.sourceUrl),
    market,
    aliases,
    radiusKm: finiteCoord(o.radiusKm as number),
    moveDirection: o.moveDirection === "spike" || o.moveDirection === "drop" ? o.moveDirection : null,
    moveDelta: typeof o.moveDelta === "number" && Number.isFinite(o.moveDelta) ? o.moveDelta : null,
    status,
    firedAt: typeof o.firedAt === "number" && Number.isFinite(o.firedAt) ? o.firedAt : null,
    firedNewsId: textOrNull(o.firedNewsId),
    firedNews: status === "fired" ? firedNews : null,
  };
}

/** localStorage에서 읽은 문자열 → 대기열. 깨진 항목은 버리고 쓸 수 있는 것만 남긴다 */
export function parseRetroQueueJson(raw: string | null | undefined, now: number): RetroFollowupEntry[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const entries: RetroFollowupEntry[] = [];
  for (const item of parsed) {
    const entry = parseRetroFollowupEntry(item);
    if (entry) entries.push(entry);
  }
  return pruneRetroQueue(entries, now);
}
