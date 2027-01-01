"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { PolymarketSparkline } from "@/components/globe/polymarket/PolymarketSparkline";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import { changeTone, formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { formatUsdCompact } from "@/lib/traderSituationBoard";
import { GLOBE_MODES, GLOBE_MODE_GROUPS, globeModeHotkeyFromEvent, type GlobeModeId } from "@/lib/globeModes";
import {
  aggregatePredictionHighlights,
  marketHighlight,
  type PredictionHighlightAggregate,
} from "@/lib/predictionCountries";
import {
  MATTE_MAP_HEIGHT,
  MATTE_MAP_WIDTH,
  findMatteCountry,
  loadPredictionMatteMap,
  matteCountryAnchor,
  matteCountryPath,
  matteMapViewFor,
  projectLngLat,
  type PredictionMatteMapData,
} from "@/lib/predictionMatteMap";
import { CCG_COLORS } from "@/lib/ccgTokens";
import { claimNonUrgentNotice } from "@/lib/nonUrgentNotices";
import { zc } from "@/lib/uiStack";

/**
 * 「2 예측」 모드 — 2027-01-01 필성 지시(`"1-4-3-2 순서로 배치 어때"`, `"관련있는 것들만 각 창에 뜨는걸로"`).
 *
 * 왼쪽 약 68%: 매트 흑백 지도(`prediction-matte-map.json`, countries.json을 줄인 실제 윤곽) 위에
 * 예측시장 질문에 실제로 나온 주체의 국가를 크림슨으로 강조한다. 오른쪽 약 32%: 다크 글라스
 * 예측시장 패널 — 폴리마켓 공개 목록(서버 `/api/polymarket`이 준 것, `bannerMarkets`)의 확률·
 * 24시간 변동·거래량·스파크라인을 그대로 보여 준다. 없는 값은 지어내지 않고 `—`·`자료 없음`으로 둔다.
 *
 * 지도 강조와 패널 카드의 연결은 `predictionCountries.ts`가 한다: 질문의 주체(`SUBJECTS`)가
 * 국가면 ISO3 윤곽, 해역·조직·인물이면 좌표 점(지역 링)만 — 국가로 부풀리지 않는다.
 */

const TOPIC_LABEL: Record<PolymarketMarket["topic"], { ko: string; en: string }> = {
  maritime: { ko: "해운", en: "Maritime" },
  conflict: { ko: "분쟁", en: "Conflict" },
  leadership: { ko: "리더십", en: "Leadership" },
  other: { ko: "기타", en: "Other" },
};

const MODE_BUTTONS: readonly { id: GlobeModeId; key: string; ko: string; en: string; group: string }[] =
  // 순서는 globeModes.ts 한 곳에서 온다(1 시장 · 2 예측 | 3 분쟁 · 4 인프라)
  GLOBE_MODE_GROUPS.flatMap((group) =>
    group.ids.map((id) => ({
      id,
      key: GLOBE_MODES[id].hotkey,
      ko: GLOBE_MODES[id].labelKo,
      en: GLOBE_MODES[id].labelEn,
      group: group.id,
    })),
  );

/** 0~1 확률을 막대 너비로 — 0과 1 사이로 자른다 */
function barWidth(prob: number | null | undefined): string {
  if (prob == null || !Number.isFinite(prob)) return "0%";
  const pct = Math.min(1, Math.max(0, prob)) * 100;
  return `${pct.toFixed(1)}%`;
}

function changeClass(tone: "up" | "down" | "flat"): string {
  if (tone === "up") return "text-emerald-300";
  if (tone === "down") return "text-rose-300";
  return "text-[color:var(--ccg-text-muted)]";
}

export type PredictionDeskProps = {
  lang: LabelLanguage;
  /** 폴리마켓 공개 목록 — 지구본이 이미 받고 있는 `bannerMarkets`를 그대로 넘긴다(새 호출 0) */
  markets: readonly PolymarketMarket[];
  onClose: () => void;
  onSelectMode: (mode: GlobeModeId) => void;
  hidden?: boolean;
  compact?: boolean;
};

export function PredictionDesk({
  lang,
  markets,
  onClose,
  onSelectMode,
  hidden = false,
  compact = false,
}: PredictionDeskProps) {
  const en = lang === "en";
  const [matte, setMatte] = useState<PredictionMatteMapData | null>(null);
  const [matteFailed, setMatteFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // 매트 지도 자료 — 예측 모드를 처음 열 때 한 번만(모듈 캐시). 실패하면 「불러오지 못함」만 적는다
  useEffect(() => {
    if (hidden || matte) return undefined;
    let alive = true;
    void loadPredictionMatteMap().then((data) => {
      if (!alive) return;
      if (data) setMatte(data);
      else setMatteFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [hidden, matte]);

  // 보드가 떠 있는 동안 낮은 우선순위 안내(알림 옵트인 배너 등)는 자리를 비운다
  useEffect(() => {
    if (hidden) return undefined;
    return claimNonUrgentNotice("predictionDesk");
  }, [hidden]);

  /** 키 1 · 3 · 4 · ESC — 다른 숫자는 모드를 바꿔 지구본으로, ESC는 지구본으로 복귀(2는 지금 화면) */
  useEffect(() => {
    if (hidden) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (event.defaultPrevented) return;
        event.preventDefault();
        onClose();
        return;
      }
      const mode = globeModeHotkeyFromEvent(event, event.target, document.activeElement);
      if (!mode) return;
      event.preventDefault();
      if (mode === "prediction") return;
      onSelectMode(mode);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hidden, onClose, onSelectMode]);

  const highlights = useMemo(() => aggregatePredictionHighlights(markets, 6), [markets]);
  const selectedMarket = useMemo(
    () => (selectedId ? markets.find((m) => m.id === selectedId) ?? null : null),
    [markets, selectedId],
  );
  const selectedHighlight = useMemo(() => marketHighlight(selectedMarket), [selectedMarket]);
  const activeHighlight: PredictionHighlightAggregate | null =
    (selectedHighlight
      ? {
          subjectId: selectedHighlight.subjectId,
          iso3: selectedHighlight.iso3,
          ko: selectedHighlight.ko,
          en: selectedHighlight.en,
          lat: selectedHighlight.lat,
          lng: selectedHighlight.lng,
          marketCount: 1,
          topProbability: selectedMarket?.probability ?? null,
          topChange24h: selectedMarket?.change24h ?? null,
          volume24h: selectedMarket?.volume24h ?? null,
          marketIds: selectedMarket ? [selectedMarket.id] : [],
        }
      : null) ?? highlights[0] ?? null;

  const view = useMemo(
    () => matteMapViewFor(activeHighlight ? { lat: activeHighlight.lat, lng: activeHighlight.lng } : null),
    [activeHighlight],
  );

  const paths = useMemo(() => {
    if (!matte) return [] as Array<{ id: string; d: string }>;
    const out: Array<{ id: string; d: string }> = [];
    for (const c of matte.countries) {
      const d = matteCountryPath(c, view);
      if (d) out.push({ id: c.id, d });
    }
    return out;
  }, [matte, view]);

  const highlightedIso = useMemo(() => {
    const set = new Set<string>();
    for (const h of highlights) if (h.iso3) set.add(h.iso3);
    if (activeHighlight?.iso3) set.add(activeHighlight.iso3);
    return set;
  }, [highlights, activeHighlight]);

  /** 지도 위 콜아웃 자리 — 강조 국가의 중심(없으면 좌표 점)을 viewBox 좌표로 옮긴다 */
  const calloutAnchor = useMemo(() => {
    if (!activeHighlight) return null;
    let lat = activeHighlight.lat;
    let lng = activeHighlight.lng;
    if (activeHighlight.iso3) {
      const country = findMatteCountry(matte, activeHighlight.iso3);
      const anchor = country ? matteCountryAnchor(country) : null;
      if (anchor) {
        lng = anchor[0];
        lat = anchor[1];
      }
    }
    if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return projectLngLat(lng, lat, view);
  }, [activeHighlight, matte, view]);

  const calloutBox = useMemo(() => {
    if (!calloutAnchor || !activeHighlight) return null;
    const boxW = 268;
    const boxH = selectedMarket ? 96 : 74;
    // 국가 오른쪽에 붙이되 화면 밖으로 넘치면 왼쪽·위로 민다
    let x = calloutAnchor.x + 22;
    if (x + boxW > view.width - 12) x = calloutAnchor.x - boxW - 22;
    if (x < 12) x = 12;
    let y = calloutAnchor.y - boxH - 16;
    if (y < 12) y = calloutAnchor.y + 20;
    if (y + boxH > view.height - 12) y = view.height - boxH - 12;
    // 강조 국가 중심 → 콜아웃 왼쪽 아래 모서리로 이어지는 실선
    return { x, y, boxW, boxH, lineX: x + (x < calloutAnchor.x ? boxW : 0), lineY: y + boxH };
  }, [calloutAnchor, activeHighlight, selectedMarket, view.width, view.height]);

  const panelMarkets = useMemo(() => markets.slice(0, 12), [markets]);
  const totalVolume = useMemo(() => {
    let sum = 0;
    let seen = false;
    for (const m of markets) {
      if (typeof m.volume24h === "number" && Number.isFinite(m.volume24h)) {
        sum += m.volume24h;
        seen = true;
      }
    }
    return seen ? sum : null;
  }, [markets]);

  const activeLabel = activeHighlight ? (en ? activeHighlight.en : activeHighlight.ko) : null;
  const calloutTitle = selectedMarket
    ? selectedMarket.question
    : activeLabel
      ? en
        ? `${activeLabel} · ${activeHighlight!.marketCount} market${activeHighlight!.marketCount === 1 ? "" : "s"}`
        : `${activeLabel} · ${activeHighlight!.marketCount}건`
      : "";

  return (
    <div
      data-prediction-desk
      data-prediction-desk-hidden={hidden ? "true" : undefined}
      role="region"
      aria-label={en ? "Prediction — probability map and markets" : "예측 — 확률 지도와 예측시장"}
      aria-hidden={hidden ? true : undefined}
      className={`fixed inset-0 ${zc("immersive")} ${
        hidden ? "hidden" : "flex"
      } flex-col overflow-hidden bg-[color:var(--ccg-ocean)] text-[color:var(--ccg-text)]`}
    >
      {/* ── 머리: 모드 전환 · 제목 · 닫기 ─────────────────────────── */}
      <header
        data-prediction-desk-header
        className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-[color:var(--ccg-border)] bg-[color:var(--ccg-glass-bg-solid)] px-2 py-1.5"
      >
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-[1px] bg-rose-500" />
          <span className="font-mono text-micro font-bold uppercase tracking-[0.14em] text-[color:var(--ccg-text-muted)]">
            CrossCheckGlobe / Mode 02
          </span>
          <h1 className="font-mono text-meta font-bold uppercase tracking-[0.08em] text-rose-200">
            {en ? "Prediction" : "예측"}
          </h1>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1">
          <div role="group" aria-label={en ? "Switch mode" : "모드 전환"} className="flex items-center gap-1">
            {MODE_BUTTONS.map((item, index) => {
              const on = item.id === "prediction";
              const prev = index > 0 ? MODE_BUTTONS[index - 1] : null;
              const divider =
                prev && prev.group !== item.group ? (
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    data-prediction-mode-divider
                    className="mx-0.5 inline-block h-4 w-px shrink-0 bg-white/15"
                  />
                ) : null;
              return (
                <Fragment key={item.id}>
                  {divider}
                  <button
                    type="button"
                    data-prediction-mode={item.id}
                    aria-pressed={on}
                    onClick={() => onSelectMode(item.id)}
                    title={en ? `Switch to ${item.en} mode (key ${item.key})` : `${item.ko} 모드로 전환 (키 ${item.key})`}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-[2px] border px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] transition motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-rose-300 ${
                      on
                        ? "border-rose-400/70 bg-rose-500/15 text-rose-100"
                        : "border-[color:var(--ccg-border)] bg-transparent text-[color:var(--ccg-text-muted)] hover:border-rose-400/50 hover:text-[color:var(--ccg-text)]"
                    }`}
                  >
                    <kbd aria-hidden className="font-mono text-micro">
                      {item.key}
                    </kbd>
                    <span>{en ? item.en : item.ko}</span>
                  </button>
                </Fragment>
              );
            })}
          </div>

          <button
            type="button"
            data-prediction-desk-close
            onClick={onClose}
            title={en ? "Close the prediction view and return to the globe (Esc)" : "예측 화면을 닫고 지구본으로 돌아가기 (Esc)"}
            className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[color:var(--ccg-border)] bg-[color:var(--ccg-glass-bg)] px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-[color:var(--ccg-text)] hover:border-rose-400/60 hover:text-rose-100 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-rose-300"
          >
            <span aria-hidden>✕</span>
            <span>{en ? "Back to globe" : "지구본으로"}</span>
          </button>
        </div>
      </header>

      {/* ── 본문: 왼쪽 매트 지도(약 68%) | 오른쪽 다크 글라스 예측시장 패널 ── */}
      <div
        data-prediction-desk-body
        className={`flex min-h-0 flex-1 flex-col ${compact ? "" : "lg:flex-row"}`}
      >
        {/* 왼쪽 — 매트 흑백 지도 + 관련 국가 강조 */}
        <section
          data-prediction-matte-map
          aria-label={en ? "Matte map with the countries in play highlighted" : "관련 국가를 강조한 매트 지도"}
          className={`relative min-h-0 flex-1 overflow-hidden bg-[color:var(--ccg-ocean)] ${
            compact ? "min-h-[46dvh]" : "lg:w-[68%] lg:flex-none"
          }`}
        >
          <svg
            viewBox={`0 0 ${MATTE_MAP_WIDTH} ${MATTE_MAP_HEIGHT}`}
            preserveAspectRatio="xMidYMid slice"
            className="block h-full w-full"
            role="img"
            aria-label={
              activeLabel
                ? en
                  ? `Matte map, ${activeLabel} highlighted`
                  : `매트 지도 — ${activeLabel} 강조`
                : en
                  ? "Matte world map"
                  : "매트 세계 지도"
            }
          >
            <rect x={0} y={0} width={MATTE_MAP_WIDTH} height={MATTE_MAP_HEIGHT} fill={CCG_COLORS.ocean} />
            {/* 국가 윤곽 — countries.json을 줄인 실제 경계. 강조 국가만 크림슨 면·선 */}
            {paths.map(({ id, d }) => {
              const hi = highlightedIso.has(id);
              const active = activeHighlight?.iso3 === id;
              return (
                <path
                  key={id}
                  data-matte-country={id}
                  data-matte-highlight={hi ? "1" : undefined}
                  data-matte-active={active ? "1" : undefined}
                  d={d}
                  fill={hi ? (active ? "rgba(229,72,77,0.50)" : "rgba(229,72,77,0.30)") : CCG_COLORS.land}
                  stroke={hi ? CCG_COLORS.crimson : "rgba(206,214,226,0.14)"}
                  strokeWidth={active ? 1.5 : hi ? 1 : 0.45}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}

            {/* 국가가 아닌 주체(해역·해협·조직)는 좌표 점 + 파동 링으로만 — 국가로 부풀리지 않는다 */}
            {highlights
              .filter((h) => !h.iso3 && h.lat != null && h.lng != null)
              .map((h) => {
                const p = projectLngLat(h.lng!, h.lat!, view);
                return (
                  <g key={h.subjectId} data-matte-point={h.subjectId}>
                    <circle cx={p.x} cy={p.y} r={16} fill="none" stroke="rgba(229,72,77,0.35)" strokeWidth={1} />
                    <circle cx={p.x} cy={p.y} r={5} fill={CCG_COLORS.crimson} />
                  </g>
                );
              })}

            {/* 선택한 주체 콜아웃 — 다크 글라스(blur 없음) 카드. 좌표계가 SVG 안이라 지도와 정확히 붙는다 */}
            {calloutBox && activeHighlight && activeLabel ? (
              <g data-prediction-callout={activeHighlight.subjectId}>
                {calloutAnchor ? (
                  <line
                    x1={calloutBox.lineX}
                    y1={calloutBox.lineY}
                    x2={calloutAnchor.x}
                    y2={calloutAnchor.y}
                    stroke="rgba(229,72,77,0.65)"
                    strokeWidth={1}
                  />
                ) : null}
                <rect
                  x={calloutBox.x}
                  y={calloutBox.y}
                  width={calloutBox.boxW}
                  height={calloutBox.boxH}
                  rx={3}
                  fill={CCG_COLORS.glassBgSolid}
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth={1}
                />
                <rect x={calloutBox.x} y={calloutBox.y} width={36} height={2} fill={CCG_COLORS.crimson} />
                <text
                  x={calloutBox.x + 12}
                  y={calloutBox.y + 20}
                  fill={CCG_COLORS.textMuted}
                  fontSize={11}
                  fontFamily="ui-monospace, monospace"
                  letterSpacing="0.08em"
                >
                  {selectedMarket ? (en ? "CONTRACT" : "계약") : en ? "EVENT" : "사건"}
                </text>
                <text
                  x={calloutBox.x + 12}
                  y={calloutBox.y + 40}
                  fill={CCG_COLORS.warmWhite}
                  fontSize={15}
                  fontWeight={700}
                >
                  {calloutTitle.length > 30 ? `${calloutTitle.slice(0, 29)}…` : calloutTitle}
                </text>
                <text
                  x={calloutBox.x + 12}
                  y={calloutBox.y + 62}
                  fill={CCG_COLORS.crimson}
                  fontSize={17}
                  fontWeight={700}
                  fontFamily="ui-monospace, monospace"
                >
                  {en ? "PROBABILITY " : "확률 "}
                  {formatProbabilityPercent(activeHighlight.topProbability)}
                </text>
                <text
                  x={calloutBox.x + 12}
                  y={calloutBox.y + 82}
                  fill={CCG_COLORS.textMuted}
                  fontSize={12}
                  fontFamily="ui-monospace, monospace"
                >
                  {en ? "24h " : "24h "}
                  {formatChangePoints(activeHighlight.topChange24h)}
                  {activeHighlight.iso3
                    ? ` · ${activeHighlight.iso3}`
                    : en
                      ? " · region"
                      : " · 지역"}
                </text>
              </g>
            ) : null}
          </svg>

          {/* 지도 위 왼쪽 위 캡션 — 자료 출처를 정직하게 */}
          <div className="pointer-events-none absolute left-2 top-2 max-w-[min(26rem,80%)] rounded-[2px] border border-[color:var(--ccg-border)] bg-[color:var(--ccg-glass-bg-solid)] px-2 py-1 font-mono text-micro leading-snug text-[color:var(--ccg-text-muted)]">
            {en
              ? "MATTE MAP · COUNTRY OUTLINES FROM COUNTRIES.JSON (SIMPLIFIED) · HIGHLIGHT = SUBJECT ACTUALLY NAMED IN THE QUESTION"
              : "매트 지도 · 국가 윤곽은 countries.json을 줄인 것 · 강조 = 질문에 실제로 나온 주체"}
          </div>

          {/* 지도 상태 — 불러오는 중 / 실패 / 강조할 국가 없음 */}
          <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex flex-wrap items-end gap-2">
            {!matte && !matteFailed ? (
              <span
                data-prediction-map-loading
                className="rounded-[2px] border border-[color:var(--ccg-border)] bg-[color:var(--ccg-glass-bg-solid)] px-2 py-1 text-micro text-[color:var(--ccg-text-muted)]"
              >
                {en ? "Loading matte map…" : "매트 지도 불러오는 중…"}
              </span>
            ) : null}
            {matteFailed && !matte ? (
              <span
                data-prediction-map-failed
                className="rounded-[2px] border border-[color:var(--ccg-border)] bg-[color:var(--ccg-glass-bg-solid)] px-2 py-1 text-micro text-[color:var(--ccg-text-muted)]"
              >
                {en
                  ? "Matte map unavailable — country outlines not loaded (no placeholder drawn)"
                  : "매트 지도 자료를 받지 못했습니다 — 국가 윤곽 없음 (임시 지도 없음)"}
              </span>
            ) : null}
            {highlights.length > 0 ? (
              <div
                data-prediction-highlight-legend
                className="flex flex-wrap items-center gap-1 rounded-[2px] border border-[color:var(--ccg-border)] bg-[color:var(--ccg-glass-bg-solid)] px-2 py-1"
              >
                <span className="font-mono text-micro uppercase tracking-[0.1em] text-[color:var(--ccg-text-muted)]">
                  {en ? "IN PLAY" : "강조"}
                </span>
                {highlights.map((h) => {
                  const active = activeHighlight?.subjectId === h.subjectId;
                  return (
                    <button
                      key={h.subjectId}
                      type="button"
                      data-prediction-highlight={h.subjectId}
                      aria-pressed={active}
                      onClick={() => {
                        const first = h.marketIds[0] ?? null;
                        setSelectedId(first);
                      }}
                      className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold transition motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-rose-300 ${
                        active
                          ? "border-rose-400/70 bg-rose-500/20 text-rose-100"
                          : "border-[color:var(--ccg-border)] text-[color:var(--ccg-text-muted)] hover:text-[color:var(--ccg-text)]"
                      }`}
                    >
                      {en ? h.en : h.ko}
                      {h.topProbability != null ? (
                        <span className="ml-1 ccg-num text-[color:var(--ccg-warm-white)]">
                          {formatProbabilityPercent(h.topProbability)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </section>

        {/* 오른쪽 — 다크 글라스 예측시장 패널 */}
        <aside
          data-prediction-panel
          aria-label={en ? "Prediction markets panel" : "예측시장 패널"}
          className={`ccg-glass flex min-h-0 flex-col overflow-hidden ${
            compact ? "flex-1" : "lg:w-[32%] lg:min-w-[20rem] lg:flex-none"
          }`}
        >
          <div className="flex shrink-0 items-baseline justify-between gap-2 border-b border-[color:var(--ccg-border)] px-3 py-2">
            <div className="min-w-0">
              <p className="font-mono text-micro font-bold uppercase tracking-[0.14em] text-[color:var(--ccg-text-muted)]">
                POLYMARKET · {en ? "PUBLIC LIST" : "공개 목록"}
              </p>
              <h2 className="font-mono text-caption font-bold tracking-[0.04em] text-[color:var(--ccg-text)]">
                {en ? "Prediction markets" : "예측시장"}
              </h2>
            </div>
            <div className="shrink-0 text-right font-mono text-micro leading-snug text-[color:var(--ccg-text-muted)]">
              <div data-prediction-panel-count className="ccg-num">
                {en ? `${markets.length} tracked` : `${markets.length}건`}
              </div>
              <div className="ccg-num">
                {en ? "24h vol " : "24h 거래 "}
                {totalVolume != null ? formatUsdCompact(totalVolume) ?? "—" : "—"}
              </div>
            </div>
          </div>

          {/* 선택한 계약 상세 — 계약 상세 카드(확률 바·24h·거래량·마감) */}
          {selectedMarket ? (
            <div
              data-prediction-selected={selectedMarket.id}
              className="shrink-0 border-b border-[color:var(--ccg-border)] bg-white/[0.03] px-3 py-2"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-caption font-semibold leading-snug text-[color:var(--ccg-text)]">
                  {selectedMarket.question}
                </p>
                <button
                  type="button"
                  data-prediction-selected-clear
                  onClick={() => setSelectedId(null)}
                  aria-label={en ? "Clear selected contract" : "선택한 계약 해제"}
                  className="shrink-0 rounded-[2px] border border-[color:var(--ccg-border)] px-1.5 py-0.5 font-mono text-micro text-[color:var(--ccg-text-muted)] hover:text-[color:var(--ccg-text)]"
                >
                  ✕
                </button>
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono ccg-num">
                <span className="text-[1.15rem] font-bold leading-none text-[color:var(--ccg-warm-white)]">
                  {formatProbabilityPercent(selectedMarket.probability)}
                </span>
                <span className={`text-caption font-semibold ${changeClass(changeTone(selectedMarket.change24h))}`}>
                  {formatChangePoints(selectedMarket.change24h)}
                </span>
                <span className="text-micro text-[color:var(--ccg-text-muted)]">
                  {en ? "24h" : "24시간"}
                </span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-[1px] bg-white/10" aria-hidden>
                <div
                  className="h-full rounded-[1px]"
                  style={{ width: barWidth(selectedMarket.probability), backgroundColor: CCG_COLORS.crimson }}
                />
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-micro text-[color:var(--ccg-text-muted)]">
                <span>
                  {en ? "24h vol " : "24h 거래량 "}
                  {formatUsdCompact(selectedMarket.volume24h) ?? "—"}
                </span>
                <span>
                  {en ? "liquidity " : "유동성 "}
                  {formatUsdCompact(selectedMarket.liquidity) ?? "—"}
                </span>
                <span>
                  {selectedMarket.daysToClose == null
                    ? en
                      ? "close —"
                      : "마감 —"
                    : selectedMarket.daysToClose <= 0
                      ? en
                        ? "closed"
                        : "마감 지남"
                      : `D-${selectedMarket.daysToClose}`}
                </span>
              </div>
              {selectedHighlight && selectedHighlight.iso3 == null ? (
                <p className="mt-1 text-micro text-[color:var(--ccg-text-muted)]">
                  {en
                    ? "No country match — shown as a point, not a country highlight."
                    : "국가 매칭 없음 — 국가 강조가 아니라 좌표 점으로만 표시합니다."}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* 계약 카드 목록 — 확률 바 · 24h 변동 · 거래량 · 컴팩트 스파크라인 */}
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {panelMarkets.length === 0 ? (
              <div
                data-prediction-empty
                className="ccg-glass-flat rounded-[2px] px-3 py-4 text-center"
              >
                <p className="text-caption font-semibold text-[color:var(--ccg-text)]">
                  {en ? "No prediction markets — no data" : "예측시장 자료 없음"}
                </p>
                <p className="mt-1 text-micro leading-snug text-[color:var(--ccg-text-muted)]">
                  {en
                    ? "The public Polymarket list came back empty. Probabilities are not invented when there is no quote."
                    : "폴리마켓 공개 목록을 받지 못했습니다. 시세가 없으면 확률을 지어내지 않습니다."}
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {panelMarkets.map((m, index) => {
                  const tone = changeTone(m.change24h);
                  const active = selectedId === m.id;
                  const hit = marketHighlight(m);
                  return (
                    <li key={m.id || `rank-${index}`}>
                      <button
                        type="button"
                        data-prediction-contract={m.id}
                        data-prediction-contract-highlight={hit?.iso3 ?? hit?.subjectId ?? undefined}
                        aria-pressed={active}
                        onClick={() => setSelectedId(active ? null : m.id)}
                        className={`ccg-glass-flat block w-full rounded-[2px] px-2.5 py-2 text-left transition motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-rose-300 ${
                          active ? "border-rose-400/70 bg-rose-500/10" : "hover:border-white/20"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-mono text-micro uppercase tracking-[0.1em] text-[color:var(--ccg-text-muted)]">
                          <span className="ccg-num">{String(index + 1).padStart(2, "0")}</span>
                          <span>{en ? TOPIC_LABEL[m.topic].en : TOPIC_LABEL[m.topic].ko}</span>
                          {hit ? (
                            <span className="ml-auto truncate text-[color:var(--ccg-text-muted)]">
                              {en ? hit.en : hit.ko}
                              {hit.iso3 ? "" : en ? " · point" : " · 지역"}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-caption font-semibold leading-snug text-[color:var(--ccg-text)]">
                          {m.question}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <span className="ccg-num shrink-0 font-mono text-caption font-bold leading-none text-[color:var(--ccg-warm-white)]">
                            {formatProbabilityPercent(m.probability)}
                          </span>
                          <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-[1px] bg-white/10" aria-hidden>
                            <div
                              className="h-full rounded-[1px]"
                              style={{
                                width: barWidth(m.probability),
                                backgroundColor: active ? CCG_COLORS.crimson : "rgba(229,72,77,0.72)",
                              }}
                            />
                          </div>
                          <span className={`ccg-num shrink-0 font-mono text-micro font-semibold ${changeClass(tone)}`}>
                            {formatChangePoints(m.change24h)}
                          </span>
                          <PolymarketSparkline points={m.spark ?? []} width={46} height={14} />
                        </div>
                        <div className="mt-1 flex items-center justify-between font-mono text-micro text-[color:var(--ccg-text-muted)]">
                          <span className="ccg-num">
                            {en ? "24h vol " : "24h 거래 "}
                            {formatUsdCompact(m.volume24h) ?? "—"}
                          </span>
                          <span className="ccg-num">
                            {m.daysToClose == null
                              ? en
                                ? "close —"
                                : "마감 —"
                              : m.daysToClose <= 0
                                ? en
                                  ? "closed"
                                  : "마감 지남"
                                : `D-${m.daysToClose}`}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <p className="shrink-0 border-t border-[color:var(--ccg-border)] px-3 py-1.5 text-micro leading-snug text-[color:var(--ccg-text-muted)]">
            {en
              ? "Read-only probabilities from Polymarket's public list (refreshed about every 10 min). Not investment advice."
              : "폴리마켓 공개 목록의 확률을 그대로 읽기 전용으로 보여 줍니다(약 10분마다 갱신). 투자 조언이 아닙니다."}
          </p>
        </aside>
      </div>
    </div>
  );
}
