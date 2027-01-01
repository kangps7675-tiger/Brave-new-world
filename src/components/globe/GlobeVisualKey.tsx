"use client";

import type { LayerPrefs } from "@/lib/layerPrefs";
import { OsintSwatch } from "@/components/globe/OsintGroupedLegend";
import {
  buildGlobeVisualKey,
  type GlobeVisualKeyCounts,
  type GlobeVisualKeyEntry,
  type GlobeVisualKeyMode,
} from "@/lib/globeVisualKey";

/**
 * 선 샘플 — 실제 4 인프라 이중 발광선처럼 아래 번짐(glow) + 위 코어(core)를 겹쳐 그린다.
 * 번짐이 없는 단색 선은 OsintSwatch(line)만 그린다.
 */
function LineSample({ color, glow }: { color: string; glow?: string }) {
  if (!glow) {
    return <OsintSwatch shape="line" color={color} />;
  }
  return (
    <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
      <line x1="1" y1="7" x2="17" y2="7" stroke={glow} strokeWidth="5" strokeLinecap="round" opacity="0.35" />
      <line x1="1" y1="7" x2="17" y2="7" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function EntryRow({ entry, en }: { entry: GlobeVisualKeyEntry; en: boolean }) {
  return (
    <li
      data-visual-key-entry={entry.id}
      data-visual-key-category={entry.category}
      className="flex items-start gap-2 rounded-[2px] px-1.5 py-[5px]"
    >
      <span className="mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center">
        {entry.shape === "line" ? <LineSample color={entry.color} glow={entry.glow} /> : <OsintSwatch shape={entry.shape} color={entry.color} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-1.5">
          <span className="min-w-0 truncate font-sans text-micro font-medium leading-4 text-white">
            {en ? entry.en : entry.ko}
          </span>
          {entry.count != null ? (
            <span
              data-visual-key-count={entry.id}
              className="shrink-0 font-mono text-micro tabular-nums text-white/50"
            >
              {entry.count.toLocaleString("en-US")}
              {en ? "" : "건"}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 block font-sans text-micro leading-snug text-white/55">
          {en ? entry.meaningEn : entry.meaningKo}
        </span>
      </span>
    </li>
  );
}

/**
 * 「켜진 선·불빛 한눈에」 — 범례 패널 맨 위에 붙는 요약 구역.
 * 지금 켜져 있는 선·점·면만 색 스와치/선 샘플 + 이름 + 1줄 의미 + 건수로 보여 준다.
 * 꺼진 항목은 넣지 않는다. 큰 표로 지도를 덮지 않도록 기존 범례 패널 안에만 산다.
 */
export function GlobeVisualKeySection({
  mode,
  prefs,
  counts,
  en,
}: {
  mode: GlobeVisualKeyMode;
  prefs: Partial<LayerPrefs>;
  counts?: GlobeVisualKeyCounts;
  en: boolean;
}) {
  const key = buildGlobeVisualKey(mode, prefs, counts);
  return (
    <section
      data-globe-visual-key={mode}
      aria-label={en ? "What is shown on the globe right now" : "지금 지구본에 켜진 표시"}
      className="border-b border-white/10"
    >
      <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-2.5">
        <span className="font-mono text-micro font-bold uppercase tracking-[0.14em] text-white/85">
          {en ? "WHAT IS ON" : "켜진 선·불빛"}
        </span>
        <span
          data-visual-key-summary
          className="font-mono text-micro tabular-nums text-white/55"
        >
          {key.activeCount > 0 ? (en ? key.summaryEn : key.summaryKo) : en ? "none" : "없음"}
        </span>
      </div>
      {key.groups.length === 0 ? (
        <p className="px-3 pb-2 font-sans text-micro leading-snug text-white/55">
          {en
            ? "Nothing is switched on in this view. Turn on a switch below and it is summarised here."
            : "지금 켜진 표시가 없습니다. 아래 스위치로 켜면 여기에 정리됩니다."}
        </p>
      ) : (
        <div className="flex flex-col pb-1">
          {key.groups.map((group) => (
            <div key={group.id} data-visual-key-group={group.id} className="px-1.5 pt-0.5">
              <div className="flex items-center gap-1.5 px-0.5 pb-0.5 font-mono text-micro uppercase tracking-[0.12em] text-white/45">
                <span>{en ? group.en : group.ko}</span>
                <span className="tabular-nums">{group.entries.length}</span>
              </div>
              <ul className="flex flex-col">
                {group.entries.map((entry) => (
                  <EntryRow key={entry.id} entry={entry} en={en} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
