"use client";

import { useEffect, useMemo, useState } from "react";
import { Z_ABOVE_NAV } from "@/lib/uiStack";
import {
  emitLayerCapUndo,
  onLayerCapEvicted,
  type LayerCapEvictedDetail,
} from "@/lib/layerCapNotice";
import { LAYER_ITEM_PREF_KEYS } from "@/lib/layerItemPrefKeys";
import { layerItemLabel, layerPrefKeyLabel } from "@/lib/layerPanel/layerPanelLabels";
import { josa } from "@/lib/koreanJosa";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import { claimNonUrgentNotice } from "@/lib/nonUrgentNotices";
import { t } from "@/lib/uiStrings";

const VISIBLE_MS = 5_200;
/** 한 줄 토스트에 적는 이름 수 — 나머지는 「외 N개」로 접는다 */
const MAX_LISTED_NAMES = 3;

type Props = {
  lang: LabelLanguage;
  /** 레이어 패널이 열려 있으면 숨김 — 패널은 자체 인라인 경고를 쓴다 (중복 방지) */
  suppressed?: boolean;
};

/** 강등된 prefs 키 → 화면에 적을 레이어 이름. 한글 이름이 없으면 camelCase로 풀지 않고 한글 기본값을 쓴다 */
export function evictedLayerNames(
  keys: Array<keyof LayerPrefs>,
  lang: LabelLanguage,
): string[] {
  const reverse = new Map<string, string>();
  for (const [itemId, prefKey] of Object.entries(LAYER_ITEM_PREF_KEYS)) {
    if (prefKey) reverse.set(String(prefKey), itemId);
  }
  return keys.map((key) => {
    const raw = String(key);
    const itemId = reverse.get(raw);
    if (itemId) return layerItemLabel(itemId, lang, raw);
    const named = layerPrefKeyLabel(raw, lang);
    if (named) return named;
    if (lang === "en") return raw.replace(/^show/, "").replace(/([A-Z])/g, " $1").trim();
    return t("layerEvictTitle", lang);
  });
}

/**
 * 「{레이어}을/를 잠시 껐습니다.」 문장 — 조사는 받침에 맞춰 josa()가 고른다.
 * 예: showUsCarriers → 「미 항공모함을 잠시 껐습니다.」, showShippingLanes → 「해상 항로를 잠시 껐습니다.」
 */
export function evictedLayerSentence(
  keys: Array<keyof LayerPrefs>,
  lang: LabelLanguage,
  maxNames: number = MAX_LISTED_NAMES,
): string {
  if (keys.length === 0) return "";
  const shown = evictedLayerNames(keys, lang).slice(0, maxNames);
  if (shown.length === 0) return "";
  const listed = shown.join(lang === "en" ? ", " : "·");
  const extra = keys.length - shown.length;
  if (lang === "en") {
    const names = extra > 0 ? `${listed} +${extra}` : listed;
    return t("layerEvictBody", "en").replace("{names}", names);
  }
  // 「외 N개」로 접을 때는 마지막 낱말이 「개」라 조사가 늘 「를」이다
  const subject =
    extra > 0 ? `${listed} 외 ${extra}개를` : josa(listed, "을/를");
  return t("layerEvictBody", "ko").replace("{names}", subject);
}

/**
 * 레이어 자동 강등 토스트 (P2-2).
 *
 * 상한에 걸리면 거부하지 않고 우선순위 낮은 레이어를 잠시 끈다.
 * "상한" 숫자 문구는 UI에 내지 않고, 끈 레이어 이름 + [되돌리기]만 보여준다.
 *
 * 자리(2026-12-26): 예전에는 화면 아래 가운데였는데, 하단 뉴스 창이 열리면
 * `--bottom-intel-stack-clearance`가 커져 지구본 정중앙까지 올라와 지도를 덮었다.
 * 이제는 하단 왼쪽 구석의 얇은 1줄로만 띄운다 — 지구본 한가운데를 가리지 않는다.
 */
export function LayerCapToast({ lang, suppressed = false }: Props) {
  const [detail, setDetail] = useState<LayerCapEvictedDetail | null>(null);

  useEffect(() => onLayerCapEvicted(setDetail), []);

  useEffect(() => {
    if (!detail) return;
    const id = window.setTimeout(() => setDetail(null), VISIBLE_MS);
    return () => window.clearTimeout(id);
  }, [detail]);

  const showing = Boolean(detail) && !suppressed;

  /** 옵트인 배너 같은 낮은 우선순위 안내가 이 토스트와 같은 화면에 뜨지 않게 알린다 */
  useEffect(() => {
    if (!showing) return undefined;
    return claimNonUrgentNotice("layerCapToast");
  }, [showing]);

  const sentence = useMemo(
    () => (detail ? evictedLayerSentence(detail.evicted, lang) : ""),
    [detail, lang],
  );

  if (!detail || suppressed || !sentence) return null;

  return (
    <div
      role="status"
      data-layer-evict-toast
      className={`pointer-events-auto fixed left-2 ${Z_ABOVE_NAV} max-w-[min(92vw,26rem)] sm:left-3`}
      style={{
        bottom:
          "calc(var(--bottom-intel-stack-clearance, 3.25rem) + 0.75rem + env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div className="flex items-center gap-2 rounded-md border border-sky-400/35 bg-[#071018]/95 px-2.5 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)]">
        <p
          className="min-w-0 flex-1 truncate text-caption text-sky-50"
          title={`${t("layerEvictTitle", lang)} · ${sentence}`}
        >
          {sentence}
        </p>
        <button
          type="button"
          className="shrink-0 rounded border border-white/15 bg-white/5 px-2 py-0.5 text-meta text-sky-50/90 transition hover:bg-white/10"
          onClick={() => {
            emitLayerCapUndo(detail.undo);
            setDetail(null);
          }}
        >
          {t("layerEvictUndo", lang)}
        </button>
      </div>
    </div>
  );
}
