"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { DESK_NUM, DESK_PANEL, DeskPanelHeader } from "@/components/globe/desk/DeskPanel";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { LandMarkerSummary } from "@/lib/land/landActivityMarkers";
import {
  LAND_CONTINENT_LABEL,
  LAND_CONTINENT_ORDER,
  LAND_EMPTY_LABEL,
  LAND_GROUP_COLORS,
  LAND_GROUP_LABEL,
  LAND_GROUP_ORDER,
  LAND_KIND_LABEL,
  LAND_PRECISION_LABEL,
  LAND_SOURCE_LABEL,
  activityTitle,
  type LandActivityItem,
  type LandActivitySource,
  type LandActivitySourceStatus,
  type LandActivityTotals,
  type LandContinentId,
  type LandCountryGroupId,
} from "@/lib/land/landMilitaryActivity";

const IncidentFlatMap = dynamic(() => import("@/components/globe/IncidentFlatMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#efe7d7]" />,
});

/** 양피지·잉크 — 사건 파일과 같은 종이 톤 */
const PAPER = "#F5EFE4";
const INK = "#141310";

const SOURCE_ORDER: readonly LandActivitySource[] = ["exercise", "news", "gdelt", "telegram"];

const MAP_DOT_LIMIT = 60;

type Status = "idle" | "loading" | "ok" | "error";

function shortTime(iso: string | null, lang: LabelLanguage): string {
  if (!iso) return "—";
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "—";
  return new Date(at).toLocaleString(lang === "ko" ? "ko-KR" : "en-US", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function koNum(n: number): string {
  return n.toLocaleString("ko-KR");
}

type GroupBucket = {
  group: LandCountryGroupId;
  total: number;
  countries: Array<{
    iso3: string | null;
    name: { ko: string; en: string } | null;
    items: LandActivityItem[];
  }>;
};

function bucketByCountry(items: readonly LandActivityItem[]): GroupBucket[] {
  const byGroup = new Map<LandCountryGroupId, Map<string, LandActivityItem[]>>();
  for (const item of items) {
    const key = item.countryIso3 ?? "-";
    let countries = byGroup.get(item.group);
    if (!countries) {
      countries = new Map();
      byGroup.set(item.group, countries);
    }
    const list = countries.get(key);
    if (list) list.push(item);
    else countries.set(key, [item]);
  }

  const out: GroupBucket[] = [];
  for (const group of LAND_GROUP_ORDER) {
    const countries = byGroup.get(group);
    if (!countries) continue;
    const rows = Array.from(countries.entries())
      .map(([iso3, list]) => ({
        iso3: iso3 === "-" ? null : iso3,
        name: list[0]?.countryName ?? null,
        items: list,
      }))
      .sort((a, b) => b.items.length - a.items.length || (a.iso3 ?? "").localeCompare(b.iso3 ?? ""));
    out.push({ group, total: rows.reduce((sum, row) => sum + row.items.length, 0), countries: rows });
  }
  return out;
}

/**
 * 육상 군사활동 — 6대주 × 국가별.
 *
 * 화면이 지키는 것
 * - 좌표가 확인된 소식만 지구본에 점을 찍는다. 나라만 확인되면 이름만 적고 점은 찍지 않는다.
 * - 어느 자료가 비었는지(못 받음)를 아래에 그대로 적는다. 0을 '없음'으로 덮지 않는다.
 * - 비공개 병력 이동은 공개 자료로 알 수 없다는 한 줄을 항상 남긴다.
 *
 * 자료를 받고 거르는 일은 `useLandActivityLayer`가 맡는다. 이 컴포넌트는 받은 것을 그린다.
 */
export function LandActivityPanel({
  lang,
  compact = false,
  flush = false,
  items,
  allItems,
  total,
  totals,
  sources,
  honesty,
  status,
  failedAt,
  continent,
  group,
  onContinentChange,
  onGroupChange,
  layerOn,
  onToggleLayer,
  selectedId,
  onSelect,
  markerSummary,
  onGoToLocation,
  onRetry,
}: {
  lang: LabelLanguage;
  compact?: boolean;
  /** 우측 도크 안 — 카드 틀을 벗긴다 */
  flush?: boolean;
  /** 거른 뒤 목록 */
  items: readonly LandActivityItem[];
  /** 거르기 전 — 필터가 가린 항목도 선택 표시에 쓴다 */
  allItems: readonly LandActivityItem[];
  /** 거르기 전 받은 건수 */
  total: number;
  totals: LandActivityTotals | null;
  sources: Record<LandActivitySource, LandActivitySourceStatus> | null;
  honesty: { ko: string; en: string } | null;
  status: Status;
  failedAt: string | null;
  continent: LandContinentId | "all";
  group: LandCountryGroupId | "all";
  onContinentChange: (next: LandContinentId | "all") => void;
  onGroupChange: (next: LandCountryGroupId | "all") => void;
  /** 지구본에 원형 마커로 올릴지 */
  layerOn: boolean;
  onToggleLayer: (next: boolean) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  markerSummary?: LandMarkerSummary | null;
  onGoToLocation?: (lat: number, lng: number) => void;
  onRetry?: () => void;
}) {
  const en = lang === "en";

  const buckets = useMemo(() => bucketByCountry(items), [items]);

  const located = useMemo(
    () => items.filter((item) => item.lat != null && item.lng != null),
    [items],
  );

  const mapCenter = useMemo(() => {
    if (!located.length) return null;
    let lat = 0;
    let lng = 0;
    for (const item of located) {
      lat += item.lat as number;
      lng += item.lng as number;
    }
    return { lat: lat / located.length, lng: lng / located.length };
  }, [located]);

  const dots = useMemo(() => {
    if (!mapCenter) return [];
    return [...located]
      .sort((a, b) => {
        const da = Math.hypot((a.lat as number) - mapCenter.lat, (a.lng as number) - mapCenter.lng);
        const db = Math.hypot((b.lat as number) - mapCenter.lat, (b.lng as number) - mapCenter.lng);
        return da - db;
      })
      .slice(0, MAP_DOT_LIMIT)
      .map((item) => ({ id: item.id, lat: item.lat as number, lng: item.lng as number }));
  }, [located, mapCenter]);

  const continentCount = (id: LandContinentId) => totals?.continents[id] ?? 0;
  const groupCount = (id: LandCountryGroupId) => totals?.groups[id] ?? 0;

  const selected = selectedId ? (allItems.find((item) => item.id === selectedId) ?? null) : null;

  return (
    <section
      aria-label={en ? "Ground military activity by continent and country" : "6대주 각국 육상 군사활동"}
      className={`${flush ? "w-full" : `${DESK_PANEL} w-[min(23rem,88vw)] self-end`} ${compact ? "text-micro" : ""}`}
      data-land-activity-panel
    >
      <DeskPanelHeader
        label={en ? "Ground activity · 6 continents" : "육상 군사활동 · 6대주"}
        right={
          <span className="flex items-center gap-1.5">
            <span>
              {en ? `${koNum(items.length)} / ${koNum(total)}` : `${koNum(items.length)} / ${koNum(total)}건`}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={layerOn}
              onClick={() => onToggleLayer(!layerOn)}
              className={`rounded-sm border px-1.5 py-0.5 font-sans text-micro font-semibold transition motion-reduce:transition-none ${
                layerOn
                  ? "border-[#141310] bg-[#141310] text-[#F5EFE4]"
                  : "border-amber-200/40 text-amber-100/80 hover:border-amber-200/70"
              }`}
              title={en ? "Show on globe" : "지구본에 표시"}
            >
              {en ? "Globe" : "지구본"}
            </button>
          </span>
        }
        live
      />

      <div style={{ backgroundColor: PAPER, color: INK }} className="max-h-[70vh] overflow-y-auto">
        {/* 대륙 — 6대주. 가로 스크롤을 걸지 않고 접어 내린다 — 좁은 폭에서 두꺼운 스크롤바가 두 줄 뜨던 자리 */}
        <div className="flex flex-wrap gap-1 border-b px-2 py-1.5" style={{ borderColor: "rgba(20,19,16,0.14)" }}>
          <Chip
            label={en ? "All" : "전체"}
            count={totals?.items ?? 0}
            active={continent === "all"}
            onClick={() => {
              onContinentChange("all");
              onGroupChange("all");
            }}
          />
          {LAND_CONTINENT_ORDER.map((id) => (
            <Chip
              key={id}
              label={LAND_CONTINENT_LABEL[id][en ? "en" : "ko"]}
              count={continentCount(id)}
              active={continent === id}
              onClick={() => {
                onContinentChange(id);
                onGroupChange("all");
              }}
            />
          ))}
        </div>

        {/* 국가 묶음 — 지구본 마커와 같은 색 점 */}
        <div className="flex flex-wrap gap-1 border-b px-2 py-1.5" style={{ borderColor: "rgba(20,19,16,0.14)" }}>
          <Chip
            label={en ? "All countries" : "모든 국가"}
            count={continent === "all" ? (totals?.items ?? 0) : continentCount(continent)}
            active={group === "all"}
            onClick={() => onGroupChange("all")}
            muted
          />
          {LAND_GROUP_ORDER.filter((id) => groupCount(id) > 0).map((id) => (
            <Chip
              key={id}
              label={LAND_GROUP_LABEL[id][en ? "en" : "ko"]}
              count={groupCount(id)}
              active={group === id}
              onClick={() => onGroupChange(id)}
              muted
              dotColor={LAND_GROUP_COLORS[id]}
            />
          ))}
        </div>

        {status === "loading" && total === 0 ? (
          <p className="px-3 py-4 text-micro" style={{ opacity: 0.65 }}>
            {en ? "Loading ground activity…" : "육상 활동을 불러오는 중…"}
          </p>
        ) : null}

        {failedAt ? (
          <div className="px-3 py-2">
            <p className="text-micro" style={{ color: "#8a3b12" }}>
              {en ? "Could not load: " : "못 받음: "}
              {failedAt}
            </p>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="mt-1 rounded-sm border px-2 py-0.5 text-micro font-semibold"
                style={{ borderColor: "rgba(20,19,16,0.3)" }}
              >
                {en ? "Retry" : "다시 시도"}
              </button>
            ) : null}
          </div>
        ) : null}

        {mapCenter && dots.length > 0 ? (
          <div className="h-44 w-full border-b" style={{ borderColor: "rgba(20,19,16,0.14)" }}>
            <IncidentFlatMap
              lat={mapCenter.lat}
              lng={mapCenter.lng}
              zoom={2.2}
              ariaLabel={en ? "Ground activity map" : "육상 활동 지도"}
              dots={dots}
              onDotClick={(id) => onSelect(id)}
            />
          </div>
        ) : null}

        {selected ? (
          <div className="border-b px-2 py-1.5 text-micro" style={{ borderColor: "rgba(20,19,16,0.14)" }}>
            <span className="font-semibold">{en ? "Selected" : "선택"}</span> · {activityTitle(selected, lang)}
            {selected.lat != null && selected.lng != null && onGoToLocation ? (
              <button
                type="button"
                className="ml-2 underline decoration-dotted underline-offset-2"
                onClick={() => onGoToLocation(selected.lat as number, selected.lng as number)}
              >
                {en ? "On the globe" : "지구본에서 보기"}
              </button>
            ) : null}
          </div>
        ) : null}

        {status === "ok" && items.length === 0 ? (
          <div className="px-3 py-4 text-micro">
            <p className="font-semibold">{en ? LAND_EMPTY_LABEL.en : LAND_EMPTY_LABEL.ko}</p>
            <p className="mt-1" style={{ opacity: 0.7 }}>
              {en
                ? "No public ground activity matches this filter in the last 7 days. It will fill as new reports arrive."
                : "최근 7일 공개 자료에서 이 조건에 맞는 육상 활동이 없습니다. 새 보도가 들어오면 채워집니다."}
            </p>
          </div>
        ) : null}

        <div>
          {buckets.map((bucket) => (
            <section key={bucket.group}>
              <header
                className="flex items-center justify-between gap-2 border-b px-2 py-1"
                style={{ borderColor: "rgba(20,19,16,0.2)", backgroundColor: "rgba(20,19,16,0.045)" }}
              >
                <h4 className="text-micro font-semibold uppercase tracking-[0.1em]">
                  {LAND_GROUP_LABEL[bucket.group][en ? "en" : "ko"]}
                </h4>
                <span className={`${DESK_NUM} text-micro`} style={{ opacity: 0.6 }}>
                  {bucket.total}
                </span>
              </header>

              {bucket.countries.map((country) => (
                <div key={country.iso3 ?? "unknown"}>
                  {bucket.group !== "unknown" && bucket.countries.length > 1 ? (
                    <p className="px-2 pt-1.5 text-micro font-semibold" style={{ opacity: 0.75 }}>
                      {country.name ? country.name[en ? "en" : "ko"] : en ? "Country unknown" : "국가 미상"}
                      <span className={`${DESK_NUM} ml-1`} style={{ opacity: 0.55 }}>
                        {country.items.length}
                      </span>
                    </p>
                  ) : null}

                  <ul>
                    {country.items.map((item) => {
                      const isSelected = item.id === selectedId;
                      return (
                        <li
                          key={item.id}
                          className="border-b px-2 py-1.5"
                          style={{
                            borderColor: "rgba(20,19,16,0.1)",
                            backgroundColor: isSelected ? "rgba(20,19,16,0.07)" : undefined,
                          }}
                        >
                          <div className="flex items-start gap-1.5">
                            <span
                              className="mt-0.5 shrink-0 rounded-[2px] px-1 py-0.5 text-micro font-semibold"
                              style={{ backgroundColor: "rgba(20,19,16,0.1)" }}
                            >
                              {LAND_KIND_LABEL[item.kind][en ? "en" : "ko"]}
                            </span>
                            <div className="min-w-0">
                              {item.url ? (
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-caption font-semibold leading-snug underline decoration-dotted underline-offset-2"
                                  onClick={() => onSelect(item.id)}
                                >
                                  {activityTitle(item, lang)}
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  className="text-left text-caption font-semibold leading-snug"
                                  onClick={() => onSelect(item.id)}
                                >
                                  {activityTitle(item, lang)}
                                </button>
                              )}
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-micro" style={{ opacity: 0.66 }}>
                                <span
                                  aria-hidden
                                  className="inline-block h-1.5 w-1.5 rounded-full"
                                  style={{ background: LAND_GROUP_COLORS[item.group] }}
                                />
                                <span>{LAND_SOURCE_LABEL[item.source][en ? "en" : "ko"]}</span>
                                <span aria-hidden>·</span>
                                <span>{LAND_PRECISION_LABEL[item.precision][en ? "en" : "ko"]}</span>
                                <span aria-hidden>·</span>
                                <span className={DESK_NUM}>{shortTime(item.publishedAt, lang)}</span>
                                {item.publisher ? (
                                  <>
                                    <span aria-hidden>·</span>
                                    <span className="truncate">{item.publisher}</span>
                                  </>
                                ) : null}
                              </p>
                              {item.evidence ? (
                                <p className="mt-0.5 text-micro" style={{ opacity: 0.5 }}>
                                  {item.evidence}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          ))}
        </div>

        {/* 어떤 자료가 몇 건이었는지 — 못 받은 자료를 숨기지 않는다 */}
        {sources ? (
          <footer className="px-2 py-2 text-micro" style={{ opacity: 0.62 }}>
            <p className="flex flex-wrap gap-x-2 gap-y-0.5">
              {SOURCE_ORDER.map((id) => {
                const sourceStatus = sources[id];
                const label = LAND_SOURCE_LABEL[id][en ? "en" : "ko"];
                if (!sourceStatus) return null;
                if (sourceStatus.error) {
                  return (
                    <span key={id} style={{ color: "#8a3b12" }}>
                      {label} {en ? "unavailable" : "못 받음"}
                    </span>
                  );
                }
                return (
                  <span key={id}>
                    {label} {sourceStatus.kept}
                    {sourceStatus.received > sourceStatus.kept
                      ? ` (${en ? "from" : "수집"} ${sourceStatus.received})`
                      : ""}
                  </span>
                );
              })}
            </p>
            {markerSummary ? (
              <p className="mt-1 leading-snug">
                {en
                  ? `On the globe: ${markerSummary.shown} of ${markerSummary.located} located items. Only coordinates in the data or a city named in the article are plotted.`
                  : `지구본: 좌표 확인 ${koNum(markerSummary.located)}건 가운데 ${koNum(markerSummary.shown)}개. 자료에 있는 좌표와 기사에 적힌 도시만 찍습니다.`}
                {markerSummary.omitted > 0
                  ? en
                    ? ` ${markerSummary.omitted} more are in the list only.`
                    : ` 나머지 ${koNum(markerSummary.omitted)}건은 목록에만 있습니다.`
                  : ""}
              </p>
            ) : null}
            <p className="mt-1 leading-snug">{honesty ? (en ? honesty.en : honesty.ko) : ""}</p>
          </footer>
        ) : null}
      </div>
    </section>
  );
}

function Chip({
  label,
  count,
  active,
  onClick,
  muted = false,
  dotColor,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
  muted?: boolean;
  dotColor?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border px-2 py-0.5 font-mono text-micro font-medium transition-colors"
      style={{
        borderColor: active ? INK : "rgba(20,19,16,0.22)",
        backgroundColor: active ? INK : muted ? "rgba(20,19,16,0.03)" : "transparent",
        color: active ? PAPER : INK,
      }}
    >
      {dotColor ? (
        <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: dotColor }} />
      ) : null}
      {label}
      <span className={`${DESK_NUM} ml-1`} style={{ opacity: active ? 0.85 : 0.55 }}>
        {count}
      </span>
    </button>
  );
}
