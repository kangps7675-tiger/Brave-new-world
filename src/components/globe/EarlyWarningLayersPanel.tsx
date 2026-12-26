"use client";

import { useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { fetchClientJson } from "@/lib/clientJsonCache";
import {
  EARLY_LAYER_ENDPOINTS,
  EARLY_LAYER_TTL_MS,
  buildEarlyLayerSections,
  type EarlyLayerId,
  type EarlyLayerItem,
  type EarlyLayerSection,
  type EarlyLayerSnapshot,
  type EarlyLayerTone,
} from "@/lib/earlyWarningLayers";

/**
 * 「조기경보 레이어」 패널 — 2차 배선 ②·③. 하단 서랍 「시그널」 탭 → 「조기경보」 알약의
 * `UnifiedPreEventTimelinePanel` 바로 아래에 붙는다.
 *
 *  ② `GET /api/layers/bgp-anomaly`         BGP 경로 이상
 *  ② `GET /api/layers/ais-going-dark`      AIS 끄기(Going Dark)
 *  ③ `GET /api/layers/airspace-emptying`   공역 텅 빔
 *  ③ `GET /api/layers/racetrack-patterns`  레이스트랙 원형 체공
 *
 *  - 기존 라우트 4종만 `fetchClientJson`(TTL 공유 캐시 + 진행 중 요청 합치기)으로 읽는다.
 *    주기 폴링 없음 — 보이는 동안 한 번, 그리고 「새로고침」을 눌렀을 때만 다시 요청한다.
 *  - 좌표(lat·lng)가 있는 항목(AIS 격자·공역 격자·레이스트랙 중심)은 누르면 지도 `flyTo`.
 *    BGP 는 AS 번호 단위 판정이라 좌표가 없다 — 누를 수 없게 두고 그 사실을 적는다.
 *  - 자료가 없거나 `insufficient_history` · `no_track_history` · `coverage_gap` · 응답 실패면
 *    값을 지어내지 않고 어댑터(`buildEarlyLayerSections`)가 만든 정직한 상태 문장을 그대로 그린다.
 *  - 영문 모드에는 한글이 나오지 않는다(문구는 전부 언어별로 고른다).
 */

export type EarlyWarningLayersPanelProps = {
  lang: LabelLanguage;
  /** 보이는 동안에만 4개 라우트를 읽는다 */
  enabled?: boolean;
  /** 좌표가 있는 항목을 누르면 지구본 flyTo */
  onFlyToCoords?: (lat: number, lng: number) => void;
  className?: string;
};

const TONE_CHIP: Record<EarlyLayerTone, string> = {
  alert: "border-cv-amber/70 bg-cv-amber/15 text-cv-amberText",
  watch: "border-cv-amber/50 bg-cv-amber/10 text-cv-amberText",
  calm: "border-cv-ok/60 bg-cv-ok/10 text-cv-ok",
  none: "border-cv-termLine bg-cv-termBg text-cv-termMuted",
};

const INITIAL_SNAPSHOT: EarlyLayerSnapshot = { state: "loading", payload: null };

function useEarlyLayerSnapshot(id: EarlyLayerId, enabled: boolean, reloadTick: number): EarlyLayerSnapshot {
  const url = EARLY_LAYER_ENDPOINTS[id];
  const ttlMs = EARLY_LAYER_TTL_MS[id];
  const [snapshot, setSnapshot] = useState<EarlyLayerSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    // 수동 새로고침(reloadTick > 0)만 TTL 을 건너뛰고 다시 읽는다. 진행 중 요청 합치기는 그대로 산다.
    const readTtl = reloadTick > 0 ? 0 : ttlMs;
    void fetchClientJson<unknown>(url, { ttlMs: readTtl }).then((payload) => {
      if (!alive) return;
      setSnapshot(payload == null ? { state: "error", payload: null } : { state: "ready", payload });
    });
    return () => {
      alive = false;
    };
  }, [url, ttlMs, enabled, reloadTick]);

  return snapshot;
}

function flyAriaLabel(item: EarlyLayerItem, en: boolean): string {
  if (en) return `Fly the map to ${item.title}${item.coordText ? ` at ${item.coordText}` : ""}`;
  return `${item.title}${item.coordText ? ` (${item.coordText})` : ""} 위치로 지도 이동`;
}

function EarlyLayerItemBody({
  item,
  flyable,
  en,
}: {
  item: EarlyLayerItem;
  flyable: boolean;
  en: boolean;
}) {
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-micro font-semibold text-cv-termText">{item.title}</span>
        <span className={`rounded-[2px] border px-1 leading-[1.4] text-micro font-semibold ${TONE_CHIP[item.tone]}`}>
          {item.badge}
        </span>
        {flyable ? (
          <span className="ml-auto text-micro text-cv-amberText">{en ? "Fly to ↗" : "지도로 이동 ↗"}</span>
        ) : null}
      </div>
      {flyable && item.coordText ? (
        <p className="text-micro leading-snug text-cv-termMuted">{item.coordText}</p>
      ) : null}
      {item.lines.length > 0 ? (
        <ul className="mt-0.5 space-y-0.5">
          {item.lines.map((line, idx) => (
            <li key={idx} className="text-micro leading-snug text-cv-termText2">
              {line}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

function EarlyLayerSectionCard({
  section,
  en,
  onFlyToCoords,
}: {
  section: EarlyLayerSection;
  en: boolean;
  onFlyToCoords?: (lat: number, lng: number) => void;
}) {
  return (
    <section
      data-early-layer={section.id}
      data-early-layer-state={section.state}
      data-early-layer-tone={section.tone}
      data-early-layer-count={section.items.length}
      className="rounded-[2px] border border-cv-termLine bg-cv-termPanel/95 p-3 font-mono text-cv-termText"
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-micro font-semibold uppercase tracking-[0.12em] text-cv-termMuted">{section.heading}</p>
        <span
          data-early-layer-chip
          className={`ml-auto rounded-[2px] border px-1.5 py-0.5 text-micro font-semibold leading-none ${TONE_CHIP[section.tone]}`}
        >
          {section.chip}
        </span>
      </header>

      <p data-early-layer-headline className="mt-1 text-micro leading-snug text-cv-termText2">
        {section.headline}
      </p>
      {section.meta ? (
        <p data-early-layer-meta className="mt-0.5 text-micro leading-snug text-cv-termMuted">
          {section.meta}
        </p>
      ) : null}

      {section.items.length > 0 ? (
        <ul data-early-layer-items className="mt-1.5 space-y-1 border-t border-cv-termLine/60 pt-1.5">
          {section.items.map((item) => {
            const flyable = item.coords != null && onFlyToCoords != null;
            return (
              <li key={item.id} data-early-layer-item={item.id} data-early-layer-flyto={item.coords ? "true" : "false"}>
                {flyable ? (
                  <button
                    type="button"
                    data-early-layer-flyto-button
                    aria-label={flyAriaLabel(item, en)}
                    onClick={() => onFlyToCoords?.(item.coords!.lat, item.coords!.lng)}
                    className="block w-full rounded-[2px] border border-transparent px-1 py-0.5 text-left text-cv-termText hover:border-cv-amber/50 hover:bg-cv-termRaised focus-visible:border-cv-amber focus-visible:outline-none"
                  >
                    <EarlyLayerItemBody item={item} flyable en={en} />
                  </button>
                ) : (
                  <div className="px-1 py-0.5">
                    <EarlyLayerItemBody item={item} flyable={false} en={en} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {section.emptyText ? (
        <p data-early-layer-empty className="mt-1 text-micro leading-snug text-cv-termMuted">
          {section.emptyText}
        </p>
      ) : null}

      {section.notes.map((note, idx) => (
        <p key={idx} data-early-layer-note className="mt-1 text-micro leading-snug text-cv-termMuted">
          {note}
        </p>
      ))}

      <p data-early-layer-observation className="mt-1.5 text-micro leading-snug text-cv-termMuted">
        {`${section.observationNote} · ${section.source}`}
      </p>

      {section.limitations.length > 0 ? (
        <details data-early-layer-limitations className="mt-1">
          <summary className="cursor-pointer text-micro text-cv-termMuted">
            {en ? "Limitations" : "한계"}
          </summary>
          <ul className="mt-1 space-y-0.5 pl-3 text-micro leading-snug text-cv-termMuted">
            {section.limitations.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

export type EarlyWarningLayersViewProps = {
  lang: LabelLanguage;
  sections: EarlyLayerSection[];
  onFlyToCoords?: (lat: number, lng: number) => void;
  onRefresh?: () => void;
  className?: string;
};

/** 좌표가 있는 항목만 누를 수 있는 순수 뷰 — SSR 테스트가 이걸 직접 그린다 */
export function EarlyWarningLayersView({
  lang,
  sections,
  onFlyToCoords,
  onRefresh,
  className = "",
}: EarlyWarningLayersViewProps) {
  const en = lang === "en";
  return (
    <section
      data-early-warning-layers
      data-early-warning-layers-lang={lang}
      className={`space-y-2 font-mono text-cv-termText ${className}`.trim()}
    >
      <header className="flex items-center gap-2 px-0.5">
        <p className="text-micro font-semibold uppercase tracking-[0.12em] text-cv-termMuted">
          {en ? "EARLY-WARNING LAYERS · BGP · DARK AIS · AIRSPACE · RACETRACK" : "조기경보 레이어 · BGP · AIS 끄기 · 공역 텅 빔 · 레이스트랙"}
        </p>
        {onRefresh ? (
          <button
            type="button"
            data-early-layers-refresh
            onClick={onRefresh}
            className="ml-auto shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termRaised px-1.5 py-0.5 text-micro leading-none text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:border-cv-amber focus-visible:outline-none"
          >
            {en ? "Refresh" : "새로고침"}
          </button>
        ) : null}
      </header>

      {sections.map((section) => (
        <EarlyLayerSectionCard key={section.id} section={section} en={en} onFlyToCoords={onFlyToCoords} />
      ))}
    </section>
  );
}

export function EarlyWarningLayersPanel({
  lang,
  enabled = true,
  onFlyToCoords,
  className = "",
}: EarlyWarningLayersPanelProps) {
  const [reloadTick, setReloadTick] = useState(0);
  const bgp = useEarlyLayerSnapshot("bgp", enabled, reloadTick);
  const ais = useEarlyLayerSnapshot("ais", enabled, reloadTick);
  const airspace = useEarlyLayerSnapshot("airspace", enabled, reloadTick);
  const racetrack = useEarlyLayerSnapshot("racetrack", enabled, reloadTick);

  const sections = useMemo(
    () => buildEarlyLayerSections(lang, { bgp, ais, airspace, racetrack }),
    [lang, bgp, ais, airspace, racetrack],
  );

  return (
    <EarlyWarningLayersView
      lang={lang}
      sections={sections}
      onFlyToCoords={onFlyToCoords}
      onRefresh={() => setReloadTick((n) => n + 1)}
      className={className}
    />
  );
}

export default EarlyWarningLayersPanel;
